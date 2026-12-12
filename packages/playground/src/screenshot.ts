import { join } from "node:path";
import { type Browser, chromium } from "playwright-core";
import type { Run } from "./runs.js";

/** Takes a full-page screenshot and writes it to `file`. Swapped out in tests. */
export type Shoot = (options: {
  url: string;
  signedIn: boolean;
  file: string;
  width: number;
}) => Promise<void>;

let browser: Browser | undefined;

/**
 * Headless Chromium through playwright-core. FLUENT_PLAYGROUND_CHROMIUM points at a Chrome or Chromium binary;
 * without it Playwright's own Chromium is used (`npx playwright install chromium`).
 */
export const shootWithChromium: Shoot = async ({ url, signedIn, file, width }) => {
  const executablePath = process.env.FLUENT_PLAYGROUND_CHROMIUM;
  browser ??= await chromium.launch(executablePath ? { executablePath } : {});
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  try {
    // Playground signs every new browser in as the admin; its own logout cookie keeps a visitor signed out.
    if (!signedIn) {
      await context.addCookies([
        { name: "playground_auto_login_already_happened", value: "1", url: new URL("/", url).href },
      ]);
    }
    const page = await context.newPage();
    // Fluent admin screens load their data after the page: wait until the network is quiet.
    await page.goto(url, { waitUntil: "networkidle" });
    await page.screenshot({ path: file, fullPage: true });
  } finally {
    await context.close();
  }
};

export async function closeBrowser(): Promise<void> {
  await browser?.close();
  browser = undefined;
}

/** `NN-name.png` in the run folder, numbered in the order the screenshots were taken. */
export function screenshotFile(run: Run, name: string): string {
  run.screenshots += 1;
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "screenshot";
  return join(run.dir, `${String(run.screenshots).padStart(2, "0")}-${slug}.png`);
}
