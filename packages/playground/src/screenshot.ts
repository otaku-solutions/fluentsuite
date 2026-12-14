import { join } from "node:path";
import { type Browser, chromium, type LaunchOptions } from "playwright-core";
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
 * The browsers to try, in order. FLUENT_PLAYGROUND_CHROMIUM wins when set. Otherwise Playwright's own Chromium
 * (`npx playwright install chromium`), then an installed Google Chrome, then the Chrome that CHROME_PATH or
 * CHROME_BIN names (Claude Code on the web sets both), so a fresh machine with only Chrome still takes screenshots.
 */
export function browserCandidates(env: NodeJS.ProcessEnv = process.env): LaunchOptions[] {
  if (env.FLUENT_PLAYGROUND_CHROMIUM) return [{ executablePath: env.FLUENT_PLAYGROUND_CHROMIUM }];
  const paths = [env.CHROME_PATH, env.CHROME_BIN].filter((path): path is string => Boolean(path));
  return [
    {},
    { channel: "chrome" },
    ...[...new Set(paths)].map((executablePath) => ({ executablePath })),
  ];
}

/** Launches the first candidate that starts; throws the first error when none does. */
export async function launchFirst<T>(
  candidates: LaunchOptions[],
  launch: (options: LaunchOptions) => Promise<T>,
): Promise<T> {
  let first: unknown;
  for (const options of candidates) {
    try {
      return await launch(options);
    } catch (error) {
      first ??= error;
    }
  }
  throw first;
}

/** Headless Chromium through playwright-core, from the first browser in browserCandidates() that starts. */
export const shootWithChromium: Shoot = async ({ url, signedIn, file, width }) => {
  const context = await (await sharedBrowser()).newContext({ viewport: { width, height: 900 } });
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

/** Runs `fn` once for every caller that arrives while a call is still running; the next call after it runs again. */
export function shareInFlight<T>(fn: () => Promise<T>): {
  run: () => Promise<T>;
  inFlight: () => Promise<T> | undefined;
} {
  let pending: Promise<T> | undefined;
  return {
    run: () =>
      (pending ??= fn().finally(() => {
        pending = undefined;
      })),
    inFlight: () => pending,
  };
}

/** One browser for every screenshot: screenshots taken at the same time share its launch. */
const launch = shareInFlight(async () => {
  browser = await launchFirst(browserCandidates(), (options) => chromium.launch(options));
  return browser;
});
const sharedBrowser = (): Promise<Browser> => (browser ? Promise.resolve(browser) : launch.run());

export async function closeBrowser(): Promise<void> {
  await launch.inFlight()?.catch(() => undefined);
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
