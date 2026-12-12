# Fluent Personas

Skills that let an AI agent act as a real kind of WordPress user and test the free Fluent plugins (FluentCart, FluentCRM, Fluent Forms, FluentBooking, FluentCommunity, Fluent Support, FluentAffiliate, FluentSMTP, FluentPlayer) on a WordPress Playground site filled with that person's business.

Ask your agent, for example: "Test FluentBooking as the coach persona" or "Be the shop owner and try refunds and subscriptions in FluentCart."

| Skill | Who | Site |
|---|---|---|
| `persona-shop-owner` | A small shop moving from WooCommerce | Clothing shop with six months of orders |
| `persona-community-builder` | A paid community moving from Circle, Skool or BuddyBoss | Community with spaces, posts and members |
| `persona-course-creator` | A course seller moving from LearnDash, Tutor LMS, Kajabi or Teachable | Course with lessons and students |
| `persona-agency-client-site` | A freelancer or agency running a client's site | Law firm with routed bookings and leads |
| `persona-events-host` | Someone running webinars and live events | Community with past and upcoming events |
| `persona-newsletter-creator` | A blogger moving from Mailchimp, ConvertKit or ActiveCampaign | Food blog with a newsletter |
| `persona-coach` | A coach or consultant moving from Calendly or Acuity | Studio with calendars and bookings |
| `fluent-persona-test` | How to start the site, do the jobs and write the report | |

Every site is made up: the people use `.example` addresses and no email leaves Playground.

## Install

The skills follow the open [Agent Skills](https://agentskills.io) format and the plugin follows [Agent Plugins](https://agent-plugins.org), so the same files work in several agents.

**Claude Code**

```
/plugin install fluent-personas --marketplace otaku-solutions/fluentsuite
```

**Codex**: this repository lists the plugin in `.agents/plugins/marketplace.json`, so Codex offers it when you work in a clone of the repository.

**Other agents that read Agent Skills** (GitHub Copilot and others): copy the folders in `skills/` into your agent's skills folder, for example `~/.agents/skills/`.

## Needs

- Node.js 24.18 or newer for the Playground command line, or a browser for the hosted Playground.
- A browser the agent can drive (Playwright or your agent's browser tool) for the jobs.
