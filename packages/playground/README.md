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

The Fluent Playground plugin starts it for you. To add it to another MCP client:

```json
{
  "mcpServers": {
    "fluent-playground": {
      "command": "npx",
      "args": ["-y", "fluentsuite-playground@0"],
      "env": { "FLUENT_PLAYGROUND_DIR": "playground-runs" }
    }
  }
}
```

From a clone of this repository, build it with `pnpm --filter fluentsuite-playground build` and run `node packages/playground/dist/bin.js`.

Screenshots use the first browser that starts: `FLUENT_PLAYGROUND_CHROMIUM` if set, then Playwright's Chromium, then an installed Google Chrome, then `CHROME_PATH` or `CHROME_BIN`.

| Setting | Default | |
|---|---|---|
| `FLUENT_PLAYGROUND_DIR` | `./playground-runs` | Where run folders go |
| `FLUENT_PLAYGROUND_CHROMIUM` | The first browser that starts (above) | Path to a Chrome or Chromium binary |
| `FLUENT_PLAYGROUND_SKILLS` | The plugin's `skills` folder | Where the persona skills are read from |

## Releasing

Raise `version` in `package.json` in the pull request. After it merges, push a tag `playground-v<version>`; the **Release fluentsuite-playground** workflow checks the tag, builds, tests and publishes with provenance through npm Trusted Publishing, so no npm token is stored.

The first version has to be published once by hand by the npm account that will own the package (`npm publish --access public` in this folder, after `pnpm build`). Then trust the workflow, with npm 11.15.0 or newer:

```sh
npm trust github fluentsuite-playground --file release-playground.yml --repo otaku-solutions/fluentsuite --allow-publish
```

## License

The server's code is MIT. The package also carries the plugin's persona skills (`skills/`, copied in when it is packed), which are GPL-2.0-or-later.
