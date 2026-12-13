import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

/** The store template's site types that have a Playground blueprint. */
export const SITE_TYPES = [
  "website",
  "bookings",
  "bookings-law-office",
  "online-store",
  "community",
  "everything",
] as const;
export type SiteType = (typeof SITE_TYPES)[number];

const BLUEPRINT_BASE =
  "https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/";

/** The plain blueprint (WordPress's default theme, only the Fluent plugins) or the AnyPress one (its theme and pages). */
export const blueprintUrl = (siteType: SiteType, anypress = false) =>
  `${BLUEPRINT_BASE}${anypress ? "" : "plain/"}${siteType}.json`;

export interface Persona {
  name: string;
  description: string;
  siteType: SiteType;
}

const Frontmatter = z.looseObject({ name: z.string(), description: z.string() });
const SITE_TYPE_LINE = /Site type for fluent-persona-test: `([a-z-]+)`/;

/**
 * Where the persona skills are: FLUENT_PLAYGROUND_SKILLS, the copy packed with the npm package, or the plugin
 * folder in this repository.
 */
function skillsDir(): string {
  const fromEnv = process.env.FLUENT_PLAYGROUND_SKILLS;
  if (fromEnv) return fromEnv;
  const packed = fileURLToPath(new URL("../skills/", import.meta.url));
  if (existsSync(packed)) return packed;
  return fileURLToPath(new URL("../../../plugins/fluent-playground/skills/", import.meta.url));
}

/** Every persona-* skill in `dir`, with the site type its SKILL.md names. */
export function loadPersonas(dir: string = skillsDir()): Persona[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("persona-"))
    .map((d) => {
      const text = readFileSync(`${dir}/${d.name}/SKILL.md`, "utf8");
      const yaml = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
      const front = Frontmatter.parse(parseYaml(yaml));
      const siteType = z.enum(SITE_TYPES).parse(SITE_TYPE_LINE.exec(text)?.[1]);
      return { name: front.name, description: front.description, siteType };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
