import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NexonApiClient } from '../../src/domains/stats/sudden-attack/infra/nexon-api-client.js';
import { SaRepository } from '../../src/domains/stats/sudden-attack/infra/sa-repository.js';
import { SaPageUseCases } from '../../src/domains/stats/sudden-attack/application/sa-page-use-cases.js';

const detail = (id, member = 'Subject') => ({ match_id: id, match_detail: [{ user_name: member, kill: 5, death: 2 }] });

test('detail requests coalesce by match ID and each caller receives independent nested data', async () => {
  const client = new NexonApiClient();
  let calls = 0, release;
  client.fetch = async () => { calls++; return new Promise(resolve => { release = resolve; }); };
  const first = client.getMatchDetail('one'), second = client.getMatchDetail('one');
  release(detail('one'));
  const [a, b] = await Promise.all([first, second]);
  a.match_detail[0].kill = 999;
  assert.equal(b.match_detail[0].kill, 5);
  assert.deepEqual(await client.getMatchDetail('one'), detail('one'));
  assert.equal(calls, 1);
});

test('detail TTL starts at completion, does not extend on use and accepts the member response shape', async () => {
  let now = 0, calls = 0;
  const client = new NexonApiClient('', { now: () => now });
  client.fetch = async (_path, { match_id }) => {
    calls++; now += 50;
    return { match_id, match_member: [{ ouid: 'local', character_name: 'Subject' }] };
  };
  await client.getMatchDetail('one');
  now = 300049; await client.getMatchDetail('one'); assert.equal(calls, 1);
  now = 300050; await client.getMatchDetail('one'); assert.equal(calls, 2);
  await client.getMatchDetail('two'); assert.equal(calls, 3);
});

test('failed detail requests release pending callers and allow a successful retry', async () => {
  const client = new NexonApiClient();
  let calls = 0;
  client.fetch = async () => { if (++calls === 1) throw new Error('RATE_LIMITED'); return detail('one'); };
  const requests = await Promise.allSettled([client.getMatchDetail('one'), client.getMatchDetail('one')]);
  assert.ok(requests.every(result => result.status === 'rejected'));
  assert.deepEqual(await client.getMatchDetail('one'), detail('one'));
  await client.getMatchDetail('one'); assert.equal(calls, 2);
});

test('empty, malformed and mismatched successful detail responses are returned but never cached', async () => {
  for (const response of [null, {}, { match_id: 'one', match_detail: [] }, { match_id: 'one', match_member: {} },
    { match_id: 'one', match_detail: [null] }, { match_id: 'one', match_detail: [1] },
    { match_id: 'one', match_detail: [[]] }, detail('other')]) {
    const client = new NexonApiClient();
    let calls = 0;
    client.fetch = async () => { calls++; return response; };
    assert.deepEqual(await client.getMatchDetail('one'), response);
    await client.getMatchDetail('one'); assert.equal(calls, 2);
  }
});

test('detail cache is bounded to 200 recently used match IDs and invalidation can target one match', async () => {
  const client = new NexonApiClient('', { now: () => 0 });
  let calls = 0;
  client.fetch = async (_path, { match_id }) => { calls++; return detail(match_id); };
  for (let index = 0; index < 200; index++) await client.getMatchDetail(String(index));
  await client.getMatchDetail('0');
  await client.getMatchDetail('200');
  await client.getMatchDetail('0'); assert.equal(calls, 201);
  await client.getMatchDetail('1'); assert.equal(calls, 202);
  client.invalidateMatchDetails('0');
  await client.getMatchDetail('1'); assert.equal(calls, 202);
  await client.getMatchDetail('0'); assert.equal(calls, 203);
  client.invalidateMatchDetails();
  await client.getMatchDetail('0'); assert.equal(calls, 204);
});

test('invalidated detail requests cannot repopulate the cache or detach their replacement', async () => {
  for (const targeted of [true, false]) {
    const client = new NexonApiClient();
    const releases = [];
    client.fetch = () => new Promise(resolve => releases.push(resolve));
    const old = client.getMatchDetail('one');
    client.invalidateMatchDetails(...(targeted ? ['one'] : []));
    const fresh = client.getMatchDetail('one');
    releases[0](detail('one', 'Old')); await old;
    const joined = client.getMatchDetail('one'); assert.equal(releases.length, 2);
    releases[1](detail('one', 'Fresh'));
    await Promise.all([fresh, joined]);
    assert.equal((await client.getMatchDetail('one')).match_detail[0].user_name, 'Fresh');
  }
});

test('explicit profile refresh clears detail and list caches before querying the profile', async () => {
  const events = [];
  const repository = new SaRepository({
    invalidateMatchLists() { events.push('lists'); },
    invalidateMatchDetails() { events.push('details'); }
  });
  const useCases = new SaPageUseCases({ repository, profileQueryService: { getFullPlayerProfile() { events.push('profile'); } } });
  await useCases.loadPlayerProfile('Subject', [], null, { forceRefresh: true, scope: 'public' });
  assert.deepEqual(events, ['lists', 'details', 'profile']);
  events.length = 0;
  await useCases.loadPlayerProfile('Subject', [], null, { scope: 'public' });
  assert.deepEqual(events, ['profile']);
});
