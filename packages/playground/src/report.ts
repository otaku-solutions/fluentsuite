import { z } from "zod";

/** The result labels of the fluent-persona-test skill. */
const RESULTS = ["Passed", "Broken", "Confusing", "Needs Pro", "Couldn't try"] as const;

export const ReportRow = z.object({
  job: z.string().min(1).describe("The job, in the persona's words"),
  result: z.enum(RESULTS),
  what_happened: z.string().min(1).describe("What you saw, not what should have happened"),
  screenshot: z.string().optional().describe("File name from fluent_screenshot"),
});
export type ReportRow = z.infer<typeof ReportRow>;

// Backslashes first, so a backslash in the text can't undo the escape of a pipe after it.
const cell = (text: string) =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join(" ");

/** The report in the skill's format: a heading, one table row per job, then the details. */
export function renderReport(
  persona: string,
  siteType: string,
  rows: readonly ReportRow[],
  details: string,
): string {
  const counts = RESULTS.map((r) => [r, rows.filter((row) => row.result === r).length] as const)
    .filter(([, n]) => n > 0)
    .map(([r, n]) => `${n} ${r}`)
    .join(", ");
  return [
    `# ${persona} on ${siteType}`,
    "",
    counts,
    "",
    "| Job | Result | What happened | Screenshot |",
    "|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${cell(r.job)} | ${r.result} | ${cell(r.what_happened)} | ${r.screenshot ? cell(r.screenshot) : ""} |`,
    ),
    ...(details.trim() ? ["", details.trim()] : []),
    "",
  ].join("\n");
}
