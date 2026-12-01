import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlayerProfileContext } from '../../src/domains/stats/sudden-attack/application/player-profile-loader.js';

test('loadPlayerProfileContext reads only crew membership for public searches', async () => {
  let active = 0;
  let maxActive = 0;
  const delayed = async (value) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setImmediate(resolve));
    active -= 1;
    return value;
  };
  const player = { ouid: 'ouid-1', nickname: 'Tracking' };
  let matchRequest = null;
  const repository = {
    getPlayer: async () => player,
    getRecentMatches: async (_ouid, limit, _nickname, options) => {
      matchRequest = { limit, options };
      return delayed([]);
    },
    apiClient: { getRecentInfo: async () => delayed({ recent_win_rate: 50 }) }
  };
  let memberReads = 0;
  const crewRepository = {
    findMemberByOuid: async () => {
      memberReads += 1;
      return delayed({ id: 'ouid-1', characterName: 'Tracking', mmr: 1600 });
    },
    getLatestSeasonArchiveHistory: async () => assert.fail('public search must not read season archives'),
    getSeasonStartDate: async () => assert.fail('public search must not read season metadata'),
    getHistory: async () => assert.fail('public search must not read crew history'),
    buildMemberAbandonSummary: () => assert.fail('public search must not build crew abandon stats')
  };

  const context = await loadPlayerProfileContext({
    repository,
    crewRepository,
    characterName: 'Tracking',
    scope: 'public'
  });

  assert.ok(maxActive >= 2);
  assert.equal(context.player, player);
  assert.equal(context.player.isCrew, true);
  assert.equal(memberReads, 1);
  assert.deepEqual(context.mergedMatches, []);
  assert.deepEqual(context.rawStats, { recent_win_rate: 50 });
  assert.equal(context.memberData, null);
  assert.deepEqual(context.archivedPreviousTrend, []);
  assert.deepEqual(context.abandonSummary, { current: 0, previous: 0 });
  assert.equal(matchRequest.limit, 40);
  assert.equal((await matchRequest.options.publicMemberPromise).id, 'ouid-1');
  assert.deepEqual(matchRequest.options.matchTypes, [
    '랭크전 솔로',
    '랭크전 파티',
    '퀵매치 클랜전',
    '클랜전',
    '토너먼트'
  ]);
});

test('a partial ranking snapshot does not replace the repository score history lookup', async () => {
  let matchOptions;
  const repository = {
    getPlayer: async () => ({ ouid: 'ranked', nickname: 'Ranked' }),
    getRecentMatches: async (_id, _limit, _name, options) => { matchOptions = options; return []; },
    apiClient: { getRecentInfo: async () => ({}) },
  };
  const context = await loadPlayerProfileContext({ repository, scope: 'public', currentRankings: [{ id: 'ranked', mmr: 1600 }] });
  assert.equal(context.player.isCrew, true);
  assert.equal(matchOptions.publicMemberPromise, undefined);
});

test('public identity preview does not wait for matches and cannot fail or change the full query', async () => {
  let releaseMatches;
  const player = { ouid: 'fixture', nickname: 'Fixture' };
  const repository = {
    getPlayer: async () => player,
    getRecentMatches: () => new Promise(resolve => { releaseMatches = resolve; }),
    apiClient: { getRecentInfo: async () => ({}) },
  };
  const previews = [];
  const pending = loadPlayerProfileContext({ repository, scope: 'public', onPlayerReady: value => {
    previews.push(value);
    throw new Error('preview adapter failed');
  } });
  await new Promise(setImmediate);
  assert.deepEqual(previews, [player]);
  releaseMatches([]);
  const result = await pending;
  assert.equal(result.player, player);
  assert.deepEqual(result.mergedMatches, []);
  let leaguePreviews = 0;
  const league = loadPlayerProfileContext({ repository, scope: 'league', onPlayerReady: () => { leaguePreviews++; } });
  await new Promise(setImmediate);
  releaseMatches([]);
  await league;
  assert.equal(leaguePreviews, 0);
});
