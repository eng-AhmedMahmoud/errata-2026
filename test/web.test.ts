import assert from 'node:assert/strict';
import { test } from 'node:test';
import { errorHook, hookFailsOpen, rateLimit, routeFocus, weakEtag } from '../src/benches/web.ts';

for (const bench of [rateLimit, errorHook, routeFocus, weakEtag, hookFailsOpen]) {
  test(`${bench.name}: fails as published, holds when corrected`, async () => {
    assert.equal((await bench('published')).holds, false);
    assert.equal((await bench('corrected')).holds, true);
  });
}

test('the published limiter lets every message through', async () => {
  assert.match((await rateLimit('published')).verdict, /let 20 messages/);
});

test('the corrected ETag flow still refuses a stale save', async () => {
  const { steps } = await weakEtag('corrected');
  assert.match(steps.at(-1)?.text ?? '', /stale, page: 412/);
});
