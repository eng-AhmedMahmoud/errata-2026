import { errata } from './data/errata.ts';
import { articleOf, at, checkedOn, daysStood, isStanding, longDate, months, posts, totals } from './facts.ts';
import type { Erratum } from './types.ts';

export const REPO = 'https://github.com/eng-AhmedMahmoud/errata-2026';
const PROFILE = 'https://dev.to/ahmed_mahmoud360';

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const inWords = (n: number) => NUMBERS[n] ?? String(n);

const days = (n: number) => (n === 0 ? 'the same day' : n === 1 ? 'after 1 day' : `after ${n} days`);

/** Escapes the quote, strikes the wrong part and turns backticks into code. */
export function markQuote(quote: string, wrong: string, isCode: boolean): string {
  const start = quote.indexOf(wrong);
  if (start < 0) throw new Error(`"${wrong}" is not in the quote`);
  const inline = (text: string) =>
    isCode ? escapeHtml(text) : escapeHtml(text).replace(/`([^`]+)`/g, '<code>$1</code>');
  return `${inline(quote.slice(0, start))}<del>${inline(wrong)}</del>${inline(quote.slice(start + wrong.length))}`.trim();
}

const strip = () => `
<figure class="strip">
  <figcaption>Each tick is an article. Each red bar runs from the day I published a mistake to the day a reader caught it.</figcaption>
  <div class="plot">
    <div class="months" aria-hidden="true">${months.map((m) => `<span style="left:${at(m.date)}%">${m.name}</span>`).join('')}</div>
    <div class="ticks" aria-hidden="true">${posts.map((p) => `<i style="left:${at(p.publishedOn)}%"></i>`).join('')}</div>
    <ol class="bars">${errata
      .map((e) => {
        const from = at(articleOf(e).publishedOn);
        const width = Math.max(at(e.caughtOn) - from, 0);
        return `<li><a href="#${e.slug}" style="--from:${from}%;--width:${width}%"><span>${escapeHtml(e.title)}<small>, caught ${days(daysStood(e))}</small></span></a></li>`;
      })
      .join('')}</ol>
  </div>
</figure>`;

const entry = (e: Erratum) => {
  const article = articleOf(e);
  const quote = markQuote(e.quote, e.wrong, e.isCode);
  return `
<article id="${e.slug}" class="erratum" data-bench="${e.slug}" data-runs="${e.runs}">
  <h3>${escapeHtml(e.title)}</h3>
  <div class="published">
    <blockquote cite="${escapeHtml(article.url)}">${e.isCode ? `<pre tabindex="0"><code>${quote}</code></pre>` : `<p>${quote}</p>`}</blockquote>
    <p class="source">Published ${longDate(article.publishedOn)} in <a href="${escapeHtml(article.url)}">${escapeHtml(article.title)}</a></p>
  </div>
  <div class="margin">
    <p class="who"><a href="https://dev.to/${e.reader}/comment/${e.commentId}">@${escapeHtml(e.reader)}</a> caught it ${days(daysStood(e))}</p>
    <p>${escapeHtml(e.correction)}</p>
    <p><strong>Fix:</strong> ${escapeHtml(e.fix)}</p>
  </div>
  <div class="bench">
    <div class="controls">
      <button type="button" data-version="published">Run as published</button>
      <button type="button" data-version="corrected">Run corrected</button>
    </div>
    <div class="output" role="status"></div>
    <p class="note">${escapeHtml(e.runsNote)}</p>
  </div>
  <p class="standing">${
    isStanding(e)
      ? `The live article still says this, as of ${longDate(checkedOn)}.`
      : 'The live article has been changed since.'
  }</p>
</article>`;
};

export const renderPage = () => `
<header>
  <h1>${totals.articles} articles.<br><em>${inWords(totals.errors)} mistakes I published.</em></h1>
  <p class="lede">This is my 2026, filed by what I got wrong. ${inWords(totals.readers)} readers on DEV found these errors. One of them ran my SQL to prove it. You can run it too, as I published it and as it should have been.</p>
</header>
<main>
  ${strip()}
  <section class="pattern">
    <h2>${inWords(totals.silent)} of the ${inWords(totals.errors).toLowerCase()} fail without a sound</h2>
    <p>A limiter that lets everyone through looks healthy, and so does a CI check that skips the one table that matters. None of the eight raises an error at the moment it goes wrong. Each one needed a test in which the guard itself is broken.</p>
  </section>
  <section aria-labelledby="errata">
    <h2 id="errata">The errata</h2>
    ${errata.map(entry).join('')}
  </section>
</main>
<footer>
  <p>An AI-assisted routine drafts and publishes my DEV articles, and I built this archive with Claude Code. The mistakes went out under my name, so the corrections do too.</p>
  <p>A tenth correction needs no bench: <a href="https://dev.to/emily_carter100/comment/3kc2f">@emily_carter100</a> pointed out that Next.js 16 deprecates the <code>priority</code> prop that <a href="https://dev.to/ahmed_mahmoud360/nextimage-in-nextjs-16-field-notes-on-lcp-the-sizes-prop-that-doubles-bandwidth-and-what-3oh5">my image article</a> recommends. Use <code>preload</code>.</p>
  <p><a href="${PROFILE}">Ahmed Mahmoud on DEV</a> <a href="${REPO}">Source code</a></p>
</footer>`;
