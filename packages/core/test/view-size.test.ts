import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// Size budget for the MCP Apps views (ADR-006). vitest.setup.ts builds them before the suite.
// Each view bundles the ext-apps App class with the MCP client SDK's Protocol and zod; the limits
// are about 1.25 times the built size, so a new dependency or a heavier import fails here.
const ROOT = resolve(import.meta.dirname, "../../..");
const VIEW_DIRS = ["packages/crm/ui-dist", "packages/smtp/ui-dist"];
const MAX_BYTES = 290_000;
const MAX_GZIP_BYTES = 79_000;

const views = VIEW_DIRS.flatMap((dir) =>
  readdirSync(join(ROOT, dir))
    .filter((file) => file.endsWith(".html"))
    .map((file) => join(dir, file)),
);

describe("MCP Apps view size", () => {
  it("builds every view", () => {
    expect(views).toEqual(
      expect.arrayContaining([
        "packages/crm/ui-dist/contact-card.html",
        "packages/crm/ui-dist/action-preview.html",
        "packages/smtp/ui-dist/action-preview.html",
      ]),
    );
  });

  it.each(views)("%s stays within its budget", (view) => {
    const html = readFileSync(join(ROOT, view));
    expect(html.byteLength).toBeLessThanOrEqual(MAX_BYTES);
    expect(gzipSync(html).byteLength).toBeLessThanOrEqual(MAX_GZIP_BYTES);
  });
});
