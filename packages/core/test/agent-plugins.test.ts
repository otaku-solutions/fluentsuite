import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSkills } from "../src/skills.js";

// The agent plugins in plugins/ (Agent Skills + Agent Plugins format, with Claude Code and Codex marketplaces).
const ROOT = resolve(import.meta.dirname, "../../..");
const PLUGINS = join(ROOT, "plugins");
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const NAME = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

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
        const portable = read(join(dir, "plugin.json"));
        const claude = read(join(dir, ".claude-plugin/plugin.json"));
        expect(portable.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
        expect(portable.name).toBe(name);
        expect(portable.name).toMatch(NAME);
        const allowed = [
          "$schema",
          "name",
          "version",
          "description",
          "author",
          "homepage",
          "repository",
          "license",
          "keywords",
          "extensions",
        ];
        expect(Object.keys(portable).filter((k) => !allowed.includes(k))).toEqual([]);
        for (const key of ["name", "version", "description", "license"]) {
          expect(claude[key], key).toBe(portable[key]);
        }
      });

      it("is listed in both marketplaces", () => {
        const claude = read(join(ROOT, ".claude-plugin/marketplace.json"));
        const agents = read(join(ROOT, ".agents/plugins/marketplace.json"));
        const inClaude = claude.plugins.find((p: { name: string }) => p.name === name);
        const inAgents = agents.plugins.find((p: { name: string }) => p.name === name);
        expect(inClaude?.source).toBe(`./plugins/${name}`);
        expect(inAgents?.source).toEqual({ source: "local", path: `./plugins/${name}` });
        expect(inAgents?.policy?.installation).toBeTruthy();
        expect(inAgents?.policy?.authentication).toBeTruthy();
        expect(inAgents?.category).toBeTruthy();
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
