import assert from 'node:assert/strict';
import { test } from 'node:test';
import { benches } from '../src/benches/index.ts';
import { errata } from '../src/data/errata.ts';
import status from '../src/data/status.json' with { type: 'json' };
import { articleOf, at, axisEnd, axisStart, daysBetween, daysStood, posts, totals } from '../src/facts.ts';
import { escapeHtml, markQuote, renderPage } from '../src/render.ts';

test('every erratum has an article, a bench, a status and sane dates', () => {
  assert.equal(new Set(errata.map((e) => e.slug)).size, errata.length);
  for (const erratum of errata) {
    assert.ok(benches[erratum.slug], erratum.slug);
    assert.ok(erratum.slug in status.standing, erratum.slug);
    assert.ok(articleOf(erratum).publishedOn <= erratum.caughtOn, erratum.slug);
    assert.ok(daysStood(erratum) >= 0);
  }
  assert.equal(Object.keys(benches).length, errata.length);
});

test('posts are all from 2026, unique and in order', () => {
  assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);
  assert.ok(posts.every((p) => p.publishedOn.startsWith('2026')));
  assert.deepEqual(posts.map((p) => p.publishedOn), posts.map((p) => p.publishedOn).toSorted());
});

test('the axis covers the strip and days cross a clock change', () => {
  assert.equal(at(axisStart), 0);
  assert.equal(at(axisEnd), 100);
  assert.equal(daysBetween('2026-10-01', '2026-11-01'), 31);
});

test('quotes are escaped, struck and coded', () => {
  assert.equal(markQuote('a `b<c` d', 'b<c', false).includes('<c'), false);
  assert.equal(markQuote('use `x` now', '`x`', false), 'use <del><code>x</code></del> now');
  assert.equal(markQuote('use `x` now', 'now', true), 'use `x` <del>now</del>');
  assert.throws(() => markQuote('abc', 'z', false));
  assert.equal(escapeHtml('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
});

test('the page carries every entry, and its counts come from the data', () => {
  const html = renderPage();
  for (const { slug, commentId, reader } of errata) {
    assert.equal(html.split(`id="${slug}"`).length, 2, slug);
    assert.ok(html.includes(`https://dev.to/${reader}/comment/${commentId}`));
  }
  assert.ok(html.includes(`${totals.articles} articles.`));
  assert.equal(html.split('<del>').length - 1, errata.length);
  assert.ok(!/undefined|NaN|\[object/.test(html));
});
