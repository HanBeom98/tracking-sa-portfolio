import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchRecord } from '../../src/domains/stats/sudden-attack/domain/match.js';
import { RecentStats } from '../../src/domains/stats/sudden-attack/domain/stats.js';
import { planCrewSettlement } from '../../src/domains/stats/sudden-attack/domain/crew-settlement.js';
import { AdminManager } from '../../src/domains/stats/sudden-attack/ui/admin-manager.js';

const players = [
  { ouid: 'a', user_name: 'Alpha', team_id: 1, match_result: '1', kill: 4, death: 4 },
  { ouid: 'b', user_name: 'Bravo', team_id: 1, match_result: '1', kill: 4, death: 4 },
  { ouid: 'c', user_name: 'Charlie', team_id: 2, match_result: '2', kill: 4, death: 4 },
  { ouid: 'd', user_name: 'Guest', team_id: 2, match_result: '2', kill: 4, death: 4 },
];
const detail = { match_id: 'crew-three', date_match: '2026-11-23T12:00:00Z', match_detail: players };
const record = (crewData, nickname = 'Alpha', subject = null) => new MatchRecord(detail, '클랜전', nickname, crewData, subject);

test('crew classification counts both teams together with a three-member minimum', () => {
  for (const [names, expected] of [
    [[], false], [['Alpha'], false], [['Alpha', 'Charlie'], false],
    [['Alpha', 'Bravo', 'Charlie'], true], [['Alpha', 'Bravo', 'Charlie', 'Guest'], true],
  ]) {
    const match = record({ names, ouids: [] });
    assert.equal(match.isCustomMatch, expected, names.join(','));
    assert.deepEqual(match.crewParticipants, names);
  }
  const match = record({ names: [], ouids: ['a', 'b', 'c'] });
  assert.equal(match.isCustomMatch, true);
  assert.equal(new RecentStats({ user_name: 'Alpha' }, [match]).mapStats[0].total, 1);
});

test('three crew members on only one side never qualify', () => {
  for (const [team_id, match_result] of [[1, '1'], [2, '2']]) {
    const match = new MatchRecord({ ...detail, match_detail: players.map(p => ({ ...p, team_id, match_result })) },
      '클랜전', 'Alpha', { names: ['Alpha', 'Bravo', 'Charlie'], ouids: [] });
    assert.equal(match.isCustomMatch, false);
  }
});

test('both 2+1 and 1+2 qualify, including legacy details without team IDs', () => {
  for (const names of [['Alpha', 'Bravo', 'Charlie'], ['Alpha', 'Charlie', 'Guest']]) {
    for (const withTeamIds of [true, false]) {
      const match_detail = players.map(p => ({ ...p, team_id: withTeamIds ? p.team_id : undefined }));
      const match = new MatchRecord({ ...detail, match_detail }, '클랜전', 'Alpha', { names, ouids: [] });
      assert.equal(match.isCustomMatch, true);
      const oneSide = new MatchRecord({ ...detail, match_detail: match_detail.map(p => ({ ...p, team_id: withTeamIds ? 1 : undefined, match_result: '1' })) },
        '클랜전', 'Alpha', { names, ouids: [] });
      assert.equal(oneSide.isCustomMatch, false);
    }
  }
});

test('draws need verified teams to qualify as crew matches', () => {
  for (const withTeamIds of [true, false]) {
    const match_detail = players.map(p => ({ ...p, team_id: withTeamIds ? p.team_id : undefined, match_result: '3' }));
    const match = new MatchRecord({ ...detail, match_detail }, '클랜전', 'Alpha', { names: ['Alpha', 'Bravo', 'Charlie'], ouids: [] });
    assert.equal(match.isCustomMatch, withTeamIds);
  }
});

test('a searched guest does not count as a third crew member', () => {
  const match = record({ names: ['Alpha', 'Charlie'], ouids: [] }, 'Guest', { ouid: 'd' });
  assert.equal(match.allPlayerStats.find(p => p.isSubject).isCrew, false);
  assert.deepEqual(match.crewParticipants, ['Alpha', 'Charlie']);
  assert.equal(match.isCustomMatch, false);
});

test('disguised crew subjects still count by OUID or their registered current name', () => {
  const disguised = { ...detail, match_detail: players.map(p => p.ouid === 'a' ? { ...p, user_name: 'Disguise' } : p) };
  for (const crewData of [
    { names: ['Bravo', 'Charlie'], ouids: ['a'] },
    { names: ['Alpha', 'Bravo', 'Charlie'], ouids: [] },
  ]) {
    const match = new MatchRecord(disguised, '클랜전', 'Alpha', crewData, { ouid: 'a' });
    assert.equal(match.isCustomMatch, true);
    assert.deepEqual(match.crewParticipants, ['Disguise', 'Bravo', 'Charlie']);
  }
});

test('a three-member crew match settles both sides and excludes guests', () => {
  const match = record({ names: [], ouids: ['a', 'b', 'c'] });
  const plan = planCrewSettlement({
    matches: [match],
    members: players.slice(0, 3).map(p => ({ id: p.ouid, data: { characterName: p.user_name } })),
  });
  assert.equal(plan.historyWrites.length, 1);
  assert.equal(plan.historyWrites[0].data.crewCount, 3);
  assert.equal(plan.memberUpdates.length, 3);
  assert.equal(plan.memberUpdates.find(m => m.id === 'a').data.wins, 1);
  assert.equal(plan.memberUpdates.find(m => m.id === 'c').data.loses, 1);
});

test('admin settlement accepts three discovered members across teams and rejects two', async t => {
  const alerts = [];
  t.mock.method(globalThis, 'setTimeout', callback => { callback(); return 0; });
  const originalAlert = globalThis.alert;
  globalThis.alert = message => alerts.push(message);
  try {
    for (const [count, oneSide] of [[2, false], [3, false], [3, true]]) {
      const ids = count === 2 ? ['a', 'c'] : ['a', 'b', 'c'];
      let settled = [];
      const manager = Object.create(AdminManager.prototype);
      manager.currentRankings = players.filter(p => ids.includes(p.ouid)).map(p => ({ id: p.ouid, characterName: p.user_name }));
      manager.repository = { apiClient: { getOuid: async name => players.find(p => p.user_name === name).ouid } };
      manager.service = { getRecentMatches: async (ouid, name) => {
        const match = record({ names: [], ouids: ids }, name, { ouid });
        // Exercise the admin's cross-scan fallback independently of classification.
        match.isCustomMatch = false;
        if (oneSide) match.allPlayerStats.forEach(p => { p.teamId = '1'; p.result = 'WIN'; });
        return [match];
      } };
      manager.crewRepo = { migrateToOuid: async () => {}, settleMatches: async matches => { settled = matches; return []; } };
      const button = { disabled: false, textContent: '정산' };
      await manager.handleSettleMMR(button);
      assert.equal(settled.length, count === 3 && !oneSide ? 1 : 0, alerts.at(-1));
      if (settled.length) assert.deepEqual(settled[0].crewParticipants, ['Alpha', 'Bravo', 'Charlie']);
      assert.equal(button.disabled, false);
    }
  } finally {
    if (originalAlert === undefined) delete globalThis.alert;
    else globalThis.alert = originalAlert;
  }
});
