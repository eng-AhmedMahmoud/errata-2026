import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { graceWindow, insertThenAct, outboxOrder, partitionCheck } from '../src/benches/postgres.ts';

let db: PGlite;
before(async () => {
  db = await PGlite.create();
});
after(() => db.close());

const text = (run: { steps: { text: string }[] }) => run.steps.map((s) => s.text).join('\n');

test('insertThenAct: the published version loses the receipt', async () => {
  const published = await insertThenAct('published', db);
  assert.equal(published.holds, false);
  assert.match(text(published), /Receipts sent: 0/);
  const corrected = await insertThenAct('corrected', db);
  assert.equal(corrected.holds, true);
  assert.match(text(corrected), /Delivery 3: skipped/);
});

test('outboxOrder: created arrives last as published, first when corrected', async () => {
  const published = await outboxOrder('published', db);
  assert.equal(published.holds, false);
  assert.match(text(published), /paid, shipped, created/);
  assert.match(text(await outboxOrder('corrected', db)), /created, paid, shipped/);
});

test('outboxOrder: the fix does not hold up another order', async () => {
  const lines = text(await outboxOrder('corrected', db)).split('\n');
  const other = lines.findIndex((l) => l.includes('order-2 order.created, delivered'));
  const blocked = lines.findIndex((l) => l.includes('order-1 order.created, delivered'));
  assert.ok(other >= 0 && other < blocked);
});

test('graceWindow: both stay signed in as published, one when corrected', async () => {
  const published = await graceWindow('published', db);
  assert.equal(published.holds, false);
  assert.match(text(published), /User: 5 refreshes. Thief: 5./);
  assert.match(text(published), /Tokens revoked: 0/);
  assert.match((await graceWindow('corrected', db)).verdict, /Only the user/);
});

test('graceWindow: if the thief refreshes first, the user is signed out, as the page says', async () => {
  assert.match((await graceWindow('corrected', db, 'thief')).verdict, /Only the thief/);
});

test('partitionCheck: green check and a leak as published, caught when corrected', async () => {
  const published = await partitionCheck('published', db);
  assert.equal(published.holds, false);
  assert.match(text(published), /passes[\s\S]*1 row of tenant B/);
  const corrected = await partitionCheck('corrected', db);
  assert.equal(corrected.holds, true);
  assert.match(text(corrected), /names invoices\b/);
});

test('benches leave no state behind, in any order', async () => {
  for (const bench of [partitionCheck, outboxOrder, partitionCheck, insertThenAct]) {
    assert.equal((await bench('published', db)).holds, false);
    assert.equal((await bench('corrected', db)).holds, true);
  }
});
