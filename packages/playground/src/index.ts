import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { loadPersonas, type Persona, SITE_TYPES } from "./personas.js";
import { ReportRow, renderReport } from "./report.js";
import type { Runs } from "./runs.js";
import { type Shoot, screenshotFile } from "./screenshot.js";

export { loadPersonas } from "./personas.js";
export { Runs, startPlayground } from "./runs.js";
export { closeBrowser, shootWithChromium } from "./screenshot.js";

export interface PlaygroundServerDeps {
  runs: Runs;
  shoot: Shoot;
  personas?: readonly Persona[];
}

const INSTRUCTIONS =
  "Tools for Fluent Playground practice sites: WordPress Playground with the free Fluent plugins and a made-up business. " +
  "Start a site with fluent_start_site (a site type, or a persona for a persona test), show pages with fluent_screenshot " +
  "and stop it with fluent_stop_site. For a persona test, read the fluent-persona-test skill and the persona's skill, " +
  "then write the table with persona_report. Report only what happened.";

type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

const text = (value: string): { content: Content[] } => ({
  content: [{ type: "text", text: value }],
});

async function guarded(work: () => Promise<{ content: Content[] }>) {
  try {
    return await work();
  } catch (error) {
    return { ...text(error instanceof Error ? error.message : String(error)), isError: true };
  }
}

/** One MCP server instance. Runs are shared, so every instance sees the same sites. */
export function createPlaygroundServer({
  runs,
  shoot,
  personas = loadPersonas(),
}: PlaygroundServerDeps) {
  const server = new McpServer(
    { name: "fluentsuite-playground", version: "0.1.0", title: "Fluent Playground" },
    { instructions: INSTRUCTIONS },
  );
  const names = personas.map((p) => p.name) as [string, ...string[]];

  server.registerTool(
    "persona_list",
    {
      title: "List personas",
      description: "Every persona with the site type its test runs on.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(personas.map((p) => `- ${p.name} (${p.siteType}): ${p.description}`).join("\n")),
  );

  server.registerTool(
    "fluent_start_site",
    {
      title: "Start a practice site",
      description:
        "Starts a practice site on WordPress Playground (PHP 8.3) with the free Fluent plugins for one site type, filled with a made-up business, and waits until it is ready, which takes a few minutes. Give a site type, or a persona to start that persona's site for a persona test. Plain by default (WordPress's default theme, only the Fluent plugins); anypress: true starts the same business as an AnyPress site with its theme and pages. Returns the run id the other tools take.",
      inputSchema: z.object({
        site_type: z.enum(SITE_TYPES).optional(),
        persona: z.enum(names).optional(),
        anypress: z.boolean().default(false),
        port: z.number().int().min(1024).max(65535).default(9400),
      }),
    },
    async ({ site_type, persona, anypress, port }, extra) =>
      guarded(async () => {
        const found = personas.find((p) => p.name === persona);
        if (found && site_type && site_type !== found.siteType) {
          throw new Error(
            `${found.name} runs on ${found.siteType}, not ${site_type}. Leave site_type out.`,
          );
        }
        const siteType = found?.siteType ?? site_type;
        if (!siteType) throw new Error("Give a site_type or a persona.");
        const run = await runs.open(
          { siteType, anypress, ...(found ? { persona: found } : {}) },
          port,
          extra.mcpReq.signal,
        );
        return text(
          [
            `Run id: ${run.id}`,
            `Site type: ${siteType}${anypress ? " (AnyPress)" : ""}`,
            ...(found ? [`Persona: ${found.name}`] : []),
            `Site: ${run.url} (wp-admin at ${run.url}/wp-admin/ signs you in as the admin)`,
            `Run folder: ${run.dir}`,
          ].join("\n"),
        );
      }),
  );

  server.registerTool(
    "fluent_screenshot",
    {
      title: "Screenshot a page",
      description:
        "Saves a full-page screenshot of a page on the run's site, as the admin or as a logged-out visitor, as NN-name.png in the run folder, and shows it. Use one per step worth showing or job result.",
      inputSchema: z.object({
        run_id: z.string(),
        path: z
          .string()
          .startsWith("/")
          .describe("Page path on the site, e.g. /wp-admin/admin.php?page=fluent-cart"),
        as: z.enum(["admin", "visitor"]),
        name: z.string().min(1).describe("Short name for the file, e.g. refund-order"),
        width: z.number().int().min(320).max(2560).default(1280),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ run_id, path, as, name, width }) =>
      guarded(async () => {
        const run = runs.get(run_id);
        // "//host/" and "/\\host/" also start with "/": only pages of the run's own site.
        const url = new URL(path, `${run.url}/`);
        if (url.origin !== new URL(run.url).origin) {
          throw new Error(`${path} is not a page of this run's site.`);
        }
        const file = screenshotFile(run, name);
        await shoot({
          url: url.href,
          signedIn: as === "admin",
          file,
          width,
        });
        return {
          content: [
            { type: "text", text: `Saved ${file}` },
            { type: "image", data: readFileSync(file).toString("base64"), mimeType: "image/png" },
          ],
        };
      }),
  );

  server.registerTool(
    "persona_report",
    {
      title: "Write the report",
      description:
        "For a persona test: writes report.md in the run folder: one table row per job with one of the five results, then the details for Broken and Confusing rows. Calling it again replaces the report.",
      inputSchema: z.object({
        run_id: z.string(),
        rows: z.array(ReportRow).min(1),
        details: z
          .string()
          .default("")
          .describe(
            "For each Broken row: plugin and version, steps, expected and seen. For each Confusing row: the words or screen that lose this person, and why.",
          ),
      }),
    },
    async ({ run_id, rows, details }) =>
      guarded(async () => {
        const run = runs.get(run_id);
        if (!run.persona) {
          throw new Error(
            "This site was not started for a persona. Start it with fluent_start_site and a persona.",
          );
        }
        const report = renderReport(run.persona.name, run.siteType, rows, details);
        const file = join(run.dir, "report.md");
        writeFileSync(file, report);
        return text(`Saved ${file}\n\n${report}`);
      }),
  );

  server.registerTool(
    "fluent_stop_site",
    {
      title: "Stop a practice site",
      description:
        "Stops the run's Playground server. Nothing on the site is kept; the run folder with screenshots and any report stays.",
      inputSchema: z.object({ run_id: z.string() }),
      annotations: { destructiveHint: true },
    },
    async ({ run_id }) =>
      guarded(async () => {
        const dir = runs.get(run_id).dir;
        await runs.close(run_id);
        return text(`Stopped ${run_id}. Screenshots and report are in ${dir}.`);
      }),
  );

  return server;
}
