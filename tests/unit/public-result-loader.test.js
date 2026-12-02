import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicResultLoader } from '../../src/domains/stats/sudden-attack/ui/runtime/public-result-loader.js';

test('result components load on demand, share pending work and are reused after success', async () => {
  let count = 0, release;
  const loader = createPublicResultLoader(() => { count++; return new Promise(resolve => { release = resolve; }); });
  assert.equal(count, 0);
  const first = loader();
  assert.equal(loader(), first);
  await Promise.resolve();
  assert.equal(count, 1);
  release();
  await first;
  assert.equal(loader(), null);
  assert.equal(count, 1);
});

test('a rejected result import is shared and a later attempt can recover', async () => {
  let count = 0;
  const loader = createPublicResultLoader(() => ++count === 1 ? Promise.reject(new Error('offline')) : Promise.resolve());
  const first = loader();
  assert.equal(loader(), first);
  await assert.rejects(first, /offline/);
  await loader();
  assert.equal(loader(), null);
  assert.equal(count, 2);
});
