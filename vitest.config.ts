import { defineConfig } from "vitest/config";

// Vite's default server conditions, prefixed with ours, without "module": Node never resolves it,
// and packages such as @opentelemetry/api (a dependency of the MCP SDK) publish an ESM build
// under it that only bundlers can load.
const conditions = ["@fluentsuite/source", "node", "development|production"];

export default defineConfig({
  // Resolve workspace packages to their TypeScript sources, so tests never need a build.
  resolve: { conditions: conditions },
  ssr: { resolve: { conditions: conditions } },
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    environment: "node",
    globalSetup: ["./vitest.setup.ts"],
    testTimeout: 15_000,
  },
});
