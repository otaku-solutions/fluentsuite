# Fluent Playground

Skills that let an AI agent start a practice WordPress site with the free Fluent plugins (FluentCart, FluentCRM, Fluent Forms, FluentBooking, FluentCommunity, Fluent Support, FluentAffiliate, FluentSMTP, FluentPlayer, FluentComments), filled with a made-up business, and then help you play with it, learn how each plugin works and test it the way real users would. Sites run on [WordPress Playground](https://wordpress.org/playground/): nothing is installed on a real server and nothing is kept when you stop.

Ask your agent, for example: "Start a Fluent practice shop", "Show me how FluentBooking round-robin calendars work" or "Test FluentCart refunds as the shop owner persona."

## Skills

| Skill | What it does |
|---|---|
| `fluent-playground` | Starts a practice site of one type, filled with a sample business |
| `fluent-learn` | Walks you through one plugin or task on that site, step by step, and proves it works |
| `fluent-persona-test` | Runs a persona's everyday jobs and writes a report: passed, broken, confusing |
| `persona-shop-owner` | A small shop moving from WooCommerce |
| `persona-community-builder` | A paid community moving from Circle, Skool or BuddyBoss |
| `persona-course-creator` | A course seller moving from LearnDash, Tutor LMS, Kajabi or Teachable |
| `persona-agency-client-site` | A freelancer or agency running a client's site |
| `persona-events-host` | Someone running webinars and live events |
| `persona-newsletter-creator` | A blogger moving from Mailchimp, ConvertKit or ActiveCampaign |
| `persona-coach` | A coach or consultant moving from Calendly or Acuity |
| `wp-playground`, `blueprint` | WordPress's own Playground skills, from [WordPress/agent-skills](https://github.com/WordPress/agent-skills) |

## Practice sites

| Site type | Business | Free plugins on it |
|---|---|---|
| `website` | Weeknight Table, a food blog with a newsletter | FluentCRM, Fluent Forms, FluentSMTP, FluentAuth, FluentPlayer, FluentSnippets, FluentComments (on blog posts), Ninja Tables, Ninja Charts, WP Social Ninja, FluentHub |
| `bookings` | Calm Roots Wellness, a massage and coaching studio | The website's, plus FluentBooking, FluentCart and Fluent Support |
| `bookings-law-office` | Alder & Finch Law, a four-lawyer firm with routed consultations | The same as `bookings` |
| `online-store` | Thread & Co., a small clothing brand | The website's, plus FluentCart, FluentAffiliate and Fluent Support |
| `community` | Makers Circle, a paid community with a course and events | The website's, plus FluentCommunity, FluentEvent and FluentCart |
| `everything` | Brightline Studio, a design studio that does all of these | Every plugin above |

Every person on these sites is made up and uses an `@example.com` address. Emails never leave Playground.

## Install

The skills follow the open [Agent Skills](https://agentskills.io) format and the plugin follows [Agent Plugins](https://agent-plugins.org), so the same files work in several agents.

**Claude Code**

```
/plugin install fluent-playground --marketplace otaku-solutions/fluentsuite
```

**Codex**: this repository lists the plugin in `.agents/plugins/marketplace.json`, so Codex offers it when you work in a clone of the repository.

**Other agents that read Agent Skills** (GitHub Copilot and others): copy the folders in `skills/` into your agent's skills folder, for example `~/.agents/skills/`.

## Tools

The plugin also starts an MCP server, [`fluentsuite-playground`](../../packages/playground) from npm (`npx -y fluentsuite-playground@0`), with fixed tools to start a practice site, take screenshots, stop it and write persona test reports. Agents without it use the skills' shell commands instead.

## Needs

- **Claude Code on the web** (any paid Claude plan) already has everything: a fresh session starts practice sites and takes screenshots with no setup.
- On your own computer: Node.js (the Playground command line asks for 24.18 or newer) and Google Chrome or Playwright's Chromium for screenshots.
- With only a browser, a practice site opens in a browser tab instead, but the agent can't drive it there.

## Try the same on AnyPress

Each sample business also runs as an [AnyPress](https://anypress.io) site, with its theme and starter pages: hosting with the Fluent plugins set up for you.

## License

GPL-2.0-or-later. The `wp-playground` and `blueprint` skills are WordPress's own, also GPL-2.0-or-later, and are refreshed from WordPress/agent-skills every week.
