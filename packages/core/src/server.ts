import { McpServer } from "@modelcontextprotocol/server";
import {
  type SkillFileEntry,
  type SkillFiles,
  SkillsExtension,
} from "@modelcontextprotocol/server/ext/skills";
import { nodeSkillFiles } from "@modelcontextprotocol/server/ext/skills/node";
import type { FluentSuiteConfig, ProductId } from "./config.js";
import { FluentSuiteError } from "./errors.js";
import { createLogger, type Logger } from "./logger.js";
import { SafetyGuard } from "./safety.js";
import { type AnyToolDefinition, registerTools } from "./tool.js";
import { registerViews, type ViewDefinition } from "./ui/views.js";
import { type FetchLike, WordPressClient } from "./wp/client.js";

export const SERVER_NAME = "fluentsuite";
export const SERVER_VERSION = "0.1.0";

/** Everything a product needs to build its tools. Built once per process. */
export interface ProductContext {
  config: FluentSuiteConfig;
  wp: WordPressClient;
  logger: Logger;
}

/**
 * A product module (FluentCRM, FluentSMTP, …). Products are plain data plus a tool factory, so
 * the combined server and each standalone server are assembled the same way.
 */
export interface Product {
  id: ProductId;
  /** Display name, e.g. "FluentCRM". */
  title: string;
  /** One paragraph for the server instructions: what the tools cover and how to use them. */
  instructions: string;
  tools: (ctx: ProductContext) => readonly AnyToolDefinition[];
  views?: readonly ViewDefinition[];
  /** Folder of the product's skills: one folder per skill, each with a `SKILL.md` (Agent Skills). */
  skills?: string;
}

export interface ServerFactoryOptions {
  config: FluentSuiteConfig;
  /** All products this binary ships; only those enabled in config are served. */
  products: readonly Product[];
  /** Injected for tests (mock WordPress). */
  fetch?: FetchLike;
  logger?: Logger;
}

export interface ServerFactory {
  (): McpServer;
  /** Names of the products actually served. */
  products: readonly Product[];
  guard: SafetyGuard;
  logger: Logger;
}

/** Skills lists and reads may be cached for five minutes by any client: they never change while the process runs. */
const SKILLS_CACHE = { ttlMs: 300_000, cacheScope: "public" } as const;

/**
 * One storage adapter over every product's skills folder, because a server serves one skills
 * catalog. Skill folders stay at the top, so URIs stay `skill://<name>/<path>`. A skill name in
 * two products fails startup: names carry the product prefix and must be unique.
 */
async function productSkillFiles(dirs: readonly string[]): Promise<SkillFiles> {
  const owners = new Map<string, SkillFiles>();
  const top: SkillFileEntry[] = [];
  for (const dir of dirs) {
    const files = nodeSkillFiles(dir);
    for (const entry of await files.list("")) {
      if (entry.kind === "file" || entry.name.startsWith(".")) continue;
      if (owners.has(entry.name)) {
        throw new Error(`Duplicate skill name "${entry.name}" (also in ${dir})`);
      }
      owners.set(entry.name, files);
      top.push(entry);
    }
  }
  const owner = (path: string): SkillFiles => {
    const files = owners.get(path.split("/")[0] ?? "");
    if (!files) throw new Error(`No skill file at ${path}`);
    return files;
  };
  return {
    list: async (dir) => (dir === "" ? top : owner(dir).list(dir)),
    read: async (path) => owner(path).read(path),
  };
}

function instructionsFor(products: readonly Product[], guard: SafetyGuard): string {
  const mode = guard.writesEnabled
    ? `Writes are ENABLED. Every write tool previews by default (dry_run=true). Bulk (over ${guard.policy.bulkThreshold} records), destructive and email-sending actions need the user's explicit approval: show the preview, then pass the confirmation_token from it.`
    : "This server is READ-ONLY. Write tools are not available.";
  const sending = guard.sendingEnabled
    ? "Email sending is ENABLED: sending tools always preview the audience first and need a confirmation token. Never send without the user's explicit yes."
    : "Email sending is DISABLED: no tool can send or schedule email.";
  return [
    "FluentSuite: task-shaped tools for the Fluent WordPress plugins (not affiliated with WPManageNinja).",
    mode,
    sending,
    "Never invent contact data. Prefer one task-shaped call over many small ones. Paginated tools return a cursor; pass it back unchanged to get the next page.",
    ...products.map((p) => `${p.title}: ${p.instructions}`),
  ].join("\n\n");
}

/**
 * Build the per-request server factory. Both transports call it: Streamable HTTP once per request
 * (stateless), stdio once per connection. Everything expensive (config, WordPress client, safety
 * guard, skills catalog) is created once here and shared. Invalid skills fail here, at startup.
 */
export async function createServerFactory(options: ServerFactoryOptions): Promise<ServerFactory> {
  const { config } = options;
  const logger = options.logger ?? createLogger(config.logLevel);
  const guard = new SafetyGuard(config.writes);
  const enabled = options.products.filter((p) => config.products.includes(p.id));
  const missing = config.products.filter((id) => !options.products.some((p) => p.id === id));
  if (missing.length) {
    logger.warn("products enabled in config are not available in this build", { missing });
  }
  if (!enabled.length) {
    throw new Error(
      `None of the configured products (${config.products.join(", ")}) are available.`,
    );
  }

  const wp = new WordPressClient({
    siteUrl: config.site.url,
    username: config.site.username,
    applicationPassword: config.site.applicationPassword,
    timeoutMs: config.request.timeoutMs,
    retries: config.request.retries,
    logger,
    userAgent: `FluentSuite/${SERVER_VERSION}`,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  const ctx: ProductContext = { config, wp, logger };
  const tools = enabled.flatMap((p) => p.tools(ctx));
  const allow = config.tools ? new Set(config.tools) : undefined;
  const unknown = config.tools?.filter((name) => !tools.some((t) => t.name === name)) ?? [];
  if (unknown.length) {
    throw new FluentSuiteError(
      "config_invalid",
      `Unknown tools in tools (FLUENTSUITE_TOOLS): ${unknown.join(", ")}. Available: ${tools
        .map((t) => t.name)
        .sort()
        .join(", ")}.`,
    );
  }
  const views = enabled.flatMap((p) => p.views ?? []);
  const skillDirs = enabled.flatMap((p) => (p.skills ? [p.skills] : []));
  // strict: invalid frontmatter, or a name that differs from its folder, fails startup.
  const skills = skillDirs.length
    ? await SkillsExtension.load(await productSkillFiles(skillDirs), {
        strict: true,
        cacheHint: SKILLS_CACHE,
        pageSize: Number.POSITIVE_INFINITY,
        onWarning: (warning) => logger.warn("skill warning", { ...warning }),
      })
    : undefined;
  const instructions = instructionsFor(enabled, guard);

  const factory = (() => {
    const server = new McpServer(
      { name: SERVER_NAME, version: SERVER_VERSION, title: "FluentSuite" },
      { instructions, ...(skills ? { extensions: [skills] } : {}) },
    );
    registerTools(server, tools, { guard, logger, ...(allow ? { allow } : {}) });
    registerViews(server, views);
    return server;
  }) as ServerFactory;
  factory.products = enabled;
  factory.guard = guard;
  factory.logger = logger;
  return factory;
}
