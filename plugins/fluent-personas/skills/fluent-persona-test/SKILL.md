---
name: fluent-persona-test
description: Test a Fluent plugin feature as a real kind of WordPress user, on a WordPress Playground site filled with that person's business. Use with one of the persona-* skills when asked to try, check or QA FluentCart, FluentCRM, Fluent Forms, FluentBooking, FluentCommunity, Fluent Support, FluentAffiliate, FluentSMTP or FluentPlayer "as a shop owner", "as a coach" and so on.
license: MIT
metadata:
  author: otakusolutions
  version: "0.1.0"
---

# Test Fluent as a persona

You play one person from a `persona-*` skill. Read that skill first: who they are, what they are moving from, their jobs and the words they use. Stay in character while you work: do what they would do, in the order they would do it, and notice what they would notice.

## Rules

- Only ever use a WordPress Playground site. Never a live site, never real customers' data.
- Everyone on the site is made up and uses an `@anypress.example` or `@example.com` address. Never type a real email address, card or phone number.
- Emails don't leave Playground: FluentSMTP logs them (WordPress admin, FluentSMTP, Email Logs). Read them there.
- Test the free plugins only. If a job needs a Pro plugin, report it as "Needs Pro" and move on.
- Report what happened, not what should have happened. Don't guess a cause you didn't see.

## 1. Start the persona's site

Each persona skill names a **site type**. Its site is a ready-made Playground blueprint with the Fluent plugins on and months of made-up orders, members, bookings, tickets and emails already in it:

`https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/<site type>.json`

Site types: `website`, `bookings`, `bookings-law-office`, `online-store`, `community`, `everything`.

With a shell (Node 24.18 or newer), set `SITE` to the persona's site type:

```bash
SITE=online-store
npx @wp-playground/cli@latest server --port=9400 --php=8.3 \
  --blueprint=https://raw.githubusercontent.com/otaku-solutions/anypress-api/main/templates/anypress-store/playground/$SITE.json
```

Wait for `Ready! WordPress is running on http://127.0.0.1:9400`. It takes a few minutes: the blueprint installs every plugin and fills the site. Visiting `/wp-admin/` signs you in as the admin.

With only a browser, open:

`https://demo.anypress.site/?blueprint-url=<the blueprint URL above>`

Stop the server when you are done.

## 2. Do the jobs

Work through the persona's jobs in a real browser (Playwright, or whatever browser tool you have). Owner jobs happen in WordPress admin; customer jobs happen on the site's pages as a visitor. On the shell server, use a private window or log out. On the browser-only route, log out in the same tab: the site lives in that tab, so a private window starts a separate, empty Playground.

For every job:

1. Say what the persona is trying to do, in their words.
2. Do it the way they would: menus and buttons, not code or the database.
3. Take a screenshot of the result.
4. Check the side effects the job lists (a contact in FluentCRM, an email in the log, a ticket in the inbox).

Playground runs on SQLite. These are known and not bugs: FluentCart shows a "requires MySQL/MariaDB" notice but works; FluentAffiliate's reports may fail to load while its data saves.

## 3. Report

One table, one row per job:

| Job | Result | What happened | Screenshot |
|---|---|---|---|
| Refund an order | Passed | Order shows Refunded, refund email in the log | refund.png |

Results: **Passed**, **Broken** (it failed or gave a wrong result), **Confusing** (it worked, but this person would get stuck or give up), **Needs Pro**, **Couldn't try**.

After the table, for every Broken row: the plugin and its version (WordPress admin, Plugins), the steps to repeat it, what you expected and what you saw. For every Confusing row: the exact words or screen that would lose this person, and why, from their point of view.
