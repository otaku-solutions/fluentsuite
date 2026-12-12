#!/usr/bin/env node
// Fluent Personas MCP server over stdio. Runs land in FLUENT_PERSONAS_DIR, or ./persona-runs.
import { resolve } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { closeBrowser, createPersonaServer, Runs, shootWithChromium } from "./index.js";

const runs = new Runs(resolve(process.env.FLUENT_PERSONAS_DIR ?? "persona-runs"));
serveStdio(() => createPersonaServer({ runs, shoot: shootWithChromium }));

const shutdown = async () => {
  await Promise.allSettled([runs.closeAll(), closeBrowser()]);
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
process.stdin.once("end", shutdown);
