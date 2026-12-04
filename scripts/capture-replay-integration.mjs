import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { startLocalServer } from '../tests/e2e/local-server.mjs';
import { makeReplay, makeRound } from '../tests/fixtures/replay-context.js';
import { createDrawDetail } from '../tests/fixtures/sa-draw-match.js';
import { MatchRecord } from '../src/domains/stats/sudden-attack/domain/match.js';
import { SaProfileCache } from '../src/domains/stats/sudden-attack/application/sa-profile-cache.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const origin='http://127.0.0.1:4173', output='docs/images';
const matchId='261204120000120001', nickname='문서 샘플';
const teams={focus:0,mate:0,spare:0,extraA:0,extraB:0,enemy1:1,enemy2:1,enemy3:1,enemy4:1,enemy5:1};
const ids=Object.keys(teams), names=Object.fromEntries(ids.map((id,i)=>[id,i===0?nickname:`샘플 ${i+1}`]));
const position=(id,tick)=>{const i=ids.indexOf(id);return {posX:id==='focus'?250+Math.min(tick,80)*.625:150+(i%5)*140,posY:id==='focus'?700:200+Math.floor(i/5)*540,degree:teams[id]?220:40};};
const rounds=Array.from({length:3},(_,i)=>{
  const round=makeRound([[10,'enemy1','mate'],[40,'focus','enemy1'],[70,'enemy2','spare']],{no:i+1,teams});
  for(const person of round.replayRoundSummaryInfo)person.nickName=names[person.nexonSN];
  for(const character of round.replayCharacterInfo){
    const death=round.replayAttackInfo.find(event=>event.victimNexonSN===character.nexonSN)?.timeStamp;
    character.replayCharacterStateInfo=Array.from({length:21},(_,index)=>{
      const tick=index*10;return {timeStamp:tick,state:death!==undefined&&tick>=death?2:1,...position(character.nexonSN,Math.min(tick,death??tick))};
    });
  }
  for(const event of round.replayAttackInfo)Object.assign(event,{attackerNickName:names[event.attackerNexonSN],victimNickName:names[event.victimNexonSN],victimPosX:position(event.victimNexonSN,event.timeStamp).posX,victimPosY:position(event.victimNexonSN,event.timeStamp).posY,itemName:'샘플 무기'});
  round.replayBombInfo=[{timeStamp:80,bombEventType:0,teamNo:0,nexonSN:'focus',nickName:nickname,posX:300,posY:700},{timeStamp:150,bombEventType:2,teamNo:1,nexonSN:'enemy2',nickName:names.enemy2}];
  round.replayThrowWeaponEventInfo=[{timeStamp:20,nexonSN:'focus',bExplode:1,itemName:'샘플 투척물',firePosX:250,firePosY:700,posX:300,posY:700}];
  return round;
});
const replay=makeReplay(rounds,teams);
Object.assign(replay.replay_info.replayMatchSummaryInfo,{matchID:matchId,mapID:217,mapName:'문서용 가상 맵',matchDate:'2026-12-04 PM 12:00',matchType:'C',fLeft:0,fTop:1000,fBottom:0,fCLeft:0,fCTop:0});
for(const person of replay.replay_info.replayCharacterSummaryInfo)person.nickName=names[person.nexonSN];
const detail=createDrawDetail();
Object.assign(detail,{match_id:matchId,match_map:'문서용 가상 맵',date_match:'2026-12-04T03:00:00Z',match_detail:replay.replay_info.replayCharacterSummaryInfo.map(person=>({team_id:String(person.teamNo),match_result:person.teamNo===1?'1':'2',user_name:person.nickName,kill:person.kill,death:person.death,assist:0,damage:person.kill*180,headshot:0}))});
const match=new MatchRecord(detail,'퀵매치 클랜전',nickname,{names:[],ouids:[]},{ouid:'docs-player',kill:3,death:0,result:'2'});
const stats={totalMatchesCount:20,radar:{},totalKills:60,totalDeaths:40,winRate:60,kdPercent:60,avgK:3,avgD:2,avgA:0};
const matches=Array.from({length:20},(_,i)=>({...match,matchId:i===0?matchId:`docs-match-${i}`}));
const current={label:'전체 최근 20경기 · 1~20번째',stats,matches};
const data={player:{nickname,ouid:'docs-player'},viewContext:'public',stats,matches,seasonViews:{current,previous:{label:'전체 이전 20경기 · 21~40번째',stats,matches}}};
const key=new SaProfileCache(null).buildKey(nickname,'public');
const map=await readFile(new URL('./fixtures/replay-docs-map.svg',import.meta.url));
await mkdir(output,{recursive:true});
const stop=await startLocalServer();
let browser;
try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:720},locale:'ko-KR',timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  const external=[],writes=[],errors=[];
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.method()!=='GET'&&url.origin===origin)writes.push(url.pathname);
    if(url.hostname==='img.sa.nexon.com'&&url.pathname.endsWith('/replay/map/217.jpg'))return route.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},body:map});
    if(url.hostname==='barracks.sa.nexon.com')return route.fulfill({contentType:'text/html',body:'<!doctype html><p>Documentation frame fixture</p>'});
    if(url.hostname==='firestore.googleapis.com')return route.fulfill({contentType:'application/json',body:'[]'});
    if(url.origin!==origin){external.push(url.hostname);return route.abort();}
    if(url.pathname.startsWith('/api/'))return route.fulfill({status:400,contentType:'application/json',body:'{"error":{"name":"OPENAPI00004","message":"Invalid parameter"}}'});
    return route.continue();
  });
  await context.addInitScript(({key,data})=>{localStorage.setItem('theme','dark');localStorage.setItem(key,JSON.stringify({timestamp:Date.now(),data}));},{key,data});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${origin}/stats/sudden-attack/?n=${encodeURIComponent(nickname)}`);
  await page.locator('[data-replay-shortcut]').first().click();
  await page.getByRole('button',{name:'JSON 받기',exact:true}).click();
  const choosing=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'받은 JSON 분석하기',exact:true}).click();
  await (await choosing).setFiles({name:`${matchId}.json`,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(replay))});
  await expect(page.locator('#replayResults')).toBeVisible();
  await expect(page.locator('#replayPlayer')).toHaveValue('focus');
  await page.getByRole('slider',{name:'경기 재생 위치',exact:true}).evaluate(input=>{input.value='28500';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await expect(page.locator('[data-playback-time]')).toHaveText('00:08.5');
  await expect(page.locator('[data-playback-action="play"]')).toHaveAttribute('aria-pressed','false');
  for(const [name,width,height] of [['desktop',1280,720],['mobile',390,844]]){
    await page.setViewportSize({width,height});
    await page.locator('.tracked-replay-grid').evaluate(element=>{
      const dock=document.querySelector('.sa-home-search-card').getBoundingClientRect();
      window.scrollTo({top:window.scrollY+element.getBoundingClientRect().top-dock.bottom-10,behavior:'instant'});
    });
    await page.evaluate(()=>document.fonts.ready);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`${output}/runtime-replay-${name}.png`,animations:'disabled'});
    console.log(`Captured runtime-replay-${name}.png (${width}x${height})`);
  }
  expect(writes).toEqual([]);expect(errors).toEqual([]);
  console.log('Synthetic file + map only; external requests aborted; no writes; no page errors.');
}finally{await browser?.close();await stop();}
