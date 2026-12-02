import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecentMatchTrend } from '../../src/domains/stats/sudden-attack/domain/recent-match-trend.js';
import { renderFormInsight } from '../../src/domains/stats/sudden-attack/ui/runtime/public-search-presenters.js';

const rows = (prefix, count, extra = {}) => Array.from({ length: count }, (_, index) => ({
  matchId: `${prefix}-${index}`, matchResult: index % 2 ? 'LOSE' : 'WIN', kill: 10, death: 5, ...extra
}));
test('forty records form eight chronological groups without mutating their windows', () => {
  const current = rows('current',20), previous = rows('previous',20);
  const before = JSON.stringify([current,previous]);
  const trend = buildRecentMatchTrend(current,previous);
  assert.equal(trend.total,40); assert.equal(trend.boundary,50);
  assert.deepEqual(trend.groups.map(group=>group.count),Array(8).fill(5));
  assert.equal(trend.groups[0].label,'최신순 36~40번째 경기');
  assert.equal(trend.groups.at(-1).label,'최근 5경기');
  assert.equal(trend.groups[0].win,40); assert.equal(trend.groups.at(-1).win,60);
  assert.equal(trend.groups[0].kd,50/75*100);
  assert.equal(JSON.stringify([current,previous]),before);
});
test('a partial previous window keeps its own group and proportional boundary', () => {
  const trend=buildRecentMatchTrend(rows('current',17),rows('previous',3));
  assert.equal(trend.boundary,15);
  assert.deepEqual(trend.groups.map(group=>[group.window,group.count]),[['previous',3],['current',5],['current',5],['current',5],['current',2]]);
  assert.equal(trend.groups.at(-1).label,'최근 2경기');
  assert.equal(trend.groups.reduce((sum,group)=>sum+group.width,0),100);
});
test('kill/death percentages use aggregated combat counts rather than averaging rates', () => {
  const trend=buildRecentMatchTrend([{matchId:'a',matchResult:'WIN',kill:90,death:10},{matchId:'b',matchResult:'DRAW',kill:0,death:1}]);
  assert.equal(trend.groups[0].kd,90/101*100);
  assert.equal(trend.groups[0].win,50);
});
test('missing combat, unknown outcomes and zero denominators remain unavailable', () => {
  for (const invalid of [null,undefined,'', ' ', -1, Infinity, true]) {
    assert.equal(buildRecentMatchTrend(rows('invalid',5,{kill:invalid})).groups[0].kd,null);
  }
  const zero=buildRecentMatchTrend(rows('zero',5,{kill:0,death:0,matchResult:'DRAW'}));
  assert.equal(zero.groups[0].kd,null); assert.equal(zero.groups[0].win,0);
  assert.equal(buildRecentMatchTrend(rows('unknown',5,{matchResult:'UNKNOWN'})).groups[0].win,null);
});
test('overlapping IDs and repeated rows count once and each window stops at twenty', () => {
  const current=rows('game',40), previous=rows('game',40).slice(20);
  const trend=buildRecentMatchTrend([...current.slice(0,2),current[0],...current.slice(2)],previous);
  assert.equal(trend.currentCount,20); assert.equal(trend.previousCount,20);
  assert.equal(buildRecentMatchTrend(current.slice(0,20),current.slice(15,25)).total,25);
  assert.equal(buildRecentMatchTrend([null,undefined, ...rows('no-id',3).map(({matchId,...row})=>row)]).total,3);
});
test('a current-only graph never invents an earlier rate or delta', () => {
  const html=renderFormInsight({seasonViews:{current:{matches:rows('recent',10),stats:{totalMatchesCount:10,winRate:50,kdPercent:67}}}});
  assert.match(html,/sa-form-trend/); assert.match(html,/구간 비교 표본 부족/);
  const chart=html.match(/<figure[\s\S]*?<\/figure>/)[0];
  assert.doesNotMatch(chart,/sa-trend-boundary|이전 0경기|0\.0%p|NaN|Infinity/);
  assert.equal((html.match(/data-trend-index=/g)||[]).length,2);
});
test('pending or tiny histories do not show a fabricated curve', () => {
  assert.doesNotMatch(renderFormInsight({comparisonPending:true}),/sa-form-trend/);
  assert.doesNotMatch(renderFormInsight({seasonViews:{current:{matches:rows('short',3),stats:{totalMatchesCount:3,winRate:100,kdPercent:67}}}}),/sa-form-trend/);
  assert.equal(buildRecentMatchTrend().total,0);
});

test('an overlapping cached previous window cannot manufacture an improving baseline', () => {
  const matches=rows('same',20);
  const html=renderFormInsight({seasonViews:{
    current:{matches,stats:{totalMatchesCount:20,winRate:90,kdPercent:80}},
    previous:{matches,stats:{totalMatchesCount:20,winRate:20,kdPercent:30}}
  }});
  assert.match(html,/구간 비교 표본 부족/);
  assert.doesNotMatch(html,/성적 상승|\+70\.0%p|sa-trend-boundary/);
});
