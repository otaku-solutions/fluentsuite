import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPlaygroundServer, loadPersonas, Runs } from "../src/index.js";
import { renderReport } from "../src/report.js";
import { type StartServer, startServerProcess } from "../src/runs.js";
import { browserCandidates, launchFirst, type Shoot, shareInFlight } from "../src/screenshot.js";

// A 1x1 PNG, written by the fake screenshot.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const BASE =
  "https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/";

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
  const handler = createMcpHandler(() => createPlaygroundServer({ runs, shoot: fakeShoot }));
  const client = new Client({ name: "playground-tests", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://playground.test/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  );
  return { client, runs };
}

type Result = { content: Array<{ type: string; text?: string; data?: string }>; isError?: boolean };
const call = async (client: Client, name: string, args: Record<string, unknown> = {}) =>
  (await client.callTool({ name, arguments: args })) as Result;
const textOf = (r: Result) => r.content.find((c) => c.type === "text")?.text ?? "";
const runIdOf = (r: Result) => {
  const id = /Run id: (\S+)/.exec(textOf(r))?.[1];
  if (!id) throw new Error(`No run id in: ${textOf(r)}`);
  return id;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "playground-"));
  started = [];
  stopped = 0;
  shots = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("persona skills", () => {
  it("reads a SKILL.md saved with Windows line endings", () => {
    const dir = join(root, "persona-test");
    mkdirSync(dir);
    writeFileSync(
      join(dir, "SKILL.md"),
      "---\r\nname: persona-test\r\ndescription: A test persona\r\n---\r\n\r\nSite type for fluent-persona-test: `website`\r\n",
    );
    expect(loadPersonas(root)).toEqual([
      { name: "persona-test", description: "A test persona", siteType: "website" },
    ]);
  });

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

describe("playground tools", () => {
  it("lists the tools and the personas", async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "fluent_screenshot",
      "fluent_start_site",
      "fluent_stop_site",
      "persona_list",
      "persona_report",
    ]);
    expect(textOf(await call(client, "persona_list"))).toContain("- persona-coach (bookings)");
  });

  it("starts a site type's plain blueprint, or the AnyPress one when asked", async () => {
    const { client } = await connect();
    const plain = await call(client, "fluent_start_site", { site_type: "online-store" });
    await call(client, "fluent_start_site", { site_type: "community", anypress: true, port: 9401 });
    expect(started).toEqual([
      { blueprint: `${BASE}plain/online-store.json`, port: 9400 },
      { blueprint: `${BASE}community.json`, port: 9401 },
    ]);
    expect(runIdOf(plain)).toMatch(/^online-store-\d{8}T\d{6}-[0-9a-f]{6}$/);
    expect(textOf(plain)).not.toContain("Persona:");
  });

  it("needs a site type or a persona, and refuses a persona on another site type", async () => {
    const { client } = await connect();
    const none = await call(client, "fluent_start_site", {});
    expect(none.isError).toBe(true);
    expect(textOf(none)).toContain("Give a site_type or a persona");
    const mismatch = await call(client, "fluent_start_site", {
      persona: "persona-coach",
      site_type: "online-store",
    });
    expect(mismatch.isError).toBe(true);
    expect(textOf(mismatch)).toContain("persona-coach runs on bookings");
    expect(started).toEqual([]);
  });

  it("starts the persona's plain blueprint and refuses a port in use", async () => {
    const { client } = await connect();
    const first = await call(client, "fluent_start_site", { persona: "persona-coach" });
    expect(started).toEqual([
      {
        blueprint: `${BASE}plain/bookings.json`,
        port: 9400,
      },
    ]);
    expect(textOf(first)).toContain("Site: http://127.0.0.1:9400");
    expect(existsSync(join(root, runIdOf(first)))).toBe(true);

    const second = await call(client, "fluent_start_site", { persona: "persona-shop-owner" });
    expect(second.isError).toBe(true);
    expect(textOf(second)).toContain("Port 9400 is used");
  });

  it("refuses a persona that does not exist", async () => {
    const { client } = await connect();
    const result = await call(client, "fluent_start_site", { persona: "persona-astronaut" });
    expect(result.isError).toBe(true);
  });

  it("numbers screenshots in the run folder, signed in only for the admin", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "fluent_start_site", { persona: "persona-shop-owner" }));
    const admin = await call(client, "fluent_screenshot", {
      run_id: id,
      path: "/wp-admin/admin.php?page=fluent-cart",
      as: "admin",
      name: "Orders list",
    });
    await call(client, "fluent_screenshot", {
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

  it("only screenshots pages of the run's own site", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "fluent_start_site", { site_type: "website" }));
    for (const path of ["//example.org/", "/\\example.org/"]) {
      const result = await call(client, "fluent_screenshot", {
        run_id: id,
        path,
        as: "visitor",
        name: "x",
      });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain("is not a page of this run's site");
    }
    expect(shots).toEqual([]);
  });

  it("writes the report with only the skill's result labels", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "fluent_start_site", { persona: "persona-shop-owner" }));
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

  it("writes a report only for a persona's site", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "fluent_start_site", { site_type: "website" }));
    const result = await call(client, "persona_report", {
      run_id: id,
      rows: [{ job: "Send a newsletter", result: "Passed", what_happened: "Sent" }],
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("not started for a persona");
    expect(existsSync(join(root, id, "report.md"))).toBe(false);
  });

  it("stops the site and forgets the run", async () => {
    const { client } = await connect();
    const id = runIdOf(await call(client, "fluent_start_site", { persona: "persona-coach" }));
    expect(textOf(await call(client, "fluent_stop_site", { run_id: id }))).toContain(
      `Stopped ${id}`,
    );
    expect(stopped).toBe(1);
    const again = await call(client, "fluent_stop_site", { run_id: id });
    expect(again.isError).toBe(true);
  });
});

describe("Runs", () => {
  const site = { siteType: "website", anypress: false } as const;

  it("gives each start its own run id and folder", async () => {
    const runs = new Runs(root, fakeStart);
    const [a, b] = await Promise.all([runs.open(site, 9400), runs.open(site, 9401)]);
    expect(a.id).not.toBe(b.id);
    expect(a.dir).not.toBe(b.dir);
    await runs.closeAll();
    expect(stopped).toBe(2);
  });

  it("refuses a port a site is still starting on, and stops starting sites on shutdown", async () => {
    let cancelled: unknown;
    const slowStart: StartServer = ({ signal }) =>
      new Promise((_, reject) =>
        signal?.addEventListener("abort", () => {
          cancelled = signal.reason;
          reject(signal.reason);
        }),
      );
    const runs = new Runs(root, slowStart);
    const starting = runs.open(site, 9400);
    await expect(runs.open(site, 9400)).rejects.toThrow("still starting");
    await runs.closeAll();
    await expect(starting).rejects.toThrow("shutting down");
    expect(String(cancelled)).toContain("shutting down");
    await expect(runs.open(site, 9401)).rejects.toThrow("shutting down");
  });

  it("waits for a site that finished starting during shutdown to stop", async () => {
    let stoppedAt = 0;
    const quickStart: StartServer = async ({ port }) => ({
      url: `http://127.0.0.1:${port}`,
      stop: () =>
        new Promise((r) =>
          setTimeout(() => {
            stoppedAt = Date.now();
            r();
          }, 50),
        ),
    });
    const runs = new Runs(root, quickStart);
    const starting = runs.open(site, 9400);
    await runs.closeAll();
    expect(stoppedAt).toBeGreaterThan(0);
    await expect(starting).rejects.toThrow("shutting down");
  });
});

describe("startServerProcess", () => {
  const server = (lines: string) =>
    `process.stdout.write(${JSON.stringify(lines)}); setInterval(() => {}, 1000);`;

  it("keeps the server running when the request that started it ends", async () => {
    const request = new AbortController();
    const http = `const s = require("node:http").createServer((q, r) => r.end("ok"));
      s.listen(0, "127.0.0.1", () => console.log("Ready! WordPress is running on http://127.0.0.1:" + s.address().port));`;
    const site = await startServerProcess(["-e", http], request.signal);
    try {
      request.abort();
      await new Promise((r) => setTimeout(r, 200));
      expect(await (await fetch(site.url)).text()).toBe("ok");
    } finally {
      await site.stop();
    }
    await expect(fetch(site.url)).rejects.toThrow();
  });

  it("waits for the whole address when the ready line arrives in pieces", async () => {
    const pieces = `const w = (t) => process.stdout.write(t);
      w("Ready! WordPress is running on http://127.0.0.1:940");
      setTimeout(() => w("0 (3 workers)\\n"), 100); setInterval(() => {}, 1000);`;
    const site = await startServerProcess(["-e", pieces]);
    await site.stop();
    expect(site.url).toBe("http://127.0.0.1:9400");
  });

  it("settles a cancelled start only once the server has exited", async () => {
    const request = new AbortController();
    const marker = join(root, "exited");
    const slowExit = `process.on("SIGTERM", () => setTimeout(() => {
        require("node:fs").writeFileSync(${JSON.stringify(marker)}, ""); process.exit(0); }, 250));
      process.stdout.write("Installing plugins\\n"); setInterval(() => {}, 1000);`;
    const starting = startServerProcess(["-e", slowExit], request.signal);
    await new Promise((r) => setTimeout(r, 300));
    request.abort(new Error("cancelled"));
    await expect(starting).rejects.toThrow("cancelled");
    expect(existsSync(marker)).toBe(true);
  });

  it("starts nothing when the start was cancelled before it began", async () => {
    const request = new AbortController();
    request.abort(new Error("cancelled"));
    const marker = join(root, "spawned");
    await expect(
      startServerProcess(
        ["-e", `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "")`],
        request.signal,
      ),
    ).rejects.toThrow("cancelled");
    await new Promise((r) => setTimeout(r, 300));
    expect(existsSync(marker)).toBe(false);
  });

  it("stops the server when the start is cancelled before it is ready", async () => {
    const request = new AbortController();
    const starting = startServerProcess(["-e", server("Installing plugins\n")], request.signal);
    request.abort(new Error("cancelled"));
    await expect(starting).rejects.toThrow("cancelled");
  });

  it("reports the output when the server stops before it is ready", async () => {
    await expect(
      startServerProcess(["-e", "console.error('Blueprint step 4 failed'); process.exit(1)"]),
    ).rejects.toThrow(/exit 1[\s\S]*Blueprint step 4 failed/);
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

  it("keeps a cell on one row whatever its line endings", () => {
    const out = renderReport(
      "persona-coach",
      "bookings",
      [{ job: "Job", result: "Passed", what_happened: "one\rtwo\r\nthree\n\n four" }],
      "",
    );
    expect(out).toContain("| Job | Passed | one two three four |  |");
  });

  it("keeps pipes, backslashes and line breaks inside their cell", () => {
    const out = renderReport(
      "persona-coach",
      "bookings",
      [{ job: "Path C:\\ and a|b", result: "Broken", what_happened: "ends with \\|\nnext line" }],
      "",
    );
    expect(out).toContain("| Path C:\\\\ and a\\|b | Broken | ends with \\\\\\| next line |  |");
  });
});

describe("the screenshot browser", () => {
  it("launches one browser for screenshots taken at the same time", async () => {
    let launches = 0;
    const launch = shareInFlight(async () => {
      launches += 1;
      await new Promise((r) => setTimeout(r, 20));
      return `browser ${launches}`;
    });
    expect(await Promise.all([launch.run(), launch.run()])).toEqual(["browser 1", "browser 1"]);
    expect(launch.inFlight()).toBeUndefined();
    expect(await launch.run()).toBe("browser 2");
  });

  it("uses only FLUENT_PLAYGROUND_CHROMIUM when it is set", () => {
    expect(
      browserCandidates({ FLUENT_PLAYGROUND_CHROMIUM: "/x/chrome", CHROME_PATH: "/y" }),
    ).toEqual([{ executablePath: "/x/chrome" }]);
  });

  it("falls back to an installed Chrome, then CHROME_PATH and CHROME_BIN", () => {
    expect(
      browserCandidates({
        CHROME_PATH: "/usr/bin/google-chrome",
        CHROME_BIN: "/usr/bin/google-chrome",
      }),
    ).toEqual([{}, { channel: "chrome" }, { executablePath: "/usr/bin/google-chrome" }]);
  });

  it("starts the first browser that launches, and reports the first error when none does", async () => {
    const tried: string[] = [];
    const launch = async (options: { channel?: string; executablePath?: string }) => {
      const name = options.channel ?? options.executablePath ?? "playwright";
      tried.push(name);
      if (name !== "/usr/bin/google-chrome") throw new Error(`no ${name}`);
      return name;
    };
    await expect(
      launchFirst(browserCandidates({ CHROME_PATH: "/usr/bin/google-chrome" }), launch),
    ).resolves.toBe("/usr/bin/google-chrome");
    expect(tried).toEqual(["playwright", "chrome", "/usr/bin/google-chrome"]);
    await expect(launchFirst([{}, { channel: "chrome" }], launch)).rejects.toThrow("no playwright");
  });
});
