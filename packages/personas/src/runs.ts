import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { blueprintUrl, type Persona } from "./personas.js";

export interface Run {
  id: string;
  persona: Persona;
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

/** The pinned Playground CLI, run with this Node. Its output is watched for the ready line. */
export const startPlayground: StartServer = ({ blueprint, port, signal }) => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("@wp-playground/cli/package.json")), "wp-playground.js");
  const child: ChildProcess = spawn(
    process.execPath,
    [cli, "server", `--port=${port}`, "--php=8.3", `--blueprint=${blueprint}`],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      child.kill("SIGTERM");
    });
  return new Promise((resolve, reject) => {
    let log = "";
    const onData = (chunk: Buffer) => {
      log = (log + chunk.toString()).slice(-4000);
      const match = READY.exec(log);
      if (match?.[1]) resolve({ url: match[1].replace(/\/$/, ""), stop });
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", (code) =>
      reject(new Error(`Playground stopped before it was ready (exit ${code}):\n${log}`)),
    );
    signal?.addEventListener("abort", () => void stop().then(() => reject(signal.reason)));
  });
};

/** The persona sites this server started, by run id. Lives as long as the server process. */
export class Runs {
  readonly #runs = new Map<string, Run>();

  constructor(
    private readonly root: string,
    private readonly start: StartServer = startPlayground,
  ) {}

  async open(persona: Persona, port: number, signal?: AbortSignal): Promise<Run> {
    for (const run of this.#runs.values()) {
      if (new URL(run.url).port === String(port)) {
        throw new Error(`Port ${port} is used by run ${run.id}. Stop it or pick another port.`);
      }
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "");
    const id = `${persona.name}-${stamp}`;
    const dir = join(this.root, id);
    mkdirSync(dir, { recursive: true });
    const server = await this.start({
      blueprint: blueprintUrl(persona.siteType),
      port,
      ...(signal ? { signal } : {}),
    });
    const run = { id, persona, url: server.url, dir, screenshots: 0, stop: server.stop };
    this.#runs.set(id, run);
    return run;
  }

  get(id: string): Run {
    const run = this.#runs.get(id);
    if (!run) throw new Error(`No running site with run id ${id}. persona_start_site returns it.`);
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
