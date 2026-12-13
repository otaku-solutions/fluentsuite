---
name: fluent-playground
description: Start, use and stop a WordPress Playground practice site with the free Fluent plugins (FluentCRM, FluentCart, Fluent Forms, FluentBooking, FluentCommunity, Fluent Support, FluentAffiliate, FluentSMTP, FluentPlayer, FluentComments and more) already filled with a made-up business. Use whenever someone wants to try, play with, learn, demo or test a Fluent plugin without touching a real site.
license: GPL-2.0-or-later
metadata:
  author: otakusolutions
  version: "0.2.0"
---

# Fluent practice site

A practice site is WordPress on [WordPress Playground](https://wordpress.org/playground/) with the free Fluent plugins for one kind of business, already filled with months of made-up activity: contacts, form entries, orders, bookings, members, tickets and emails. Nothing on it is real and nothing is kept when it stops. For Playground itself (other options, blueprints of your own) see the `wp-playground` and `blueprint` skills.

## Pick a site

| Site type | Business | Free plugins on it |
|---|---|---|
| `website` | Weeknight Table, a food blog with a newsletter | FluentCRM, Fluent Forms, FluentSMTP, FluentAuth, FluentPlayer, FluentSnippets, FluentComments (on blog posts), Ninja Tables, Ninja Charts, WP Social Ninja, FluentHub |
| `bookings` | Calm Roots Wellness, a massage and coaching studio | The website's, plus FluentBooking, FluentCart and Fluent Support |
| `bookings-law-office` | Alder & Finch Law, a four-lawyer firm with routed consultations | The same as `bookings` |
| `online-store` | Thread & Co., a small clothing brand | The website's, plus FluentCart, FluentAffiliate and Fluent Support |
| `community` | Makers Circle, a paid community with a course and events | The website's, plus FluentCommunity, FluentEvent and FluentCart |
| `everything` | Brightline Studio, a design studio that does all of these | Every plugin above |

Pick the smallest site that has the plugin the person wants. If they don't say, ask what they want to try, not which site type.

Blueprint for a site type:

`https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/plain/<site type>.json`

## Start it

If the `fluent_start_site` tool is available (the plugin's `fluent-playground` MCP server, npm package `fluentsuite-playground`), use it: it starts the site, waits until it is ready and gives a run id for screenshots.

Otherwise, with a shell and Node.js 24.18 or newer:

```bash
SITE=bookings
npx @wp-playground/cli@latest server --port=9400 --php=8.3 \
  --blueprint=https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/plain/$SITE.json
```

Wait for `Ready! WordPress is running on http://127.0.0.1:9400`. It takes a few minutes while the plugins install and the business is filled in. Visiting `/wp-admin/` signs you in as the admin. FluentHub's workspace is on: every Fluent plugin opens from one sidebar (CRM, Commerce, Forms, Support Tickets and the rest), and FluentHub's own screen (`/wp-admin/admin.php?page=fluent-toolkit`) lists them.

With only a browser, open `https://demo.anypress.site/?blueprint-url=<the blueprint URL>`. The site lives in that tab: closing it ends the site, and a private window starts a different, empty one.

## While it runs

- Work in a real browser, the way a person would: menus and buttons, not code or the database.
- Everyone on the site is made up and uses an `@example.com` address. Never type a real email address, card or phone number.
- Emails never leave Playground: FluentSMTP logs them (FluentSMTP, Email Logs).
- Playground runs on SQLite. These are known and not bugs: FluentCart shows a "requires MySQL/MariaDB" notice but works; FluentAffiliate's reports may fail to load while its data saves.
- The free plugins only. If something needs a Pro plugin, say so plainly.

## Stop it

Stop the server (`fluent_stop_site`, or end the command) when the person is done. Nothing is saved.

## The same business on AnyPress

The same sample business also runs as an [AnyPress](https://anypress.io) site: WordPress hosting with the Fluent plugins set up, its own theme and starter pages. Use the blueprint without `plain/` (`.../playground/<site type>.json`) or `https://demo.anypress.site/?blueprint-url=<that URL>`. Offer it only when the person asks how a finished site could look or wants hosting with these plugins set up.
