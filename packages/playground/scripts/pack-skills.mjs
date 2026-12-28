// Copies the plugin's persona skills into the package before `npm pack`/`npm publish`, so the installed server
// finds them next to dist/ (src/personas.ts looks there first). Only persona-* skills: the rest of the plugin's
// skills are for the agent, not the server.
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";

const from = new URL("../../../plugins/fluent-playground/skills/", import.meta.url);
const to = new URL("../skills/", import.meta.url);
if (!existsSync(from)) throw new Error(`No skills folder at ${from.pathname}`);
rmSync(to, { recursive: true, force: true });
for (const name of readdirSync(from).filter((n) => n.startsWith("persona-"))) {
  cpSync(new URL(`${name}/`, from), new URL(`${name}/`, to), { recursive: true });
}
