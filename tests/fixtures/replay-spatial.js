import { contextFixture } from './replay-context.js';

// Synthetic coordinates and events; no downloaded player data.
export function spatialFixture() {
  const data = contextFixture();
  Object.assign(data.replay_info.replayMatchSummaryInfo, { mapID:217, mapName:'Fixture map', fLeft:0, fTop:1000, fBottom:0, fCLeft:0, fCTop:0 });
  const round = data.replay_info.replayRoundInfo[0];
  round.replayCharacterInfo[0].replayCharacterStateInfo = [
    {timeStamp:0,state:1,posX:100,posY:900,degree:350},
    {timeStamp:20,state:1,posX:300,posY:700,degree:10},
    {timeStamp:45,state:2,posX:300,posY:700,degree:90},
  ];
  round.replayThrowWeaponEventInfo = [{timeStamp:20,nexonSN:'focus',bExplode:1,itemName:'test grenade',firePosX:100,firePosY:900,posX:300,posY:700}];
  round.replayBombInfo = [{timeStamp:30,bombEventType:0,teamNo:0,nexonSN:'focus',posX:300,posY:700}, {timeStamp:60,bombEventType:2,teamNo:1,nexonSN:'enemy2'}];
  return data;
}
