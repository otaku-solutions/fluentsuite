import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPersonaServer, loadPersonas, Runs } from "../src/index.js";
import { renderReport } from "../src/report.js";
import type { StartServer } from "../src/runs.js";
import type { Shoot } from "../src/screenshot.js";

// A 1x1 PNG, written by the fake screenshot.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

let root: string;
let started: Array<{ blueprint: string; port: number }>;
let stopped: number;
let shots: Array<{ url: string; signedIn: boolean; file: string }>;

const fakeStart: StartServer = async ({ blueprint, port }) => {
  started.push({ blueprint, port });
  return {
    url: `http://127.0.0.1:${port}`,
    stop: async () => {
      stopped += 1;
    },
  };
};
const fakeShoot: Shoot = async ({ url, signedIn, file }) => {
  shots.push({ url, signedIn, file });
  writeFileSync(file, PNG);
};

async function connect() {
  const runs = new Runs(root, fakeStart);
  const handler = createMcpHandler(() => createPersonaServer({ runs, shoot: fakeShoot }));
  const client = new Client({ name: "personas-tests", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://personas.test/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  );
  return { client, runs };
}

type Result = { content: Array<{ type: string; text?: string; data?: string }>; isError?: boolean };
const call = async (client: Client, name: string, args: Record<string, unknown> = {}) =>
  (await client.callTool({ name, arguments: args })) as Result;
const textOf = (r: Result) => r.content.find((c) => c.type === "text")?.text ?? "";
const runIdOf = (r: Result) => /Run id: (\S+)/.exec(textOf(r))?.[1] as string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "personas-"));
  started = [];
  stopped = 0;
  shots = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("persona skills", () => {
  it("reads the seven personas with their site types", () => {
    const personas = loadPersonas();
    expect(personas.map((p) => [p.name, p.siteType])).toEqual([
      ["persona-agency-client-site", "bookings-law-office"],
      ["persona-coach", "bookings"],
      ["persona-community-builder", "community"],
      ["persona-course-creator", "community"],
      ["persona-events-host", "community"],
      ["persona-newsletter-creator", "website"],
      ["persona-shop-owner", "online-store"],
    ]);
  });
});

describe("persona tools", () => {
  it("lists the tools and the personas", async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "persona_list",
      "persona_report",
      "persona_screenshot",
      "persona_start_site",
      "persona_stop_site",
    ]);
    expect(textOf(await call(client, "persona_list"))).toContain("- persona-coach (bookings)");
  });

  it("starts the persona's blueprint and refuses a port in use", async () => {
    const { client } = await connect();
    const first = await call(client, "persona_start_site", { persona: "persona-coach" });
    expect(started).toEqual([
      {
        blueprint:
          "https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/bookings.json",
        port: 9400,
      },
    ]);
    expect(textOf(first)).toContain("Site: http://127.0.0.1:9400");
    expect(existsSync(join(root, runIdOf(first)))).toBe(true);

    const second = await call(client, "persona_start_site", { persona: "persona-shop-owner" });
    expect(second.isError).toBe(true);
    expect(textOf(second)).toContain("Port 9400 is used");
  });

  it("refuses a persona that does not exist", async () => {
    const { client } = await connect();
    const result = await call(client, "persona_start_site", { persona: "persona-astronaut" });
    expect(result.isError).toBe(true);
  });

  it("numbers screenshots in the run folder, signed in only for the admin", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "persona_start_site", { persona: "persona-shop-owner" }));
    const admin = await call(client, "persona_screenshot", {
      run_id: id,
      path: "/wp-admin/admin.php?page=fluent-cart",
      as: "admin",
      name: "Orders list",
    });
    await call(client, "persona_screenshot", {
      run_id: id,
      path: "/shop/",
      as: "visitor",
      name: "Shop!",
    });
    expect(
      shots.map((s) => [s.url, s.signedIn, s.file.slice(root.length + id.length + 2)]),
    ).toEqual([
      ["http://127.0.0.1:9400/wp-admin/admin.php?page=fluent-cart", true, "01-orders-list.png"],
      ["http://127.0.0.1:9400/shop/", false, "02-shop.png"],
    ]);
    expect(admin.content.find((c) => c.type === "image")?.data).toBe(PNG.toString("base64"));
  });

  it("writes the report with only the skill's result labels", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "persona_start_site", { persona: "persona-shop-owner" }));
    const bad = await call(client, "persona_report", {
      run_id: id,
      rows: [{ job: "Refund an order", result: "Mostly fine", what_happened: "?" }],
    });
    expect(bad.isError).toBe(true);

    await call(client, "persona_report", {
      run_id: id,
      rows: [
        {
          job: "Refund an order",
          result: "Passed",
          what_happened: "Order shows Refunded",
          screenshot: "01-refund.png",
        },
        { job: "Add a coupon", result: "Confusing", what_happened: "Two | menus" },
      ],
      details: "Add a coupon: the Coupons screen is under Marketing.",
    });
    const report = readFileSync(join(root, id, "report.md"), "utf8");
    expect(report).toContain("1 Passed, 1 Confusing");
    expect(report).toContain("| Refund an order | Passed | Order shows Refunded | 01-refund.png |");
    expect(report).toContain("| Add a coupon | Confusing | Two \\| menus |  |");
    expect(report.trimEnd().endsWith("the Coupons screen is under Marketing.")).toBe(true);
  });

  it("stops the site and forgets the run", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "persona_start_site", { persona: "persona-coach" }));
    expect(textOf(await call(client, "persona_stop_site", { run_id: id }))).toContain(
      `Stopped ${id}`,
    );
    expect(stopped).toBe(1);
    const again = await call(client, "persona_stop_site", { run_id: id });
    expect(again.isError).toBe(true);
  });
});

describe("renderReport", () => {
  it("leaves out the details section when there are none", () => {
    const out = renderReport(
      "persona-coach",
      "bookings",
      [{ job: "Book a session", result: "Passed", what_happened: "Booked" }],
      "  ",
    );
    expect(out.trimEnd().endsWith("| Book a session | Passed | Booked |  |")).toBe(true);
  });
});
