import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { blueprintUrl, type Persona, type SiteType } from "./personas.js";

export interface Site {
  siteType: SiteType;
  anypress: boolean;
  persona?: Persona;
}

export interface Run extends Site {
  id: string;
  url: string;
  dir: string;
  screenshots: number;
  stop: () => Promise<void>;
}

/** Starts a Playground server and resolves once it is ready. Swapped out in tests. */
export type StartServer = (options: {
  blueprint: string;
  port: number;
  signal?: AbortSignal;
}) => Promise<{ url: string; stop: () => Promise<void> }>;

const READY = /WordPress is running on (http:\/\/\S+)/;

/**
 * Runs `args` with this Node and resolves once its output has the Playground ready line. The signal cancels only
 * the start: once the server is ready it runs until `stop`, even when the request that started it ends.
 */
export function startServerProcess(
  args: readonly string[],
  signal?: AbortSignal,
): Promise<{ url: string; stop: () => Promise<void> }> {
  const child: ChildProcess = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once("exit", () => resolve());
      child.kill("SIGTERM");
    });
  return new Promise((resolve, reject) => {
    let log = "";
    let ready = false;
    const onAbort = () => {
      reject(signal?.reason);
      void stop();
    };
    const onData = (chunk: Buffer) => {
      if (ready) return;
      log = (log + chunk.toString()).slice(-4000);
      const match = READY.exec(log);
      if (!match?.[1]) return;
      ready = true;
      signal?.removeEventListener("abort", onAbort);
      resolve({ url: match[1].replace(/\/$/, ""), stop });
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", (code) =>
      reject(new Error(`Playground stopped before it was ready (exit ${code}):\n${log}`)),
    );
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** The pinned Playground CLI. */
export const startPlayground: StartServer = ({ blueprint, port, signal }) => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("@wp-playground/cli/package.json")), "wp-playground.js");
  return startServerProcess(
    [cli, "server", `--port=${port}`, "--php=8.3", `--blueprint=${blueprint}`],
    signal,
  );
};

/** The practice sites this server started, by run id. Lives as long as the server process. */
export class Runs {
  readonly #runs = new Map<string, Run>();

  constructor(
    private readonly root: string,
    private readonly start: StartServer = startPlayground,
  ) {}

  async open(site: Site, port: number, signal?: AbortSignal): Promise<Run> {
    for (const run of this.#runs.values()) {
      if (new URL(run.url).port === String(port)) {
        throw new Error(`Port ${port} is used by run ${run.id}. Stop it or pick another port.`);
      }
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "");
    const id = `${site.persona?.name ?? site.siteType}-${stamp}`;
    const dir = join(this.root, id);
    mkdirSync(dir, { recursive: true });
    const server = await this.start({
      blueprint: blueprintUrl(site.siteType, site.anypress),
      port,
      ...(signal ? { signal } : {}),
    });
    const run = { ...site, id, url: server.url, dir, screenshots: 0, stop: server.stop };
    this.#runs.set(id, run);
    return run;
  }

  get(id: string): Run {
    const run = this.#runs.get(id);
    if (!run) throw new Error(`No running site with run id ${id}. fluent_start_site returns it.`);
    return run;
  }

  async close(id: string): Promise<void> {
    const run = this.get(id);
    await run.stop();
    this.#runs.delete(id);
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.#runs.keys()].map((id) => this.close(id)));
  }
}
