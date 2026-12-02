import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SaRepository } from '../../src/domains/stats/sudden-attack/infra/sa-repository.js';
import { SaService } from '../../src/domains/stats/sudden-attack/application/sa-service.js';
import { createDrawDetail } from '../fixtures/sa-draw-match.js';
import { renderFormInsight, renderSeasonToggle } from '../../src/domains/stats/sudden-attack/ui/runtime/public-search-presenters.js';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function fixture({ count = 40, holdFirst = false } = {}) {
  const older = deferred(), first = deferred();
  const calls = { details: [], lists: 0, active: 0, maxActive: 0, recentInfo: 0 };
  const rows = Array.from({ length: count }, (_, index) => ({
    match_id: `local-${index}`, date_match: new Date(Date.UTC(2026, 10, 24, 0, 0, 40 - index)).toISOString(),
    match_type: '랭크전 솔로', match_result: '3', kill: 16, death: 13, assist: 6
  }));
  const api = {
    getOuid: async () => 'local-subject',
    getPlayerBasic: async () => ({ character_name: 'Subject' }),
    getPlayerRank: async () => ({}), getPlayerTier: async () => ({}),
    getRecentInfo: async () => { calls.recentInfo++; return { recent_win_rate: 50 }; },
    getMatchList: async (_id, type) => { calls.lists++; return { match: type === '랭크전 솔로' ? rows : [] }; },
    getMatchDetail: async id => {
      const index = Number(id.split('-')[1]);
      calls.details.push(index); calls.active++; calls.maxActive = Math.max(calls.maxActive, calls.active);
      if (index >= 20) await older.promise;
      if (index === 0 && holdFirst) await first.promise;
      calls.active--;
      return { ...createDrawDetail(), ...rows[index] };
    }
  };
  return { service: new SaService(new SaRepository(api)), older, first, calls };
}

test('recent 20 complete before older details without extra requests, higher concurrency or changing the final profile', async () => {
  const f = fixture(), ready = deferred();
  let finished = false;
  const full = f.service.fetchFreshData('Subject', [], { scope: 'public', onRecentProfileReady: ready.resolve }).then(profile => { finished = true; return profile; });
  const early = await ready.promise;
  assert.equal(finished, false);
  assert.equal(early.comparisonPending, true);
  assert.equal(early.matches.length, 20);
  assert.equal(early.stats.totalMatchesCount, 20);
  assert.equal(early.seasonViews.previous, undefined);
  assert.deepEqual(early.matches.map(match => match.matchId), Array.from({ length: 20 }, (_, index) => `local-${index}`));
  const earlySnapshot = JSON.stringify(early);
  f.older.resolve();
  const completed = await full;
  assert.equal(completed.comparisonPending, undefined);
  assert.equal(completed.seasonViews.previous.matches.length, 20);
  assert.equal(f.calls.details.length, 40);
  assert.equal(new Set(f.calls.details).size, 40);
  assert.equal(f.calls.maxActive, 6);
  assert.equal(f.calls.lists, 5);
  assert.equal(f.calls.recentInfo, 1);
  assert.equal(JSON.stringify(early), earlySnapshot);
  const baseline = fixture(); baseline.older.resolve();
  assert.deepEqual(completed, await baseline.service.fetchFreshData('Subject', [], { scope: 'public' }));
});

test('all of the newest 20, including a slow newest match, must be ready before publishing', async () => {
  const f = fixture({ holdFirst: true }), ready = deferred();
  let publications = 0;
  const full = f.service.fetchFreshData('Subject', [], { scope: 'public', onRecentProfileReady: profile => { publications++; ready.resolve(profile); } });
  await new Promise(setImmediate);
  assert.equal(publications, 0);
  assert.ok(f.calls.details.includes(20));
  f.first.resolve();
  await ready.promise;
  assert.equal(publications, 1);
  f.older.resolve(); await full;
});

test('short public histories and league queries publish only a completed profile', async () => {
  for (const [scope, count] of [['public', 0], ['public', 20], ['league', 40]]) {
    const f = fixture({ count }); f.older.resolve();
    let publications = 0;
    await f.service.fetchFreshData('Subject', [], { scope, onRecentProfileReady() { publications++; } });
    assert.equal(publications, 0);
  }
});

test('an optional recent-profile observer failure cannot fail or alter the completed query', async () => {
  for (const observer of [() => { throw new Error('observer'); }, () => Promise.reject(new Error('observer')), () => new Promise(() => {})]) {
    const f = fixture(); f.older.resolve();
    const profile = await f.service.fetchFreshData('Subject', [], { scope: 'public', onRecentProfileReady: observer });
    assert.equal(profile.matches.length, 20);
    assert.equal(profile.seasonViews.previous.matches.length, 20);
  }
});

test('pending comparison shows loading instead of an empty baseline, zero change or a selectable previous window', () => {
  const profile = { comparisonPending: true, viewContext: 'public', matches: [], stats: { totalMatchesCount: 20 } };
  const form = renderFormInsight(profile), toggle = renderSeasonToggle(profile, 'current');
  assert.match(form, /data-comparison-pending/);
  assert.match(form, /불러오는 중/);
  assert.doesNotMatch(form, /비교 표본 부족|0%|성적 상승|성적 하락|sa-form-chart/);
  assert.match(toggle, /data-mode="previous"[^>]*disabled/);
  assert.doesNotMatch(renderSeasonToggle({ ...profile, comparisonPending: false }, 'current'), /disabled/);
});
