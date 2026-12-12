# fluentsuite-personas

An MCP server for the [Fluent Personas](../../plugins/fluent-personas) skills. It gives an agent fixed tools for a persona test, so every run starts the site, saves screenshots and writes the report the same way.

| Tool | What it does |
|---|---|
| `persona_list` | Every persona and the site type its test runs on |
| `persona_start_site` | Starts the persona's site on WordPress Playground (PHP 8.3, filled with sample data) and waits until it is ready. Returns a run id |
| `persona_screenshot` | Saves a full-page screenshot of a page, signed in as the admin or as a logged-out visitor, as `NN-name.png` in the run folder |
| `persona_report` | Writes `report.md` in the run folder: one row per job with Passed, Broken, Confusing, Needs Pro or Couldn't try, then the details |
| `persona_stop_site` | Stops the site. The run folder stays |

## Running it

Needs Node 24.18 or newer and a Chrome or Chromium binary.

```json
{
  "mcpServers": {
    "fluent-personas": {
      "command": "node",
      "args": ["packages/personas/dist/bin.js"],
      "env": { "FLUENT_PERSONAS_DIR": "persona-runs" }
    }
  }
}
```

Build it first with `pnpm --filter fluentsuite-personas build`.

| Setting | Default | |
|---|---|---|
| `FLUENT_PERSONAS_DIR` | `./persona-runs` | Where run folders go |
| `FLUENT_PERSONAS_CHROMIUM` | Playwright's Chromium (`npx playwright install chromium`) | Path to a Chrome or Chromium binary |
| `FLUENT_PERSONAS_SKILLS` | The plugin's `skills` folder | Where the persona skills are read from |
