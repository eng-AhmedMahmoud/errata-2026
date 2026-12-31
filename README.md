# Errata 2026

Live: https://errata-2026.pages.dev

My 2026 on DEV, filed by what I got wrong: nine mistakes from the articles I published this year, the readers who caught
them, and code that runs each one twice, as published and as corrected.

Built for the [DEV New Year Challenge](https://dev.to/challenges/new-year-2026-12-30), *Build Your 2026 Archive*.

## Run it

Needs Node 24 or newer and pnpm.

```sh
pnpm install
pnpm exec vite     # or `pnpm dev`, which uses portless for a local HTTPS address
pnpm check         # lint, type check, tests, production build
pnpm sync          # refresh article data from DEV's public API (no key)
```

## How it works

- `src/data/errata.ts` holds the nine entries. Every quote is the exact published text.
- `src/data/posts.json` and `status.json` come from `pnpm sync`, which also checks whether each quote is still live.
- `src/benches/` holds the runnable code. `web.ts` is plain JavaScript; `postgres.ts` is SQL.
- `src/render.ts` builds the whole page at build time, so it reads without JavaScript.
- Postgres is [PGlite](https://pglite.dev), Postgres compiled to WebAssembly. It loads only when you press a button that
  needs it.

## What is real and what is a model

| Bench | Runs |
|---|---|
| Lost receipt, outbox order, grace window, partition check | SQL on real Postgres. Crashes, broker timeouts and the clock are simulated |
| Rate limit, weak ETag | The article's logic on real `Headers`, `Request` and `Response` objects |
| Error tracker, route focus | Small models of Next.js and React behaviour |
| Hook without jq | A model on the page. The tests run both scripts from `hooks/` in bash |

The page says the same next to each button.

## Tests

Each bench must fail as published and hold when corrected. The tests also cover the cases a first fix gets wrong:
an early retry must not be acknowledged while the receipt is unsent, and a thief who refreshes before the user must
still be locked out.

## Credit

The corrections are by [@101beardo](https://dev.to/101beardo), [@phongdesigns](https://dev.to/phongdesigns),
[@amorizz](https://dev.to/amorizz), [@roseparley](https://dev.to/roseparley), [@sudokat_](https://dev.to/sudokat_),
[@sunnatulla_dev](https://dev.to/sunnatulla_dev) and [@emily_carter100](https://dev.to/emily_carter100).
Their comments are paraphrased here and linked from the page.

Built with Claude Code. MIT licence.
