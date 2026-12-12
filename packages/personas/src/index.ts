import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { loadPersonas, type Persona } from "./personas.js";
import { ReportRow, renderReport } from "./report.js";
import type { Runs } from "./runs.js";
import { type Shoot, screenshotFile } from "./screenshot.js";

export { loadPersonas } from "./personas.js";
export { Runs, startPlayground } from "./runs.js";
export { closeBrowser, shootWithChromium } from "./screenshot.js";

export interface PersonaServerDeps {
  runs: Runs;
  shoot: Shoot;
  personas?: readonly Persona[];
}

const INSTRUCTIONS =
  "Tools for Fluent persona tests on WordPress Playground. Read the fluent-persona-test skill and the persona's skill first. " +
  "Start the persona's site with persona_start_site, do the jobs in a browser, record each result with persona_screenshot, " +
  "write the table with persona_report, then persona_stop_site. Report only what happened.";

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
export function createPersonaServer({ runs, shoot, personas = loadPersonas() }: PersonaServerDeps) {
  const server = new McpServer(
    { name: "fluentsuite-personas", version: "0.1.0", title: "Fluent Personas" },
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
    "persona_start_site",
    {
      title: "Start a persona's site",
      description:
        "Starts the persona's site on WordPress Playground (PHP 8.3, the store template's blueprint for its site type, filled with sample data) and waits until it is ready, which takes a few minutes. Returns the run id the other tools take.",
      inputSchema: z.object({
        persona: z.enum(names),
        port: z.number().int().min(1024).max(65535).default(9400),
      }),
    },
    async ({ persona, port }, extra) =>
      guarded(async () => {
        const found = personas.find((p) => p.name === persona) as Persona;
        const run = await runs.open(found, port, extra.mcpReq.signal);
        return text(
          [
            `Run id: ${run.id}`,
            `Site type: ${found.siteType}`,
            `Site: ${run.url} (wp-admin at ${run.url}/wp-admin/ signs you in as the admin)`,
            `Run folder: ${run.dir}`,
          ].join("\n"),
        );
      }),
  );

  server.registerTool(
    "persona_screenshot",
    {
      title: "Screenshot a page",
      description:
        "Saves a full-page screenshot of a page on the run's site, as the admin or as a logged-out visitor, as NN-name.png in the run folder. Use one per job result.",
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
        const file = screenshotFile(run, name);
        await shoot({
          url: new URL(path, `${run.url}/`).href,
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
        "Writes report.md in the run folder: one table row per job with one of the five results, then the details for Broken and Confusing rows. Calling it again replaces the report.",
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
        const report = renderReport(run.persona.name, run.persona.siteType, rows, details);
        const file = join(run.dir, "report.md");
        writeFileSync(file, report);
        return text(`Saved ${file}\n\n${report}`);
      }),
  );

  server.registerTool(
    "persona_stop_site",
    {
      title: "Stop a persona's site",
      description:
        "Stops the run's Playground server. The run folder with screenshots and report stays.",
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
