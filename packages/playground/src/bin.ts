#!/usr/bin/env node
// Fluent Playground MCP server over stdio. Runs land in FLUENT_PLAYGROUND_DIR, or ./playground-runs.
import { resolve } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { closeBrowser, createPlaygroundServer, Runs, shootWithChromium } from "./index.js";

const runs = new Runs(resolve(process.env.FLUENT_PLAYGROUND_DIR ?? "playground-runs"));
serveStdio(() => createPlaygroundServer({ runs, shoot: shootWithChromium }));

const shutdown = async () => {
  await Promise.allSettled([runs.closeAll(), closeBrowser()]);
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
process.stdin.once("end", shutdown);
