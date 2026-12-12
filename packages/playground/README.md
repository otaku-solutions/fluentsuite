# fluentsuite-playground

An MCP server for the [Fluent Playground](../../plugins/fluent-playground) skills. It gives an agent fixed tools to start a WordPress Playground practice site with the free Fluent plugins and a made-up business, show its pages and run persona tests, so every run starts the site, saves screenshots and writes the report the same way.

| Tool | What it does |
|---|---|
| `fluent_start_site` | Starts a practice site for a site type, or a persona's site, on WordPress Playground (PHP 8.3) and waits until it is ready. Plain by default; `anypress: true` starts the AnyPress version of the same business. Returns a run id |
| `fluent_screenshot` | Saves a full-page screenshot of a page, signed in as the admin or as a logged-out visitor, as `NN-name.png` in the run folder, and shows it |
| `fluent_stop_site` | Stops the site. The run folder stays |
| `persona_list` | Every persona and the site type its test runs on |
| `persona_report` | For a persona's site: writes `report.md` in the run folder, one row per job with Passed, Broken, Confusing, Needs Pro or Couldn't try, then the details |

## Running it

Needs Node 24.18 or newer and a Chrome or Chromium binary.

```json
{
  "mcpServers": {
    "fluent-playground": {
      "command": "node",
      "args": ["packages/playground/dist/bin.js"],
      "env": { "FLUENT_PLAYGROUND_DIR": "playground-runs" }
    }
  }
}
```

Build it first with `pnpm --filter fluentsuite-playground build`.

| Setting | Default | |
|---|---|---|
| `FLUENT_PLAYGROUND_DIR` | `./playground-runs` | Where run folders go |
| `FLUENT_PLAYGROUND_CHROMIUM` | Playwright's Chromium (`npx playwright install chromium`) | Path to a Chrome or Chromium binary |
| `FLUENT_PLAYGROUND_SKILLS` | The plugin's `skills` folder | Where the persona skills are read from |
