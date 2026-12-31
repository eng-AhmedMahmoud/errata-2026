---
title: I archived my 2026 by what I got wrong
published: false
tags: devchallenge, newyearchallenge, webdev, postgres
---

*This is a submission for the [DEV New Year Challenge: Build Your 2026 Archive](https://dev.to/challenges/new-year-2026-12-30)*

On 27 November I published an article about sending events from Postgres in the right order. The same day, @sunnatulla_dev ran my loop with one broker timeout, and the order was paid and shipped before it was created.

My DEV year has 82 articles in it. The comments under them turned out to be the better record.

## What I Built

**Errata 2026** is an archive of nine mistakes I published this year. Each entry has the exact sentence or line I got wrong, the reader who caught it, how long it stood, and the fix. Each one also has two buttons: *Run as published* and *Run corrected*.

An error got in if a reader had pointed it out in public and I could make it fail in code. A tenth correction, a deprecated Next.js prop from @emily_carter100, has nothing to run, so it sits in the footer.

Eight of the nine fail silently:

- A rate limiter keyed on a header the caller controls. In the demo, a limit of 5 lets all 20 messages through (@101beardo).
- A security hook that needs `jq`. Without it the script reaches `exit 0` and the secret is read (@sudokat_).
- A CI check for row-level security that skips partitioned tables. It passes while tenant A reads tenant B's invoice (@sunnatulla_dev).

The ninth is the reverse. A proxy weakens an ETag, and every save is refused as a conflict that never happened (@amorizz).

## Demo

**[errata-2026.pages.dev](https://errata-2026.pages.dev)**. Every entry has its own buttons, and nothing needs an account.

![The top of Errata 2026: the headline "82 articles. Nine mistakes I published." above a strip of the year, with a tick for each article and a red bar for each mistake](https://raw.githubusercontent.com/eng-AhmedMahmoud/errata-2026/main/docs/screenshots/top.png)

This is the outbox entry after *Run as published*:

![The outbox entry run as published. The consumer sees order-1 as paid, shipped, created](https://raw.githubusercontent.com/eng-AhmedMahmoud/errata-2026/main/docs/screenshots/outbox-order-published.png)

And the partition check, first as published and then corrected:

![The partition check run as published. CI passes and tenant A reads one row of tenant B](https://raw.githubusercontent.com/eng-AhmedMahmoud/errata-2026/main/docs/screenshots/partition-check-published.png)

![The partition check corrected. CI fails and names the invoices table, and tenant A reads no rows of tenant B](https://raw.githubusercontent.com/eng-AhmedMahmoud/errata-2026/main/docs/screenshots/partition-check-corrected.png)

## Code

{% github eng-AhmedMahmoud/errata-2026 %}

## How I Built It

**Data.** The article list comes from DEV's public API. A sync script also fetches each article and checks that the quoted text is still there. As of 31 December, all nine were still live, and the page says so under each entry.

**Postgres in the page.** Four of the mistakes are about SQL, so I wanted the database to give the verdict. PGlite is Postgres compiled to WebAssembly, and it runs the claim query, the token rotation and the row-level security policies in your browser. It downloads only when you press a button that needs it.

This is the check I published:

```sql
AND relkind = 'r'
```

A partitioned parent has `relkind = 'p'`, so the check never looks at it. The corrected version is `relkind IN ('r', 'p')`.

**Time.** Two of the bugs need minutes to appear. Waiting would make a poor demo, so the benches move the stored timestamps back instead. As far as `now()` can tell, a minute has passed.

**Models, labelled.** Next.js and React do not run inside a bench. Those two use small models, and the page says so next to the button. The shell hook is modelled on the page too, but the tests run both real scripts in bash with `jq` missing.

**Tests.** Every bench has to fail as published and hold when corrected. Two of my own first fixes were too weak, and there are tests for both now. A retry that arrives before the first claim expires must not be acknowledged, or the receipt is still lost. And a thief who refreshes before the user must be locked out too. Whoever goes first, both sessions end and the user signs in again.

The page is rendered at build time with Vite and TypeScript, with no UI framework.

## Where AI comes in

My daily DEV articles are drafted and published by a routine I set up with Claude, and until now I had not said so on the posts. I built this archive, and drafted this post, with Claude Code as well.

The errors went out under my name. Six people read closely enough to find the nine in the archive, and next I am correcting the articles themselves.

Thank you @101beardo, @phongdesigns, @amorizz, @roseparley, @sudokat_, @sunnatulla_dev and @emily_carter100.
