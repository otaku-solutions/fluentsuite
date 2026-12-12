import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { loadSkills } from "../src/skills.js";

// The agent plugins in plugins/ (Agent Skills + Agent Plugins format, with Claude Code and Codex marketplaces).
const ROOT = resolve(import.meta.dirname, "../../..");
const PLUGINS = join(ROOT, "plugins");
const NAME = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

// Agent Plugins 1.0.0 manifest: only the keys the spec allows.
const PortableManifest = z.strictObject({
  $schema: z.literal("https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"),
  name: z.string().regex(NAME),
  version: z.string(),
  description: z.string(),
  author: z.unknown().optional(),
  homepage: z.string().optional(),
  repository: z.unknown().optional(),
  license: z.string(),
  keywords: z.array(z.string()).optional(),
  extensions: z.unknown().optional(),
});
const ClaudeManifest = z.looseObject({
  name: z.string(),
  version: z.string(),
  description: z.string(),
  license: z.string(),
});
const ClaudeMarketplace = z.looseObject({
  plugins: z.array(z.looseObject({ name: z.string(), source: z.string() })),
});
const AgentsMarketplace = z.looseObject({
  plugins: z.array(
    z.looseObject({
      name: z.string(),
      source: z.strictObject({ source: z.literal("local"), path: z.string() }),
      policy: z.looseObject({
        installation: z.enum(["AVAILABLE", "INSTALLED_BY_DEFAULT", "NOT_AVAILABLE"]),
        authentication: z.string().min(1),
      }),
      category: z.string().min(1),
    }),
  ),
});

const plugins = readdirSync(PLUGINS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

describe("agent plugins", () => {
  it("has at least one plugin", () => {
    expect(plugins.length).toBeGreaterThan(0);
  });

  for (const name of plugins) {
    const dir = join(PLUGINS, name);
    describe(name, () => {
      it("has valid Agent Skills (name matches folder, description within the spec's 1024 characters)", () => {
        const skills = loadSkills(join(dir, "skills"));
        expect(skills.length).toBeGreaterThan(0);
        for (const skill of skills) {
          expect(String(skill.frontmatter.description).length, skill.name).toBeLessThanOrEqual(
            1024,
          );
        }
      });

      it("has an Agent Plugins manifest and a matching Claude Code manifest", () => {
        const portable = PortableManifest.parse(readJson(join(dir, "plugin.json")));
        const claude = ClaudeManifest.parse(readJson(join(dir, ".claude-plugin/plugin.json")));
        expect(portable.name).toBe(name);
        for (const key of ["name", "version", "description", "license"] as const) {
          expect(claude[key], key).toBe(portable[key]);
        }
      });

      it("is listed in both marketplaces", () => {
        const claude = ClaudeMarketplace.parse(
          readJson(join(ROOT, ".claude-plugin/marketplace.json")),
        );
        const agents = AgentsMarketplace.parse(
          readJson(join(ROOT, ".agents/plugins/marketplace.json")),
        );
        expect(claude.plugins.find((p) => p.name === name)?.source).toBe(`./plugins/${name}`);
        expect(agents.plugins.find((p) => p.name === name)?.source).toEqual({
          source: "local",
          path: `./plugins/${name}`,
        });
      });
    });
  }

  it("names every skill once across plugins and products", () => {
    const names = [
      ...plugins.flatMap((p) => loadSkills(join(PLUGINS, p, "skills")).map((s) => s.name)),
      ...["crm", "forms", "smtp"]
        .map((p) => join(ROOT, "packages", p, "skills"))
        .filter((d) => existsSync(d))
        .flatMap((d) => loadSkills(d).map((s) => s.name)),
    ];
    expect(new Set(names).size).toBe(names.length);
  });
});
