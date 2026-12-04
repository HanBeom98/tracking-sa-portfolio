import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReplaySpatial, getReplaySpatialFrame, getReplaySpatialEffects } from '../../src/domains/stats/sudden-attack/replay/domain/replay-spatial.js';

function fixture(points) {
  return { replay_info: { replayMatchSummaryInfo: { mapID: 217, mapName: 'map', fLeft: 0, fTop: 1000, fBottom: 0, fCLeft: 0, fCTop: 0 },
    replayCharacterSummaryInfo: [{ nexonSN: 1, nickName: 'player', teamNo: 0, no: 1 }],
    replayRoundInfo: [{ no: 1, replayCharacterInfo: [{ nexonSN: 1, replayCharacterStateInfo: points }] }] } };
}
const point = (timeStamp, posX, posY, state = 1) => ({ timeStamp, posX, posY, state });

test('map projection uses official calibration and decisecond timestamps on the same round clock', () => {
  const model = buildReplaySpatial(fixture([point(5, 100, 900), point(15, 300, 700)]));
  assert.deepEqual(getReplaySpatialFrame(model, 1, 400), []);
  const frame = getReplaySpatialFrame(model, 1, 1000)[0];
  assert.equal(frame.x, 200); assert.equal(frame.y, 200); assert.equal(frame.state, 1);
  assert.deepEqual(getReplaySpatialFrame(model, 2, 1000), []);
});

test('facing wraps through zero on the shortest arc and is hidden when unrecorded or dead', () => {
  const model = buildReplaySpatial(fixture([{...point(0,100,900),degree:-10},{...point(10,200,800),degree:10},{...point(20,200,800,2),degree:90}]));
  assert.equal(getReplaySpatialFrame(model,1,0)[0].degree,350);
  assert.equal(getReplaySpatialFrame(model,1,500)[0].degree,0);
  assert.equal(getReplaySpatialFrame(model,1,2000)[0].degree,null);
  assert.equal(getReplaySpatialFrame(buildReplaySpatial(fixture([point(0,100,900)])),1,0)[0].degree,null);
});

test('throw visualization uses only recorded endpoints and a labeled two-second window before arrival', () => {
  const data=fixture([point(0,100,900)]), round=data.replay_info.replayRoundInfo[0];
  round.replayThrowWeaponEventInfo=[{timeStamp:50,nexonSN:1,itemName:'grenade',bExplode:1,firePosX:100,firePosY:900,posX:300,posY:700},
    {timeStamp:60,nexonSN:1,firePosX:100,firePosY:900}];
  const model=buildReplaySpatial(data);
  assert.equal(getReplaySpatialEffects(model,1,2999).throws.length,0);
  const flight=getReplaySpatialEffects(model,1,4000).throws[0];
  assert.equal(flight.phase,'flight');assert.equal(flight.x,200);assert.equal(flight.y,200);assert.equal(flight.team,0);
  assert.equal(getReplaySpatialEffects(model,1,5000).throws[0].phase,'explosion');
  assert.equal(getReplaySpatialEffects(model,1,7001).throws.length,0);
  assert.equal(getReplaySpatialEffects(model,2,5000).throws.length,0);
});

test('C4 follows recorded drop, plant, defuse and explosion times, and reverse seeking clears later state', () => {
  const data=fixture([point(0,100,900)]), round=data.replay_info.replayRoundInfo[0];
  round.replayBombInfo=[{timeStamp:10,bombEventType:3,posX:100,posY:900},{timeStamp:30,bombEventType:0,posX:300,posY:700},{timeStamp:60,bombEventType:2}];
  const model=buildReplaySpatial(data);
  assert.equal(getReplaySpatialEffects(model,1,1000).bomb.state,'dropped');
  assert.deepEqual(getReplaySpatialEffects(model,1,3000).bomb,{state:'planted',position:{x:300,y:300}});
  assert.deepEqual(getReplaySpatialEffects(model,1,6000).bomb,{state:'defused',position:{x:300,y:300}});
  assert.deepEqual(getReplaySpatialEffects(model,1,0).bomb,{state:'none',position:null});
  assert.deepEqual(getReplaySpatialEffects(model,2,6000).bomb,{state:'none',position:null});
  round.replayBombInfo[2].bombEventType=1;
  assert.equal(getReplaySpatialEffects(buildReplaySpatial(data),1,6000).bomb.state,'exploded');
  round.replayBombInfo.push({timeStamp:60,bombEventType:2});
  assert.deepEqual(getReplaySpatialEffects(buildReplaySpatial(data),1,6000).bomb,{state:'unknown',position:null});
});

test('map never interpolates through death or long gaps, and departures stay off-map until the next round', () => {
  const model = buildReplaySpatial(fixture([point(0, 100, 900), point(10, 300, 700, 2), point(15, 300, 700, 3), point(20, 700, 300), point(60, 900, 100)]));
  assert.equal(getReplaySpatialFrame(model, 1, 500)[0].x, 100);
  assert.equal(getReplaySpatialFrame(model, 1, 1000)[0].state, 2);
  assert.deepEqual(getReplaySpatialFrame(model, 1, 1600), []);
  assert.deepEqual(getReplaySpatialFrame(model, 1, 2000), []);
  assert.deepEqual(getReplaySpatialFrame(model, 1, 5000), []);
  assert.deepEqual(getReplaySpatialFrame(model, 1, 1000).map(p=>p.state), [2]);
  const next = fixture([point(0, 700, 300)]).replay_info.replayRoundInfo[0]; next.no = 2;
  const data = fixture([point(0,100,900),point(10,100,900,3),point(20,700,300)]);
  data.replay_info.replayRoundInfo.push(next);
  const rounds = buildReplaySpatial(data);
  assert.deepEqual(getReplaySpatialFrame(rounds,1,2000),[]);
  assert.equal(getReplaySpatialFrame(rounds,2,0)[0].state,1);
  const gap = buildReplaySpatial(fixture([point(0,100,900),point(40,700,300)]));
  assert.deepEqual(getReplaySpatialFrame(gap,1,3000),[]);
});

test('invalid calibration, conflicting timestamps and off-map points do not manufacture positions or URLs', () => {
  const data = fixture([point(0, 100, 900)]);
  data.replay_info.replayMatchSummaryInfo.mapID = 'https://example.com';
  assert.equal(buildReplaySpatial(data), null);
  assert.equal(buildReplaySpatial(fixture([point(0, 100, 900), point(0, 200, 900)])), null);
  assert.deepEqual(getReplaySpatialFrame(buildReplaySpatial(fixture([point(0, -100, 900)])), 1, 0), []);
});

test('a recorded departure stays inactive even when its coordinates are missing or its tick contains an alive sample', () => {
  for (const exit of [[{timeStamp:10,state:3}], [point(10,200,800),point(10,200,800,3)]]) {
    const model=buildReplaySpatial(fixture([point(0,100,900),...exit,point(20,700,300)]));
    assert.equal(getReplaySpatialFrame(model,1,999)[0].state,1);
    assert.equal(getReplaySpatialFrame(model,1,999)[0].x,100);
    assert.deepEqual(getReplaySpatialFrame(model,1,1000),[]);
    assert.deepEqual(getReplaySpatialFrame(model,1,2000),[]);
  }
});

test('conflicting samples suppress only that interval while a matching death event confirms its dead sample', () => {
  const conflict = buildReplaySpatial(fixture([point(0, 100, 900), point(10, 200, 800), point(10, 300, 700), point(20, 400, 600)]));
  assert.equal(getReplaySpatialFrame(conflict, 1, 0)[0].x, 100);
  assert.deepEqual(getReplaySpatialFrame(conflict, 1, 1000), []);
  assert.equal(getReplaySpatialFrame(conflict, 1, 2000)[0].x, 400);
  for (const samples of [[point(10, 200, 800), point(10, 300, 700, 2)], [point(10, 300, 700, 2), point(10, 200, 800)]]) {
    const data = fixture([point(0, 100, 900), ...samples]);
    data.replay_info.replayRoundInfo[0].replayAttackInfo = [{ eventType: 0, victimNexonSN: 1, timeStamp: 10 }];
    const frame = getReplaySpatialFrame(buildReplaySpatial(data), 1, 1000)[0];
    assert.equal(frame.state, 2); assert.equal(frame.x, 300);
  }
});

test('a recorded kill closes the sampling delay at the event position, including reverse seeks', () => {
  const data = fixture([point(704, 100, 900), point(709, 300, 700, 2)]);
  const round = data.replay_info.replayRoundInfo[0];
  round.playTime = 72;
  round.replayAttackInfo = [{ eventType: 0, victimNexonSN: 1, timeStamp: 708, victimPosX: 290, victimPosY: 710 }];
  const model = buildReplaySpatial(data);
  for (const time of [70800, 70850, 70900, 70400, 70800]) {
    const frame = getReplaySpatialFrame(model, 1, time)[0];
    assert.equal(frame.state, time < 70800 ? 1 : 2);
    assert.equal(frame.x, time < 70800 ? 100 : time < 70900 ? 290 : 300);
    if (time >= 70800) assert.equal(frame.degree, null);
  }
});

test('a kill without usable coordinates hides the stale alive marker until a dead sample arrives', () => {
  for (const coordinates of [{}, { victimPosX: -10, victimPosY: 900 }]) {
    const data = fixture([point(0, 100, 900), point(11, 300, 700, 2)]);
    data.replay_info.replayRoundInfo[0].replayAttackInfo = [{ eventType: 0, victimNexonSN: 1, timeStamp: 10, ...coordinates }];
    const model = buildReplaySpatial(data);
    assert.deepEqual(getReplaySpatialFrame(model, 1, 1000), []);
    assert.equal(getReplaySpatialFrame(model, 1, 1100)[0].state, 2);
  }
});

test('decimal round endpoints retain terminal records while out-of-round samples and kills are ignored', () => {
  const data = fixture([point(649, 100, 900), point(651, 300, 700, 2), point(652, 900, 100)]);
  const round = data.replay_info.replayRoundInfo[0];
  round.playTime = 65.1; // Multiplication without rounding produces 65099.99999999999.
  round.replayAttackInfo = [{ eventType: 0, victimNexonSN: 1, timeStamp: 652, victimPosX: 900, victimPosY: 100 }];
  round.replayBombInfo = [{ timeStamp: 651, bombEventType: 1, posX: 300, posY: 700 }];
  const model = buildReplaySpatial(data);
  assert.equal(getReplaySpatialFrame(model, 1, 65100)[0].state, 2);
  assert.equal(getReplaySpatialFrame(model, 1, 65200)[0].x, 300);
  assert.equal(getReplaySpatialEffects(model, 1, 65100).bomb.state, 'exploded');
});
