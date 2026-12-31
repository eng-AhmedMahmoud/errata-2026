# Plan

**Goal:** a valid, strong entry to *Build Your 2026 Archive* before 18 Jan 2027 09:59 Cairo.

**Idea:** *Errata 2026*, an archive of a year of technical writing, organised by what readers proved wrong. Every
correction can be run, as published and as corrected.

| Idea | Creativity | Technical | Writing | Verdict |
|---|---|---|---|---|
| **Errata 2026** | High: a recap built from mistakes | High: runs the published SQL on real Postgres in the browser | High: nine concrete stories | **Chosen** |
| GitHub + DEV "wrapped" dashboard | Low: the obvious entry | Medium | Low | No |
| Commit-hours heatmap | Medium | Medium | Medium | Mostly private work, hard to show |
| Sealed time capsule | Medium: suggested in the prompt | Medium | Medium | No |
| Ask-my-year chatbot (Google AI) | Low | Medium | Medium | Needs an API key and a hosted backend |

## Rules for the content
- Only public DEV data. No client names, private code or contact details.
- Quotes from the articles are exact; `pnpm sync` checks them against the live article.
- Readers are paraphrased, credited and linked.
- Models are labelled as models. Only benches that run Postgres say Postgres.

## Checklist
- [x] Read the rules, record them
- [x] Choose the idea, verify each claim against the published text
- [x] Write benches, page, tests
- [x] Install, lint, type check, test, build (after the release window)
- [x] Check in a browser: desktop, phone width, keyboard, console
- [x] Screenshots
- [x] Post draft (Markdown; DEV draft waits for sign-in)
- [x] Owner approval: public repo, demo, publish
- [x] Demo live on Cloudflare Pages and checked
- [ ] Publish, confirm tags and entry
