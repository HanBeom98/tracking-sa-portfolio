import { test, expect } from '@playwright/test';
import { createDrawDetail } from '../fixtures/sa-draw-match.js';
import { MatchRecord } from '../../src/domains/stats/sudden-attack/domain/match.js';
import { contextFixture, makeRound, makeReplay } from '../fixtures/replay-context.js';
import { spatialFixture } from '../fixtures/replay-spatial.js';

const sample = new MatchRecord(createDrawDetail(), '퀵매치 클랜전', 'Subject', { names: [], ouids: [] }, { ouid: 'local-subject', kill: 16, death: 13, result: '3' });

function longSpatialFixture() {
  const teams={focus:0,mate:0,spare:0,extraA:0,extraB:0,enemy1:1,enemy2:1,enemy3:1,enemy4:1,enemy5:1};
  const data=makeReplay(Array.from({length:11},(_,i)=>({
    ...makeRound([[10,'enemy1','mate'],[40,'focus','enemy1'],[70,'enemy2','spare']],{no:i+1,winTeam:1,teams}),
    replayBombInfo:[{timeStamp:80,bombEventType:0,teamNo:0,nexonSN:'focus',posX:300,posY:700},
      {timeStamp:150,bombEventType:2,teamNo:1,nexonSN:'enemy2'}],
    replayThrowWeaponEventInfo:[{timeStamp:20,nexonSN:'focus',bExplode:1,itemName:'fixture grenade',firePosX:100,firePosY:900,posX:300,posY:700}],
  })),teams);
  Object.assign(data.replay_info.replayMatchSummaryInfo,{mapID:217,mapName:'Fixture map',fLeft:0,fTop:1000,fBottom:0,fCLeft:0,fCTop:0,matchType:'C'});
  for(const round of data.replay_info.replayRoundInfo)for(const character of round.replayCharacterInfo)for(const point of character.replayCharacterStateInfo)Object.assign(point,{posX:100,posY:900,degree:45});
  return data;
}

async function replayContrast(dashboard){
  return dashboard.evaluate(root=>{
    const context=document.createElement('canvas').getContext('2d');
    function luminance(color){context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);const rgb=[...context.getImageData(0,0,1,1).data].slice(0,3).map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
    const background=luminance(getComputedStyle(root.querySelector('.spatial-live-records')).backgroundColor==='rgba(0, 0, 0, 0)'?getComputedStyle(root.querySelector('.tracked-replay-analytics')).backgroundColor:getComputedStyle(root.querySelector('.spatial-live-records')).backgroundColor);
    const foreground=luminance(getComputedStyle(root.querySelector('.spatial-live-heading h3')).color);
    return {background,ratio:(Math.max(background,foreground)+.05)/(Math.min(background,foreground)+.05)};
  });
}

for(const theme of ['light','dark'])test(`spatial replay keeps readable card contrast in ${theme} mode`,async({page})=>{
  await page.addInitScript(value=>localStorage.setItem('theme',value),theme);
  // Reproduce an existing visitor's stale, unversioned light-only stylesheet.
  if(theme==='dark')await page.route('**/replay-map-dashboard.css',route=>route.fulfill({contentType:'text/css',body:'.tracked-replay-dashboard{--r-card:#fff;--r-soft:#f1f6fa;--r-ink:#edf4ff}'}));
  await page.goto('/stats/sudden-attack/replay/');
  await page.locator('#replayFile').setInputFiles({name:'theme-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(spatialFixture()))});
  await page.locator('#replayPlayer').selectOption('focus');await page.locator('#analyzeReplayButton').click();
  const dashboard=page.locator('[data-replay-map-dashboard]');
  await expect(dashboard.locator('.spatial-live-records')).toBeVisible();
  await expect(page.locator('link[data-replay-map-dashboard-style]')).toHaveAttribute('href',/replay-map-dashboard\.css\?v=/);
  await expect.poll(async()=>(await replayContrast(dashboard)).ratio).toBeGreaterThanOrEqual(4.5);
  const colors=await replayContrast(dashboard);
  if(theme==='dark')expect(colors.background).toBeLessThan(.08);else expect(colors.background).toBeGreaterThan(.8);
});

test('compact live events expand without changing replay time or losing player filters', async ({page}) => {
  await page.goto('/stats/sudden-attack/replay/');
  const source=spatialFixture();
  source.replay_info.replayRoundInfo[0].replayBombInfo.unshift(...Array.from({length:7},(_,i)=>({timeStamp:i+1,bombEventType:3,nexonSN:'focus',teamNo:0})));
  await page.evaluate(async data=>{
    const {mountReplayMapDashboard}=await import('/stats/sudden-attack/replay/ui/replay-map-dashboard.js');
    const root=document.createElement('div');root.id='compactEventsTest';document.querySelector('main').prepend(root);
    window.__compactEvents=mountReplayMapDashboard(root,data,{playerId:'focus'});
  },source);
  const root=page.locator('#compactEventsTest'),events=root.locator('[data-playback-events] li'),toggle=root.locator('[data-playback-events-expand]');
  await root.locator('[data-playback-seek]').evaluate(input=>{input.value='6000';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await expect(events).toHaveCount(5);
  await expect(root.locator('[data-playback-event-count]')).toContainText('최근 5건까지 표시');
  await toggle.click();await expect(events).toHaveCount(12);await expect(toggle).toHaveAttribute('aria-expanded','true');
  await expect(root).toHaveAttribute('data-local-ms','6000');
  await root.getByLabel('사건 기록 선수 필터',{exact:true}).selectOption('mate');
  await expect(toggle).toBeHidden();await expect(root.locator('[data-playback-event-count]')).toContainText('선택 선수');
  await root.getByLabel('사건 기록 선수 필터',{exact:true}).selectOption('');
  await expect(events).toHaveCount(12);await toggle.click();await expect(events).toHaveCount(5);
  await page.evaluate(()=>window.__compactEvents.dispose());
});

function fixtureProfile(nickname) {
  const stats = { totalMatchesCount: 20, radar: {}, totalKills: 120, totalDeaths: 80,
    winRate: 75, kdPercent: 60, officialRecentKd: 72, officialRecentHeadshotRate: 23 };
  const current = { label: '전체 최근 20경기 · 1~20번째', stats,
    matches: Array.from({ length: 20 }, (_, i) => ({ ...sample, matchId: `current-${i}` })) };
  const previous = { label: '전체 이전 20경기 · 21~40번째', stats: { ...stats, totalKills: 80, totalDeaths: 120, winRate: 25, kdPercent: 40 },
    matches: Array.from({ length: 20 }, (_, i) => ({ ...sample, matchId: `previous-${i}` })) };
  return { player: { nickname, ouid: nickname }, viewContext: 'public', stats,
    matches: current.matches, seasonViews: { current, previous } };
}

test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1:4173') return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { name: 'OPENAPI00004', message: 'Invalid parameter' } }) });
    return route.continue();
  });
  await context.addInitScript(profiles => {
    for (const data of profiles) localStorage.setItem('sa_cache_v2_public:' + data.player.nickname, JSON.stringify({ timestamp: Date.now(), data }));
    window.__copiedLinks = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => window.__copiedLinks.push(text),
    } });
  }, ['flow-primary', 'flow-target', 'flow-other'].map(fixtureProfile));
});

async function openPrevious(page) {
  await page.goto('/stats/sudden-attack/?n=flow-primary');
  await expect(page.locator('#compareBtn')).toBeEnabled();
  await page.locator('[data-mode="previous"]').click();
  await expect(page.locator('#resultsMeta')).toContainText('25%');
}

const downloadedMatchId='261201173200120001';
const replayUpload=data=>({name:`${downloadedMatchId}.json`,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
async function openDownloadedReplay(page,width=390){
  await page.setViewportSize({width,height:width===390?844:720});
  await page.addInitScript(id=>{
    const key='sa_cache_v2_public:flow-primary',saved=JSON.parse(localStorage.getItem(key));
    saved.data.seasonViews.previous.matches[0].matchId=id;localStorage.setItem(key,JSON.stringify(saved));
  },downloadedMatchId);
  await page.route(`https://barracks.sa.nexon.com/replayM/${downloadedMatchId}/`,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><h1>Official replay</h1>'}));
  await openPrevious(page);
  await page.locator('[data-replay-shortcut]').first().click();
  await expect(page.locator('[data-search-replay-frame] iframe')).toBeVisible();
  await page.locator('[data-search-replay-download]').click();
  await expect(page.locator('[data-search-replay-analysis]')).toHaveText('받은 JSON 분석하기');
  // A short download panel can leave the page at the top, as in production.
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(page.locator('.sa-home-search-card')).toHaveClass(/is-search-docked/);
  expect((await page.locator('#characterName').boundingBox()).width).toBeGreaterThan(120);
  expect((await page.locator('.sa-home-search-card').boundingBox()).height).toBeLessThanOrEqual(68);
}
async function chooseDownloadedReplay(page,upload){
  const choosing=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'받은 JSON 분석하기',exact:true}).click();
  const chooser=await choosing;
  expect(chooser.isMultiple()).toBe(false);
  await chooser.setFiles(upload);
}

for(const width of [390,1280])test(`downloaded JSON opens the picker before lazy loading and analyzes the matching player at ${width}px`,async({page})=>{
  const assets=[],writes=[],api=[],errors=[];
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(path.startsWith('/stats/sudden-attack/replay/')&&!path.endsWith('/replay-entry-context.js'))assets.push(path);
    if(path.startsWith('/api/'))api.push(path);
    if(request.method()!=='GET')writes.push(path);
  });
  page.on('pageerror',error=>errors.push(error.message));
  await openDownloadedReplay(page,width);
  const choosing=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'받은 JSON 분석하기',exact:true}).click();
  const chooser=await choosing;
  expect(assets).toEqual([]);
  await expect(page.locator('#replayFile')).toHaveCount(0);
  const data=spatialFixture();
  data.replay_info.replayMatchSummaryInfo.matchID=Number(downloadedMatchId);
  data.replay_info.replayCharacterSummaryInfo[0].nickName='FLOW-PRIMARY';
  await chooser.setFiles({...replayUpload(data),name:`${downloadedMatchId} (1).json`});
  await expect(page.locator('#replayResults')).toBeVisible();
  await expect(page.locator('#replayPlayer')).toHaveValue('focus');
  await expect(page.locator('[data-replay-map-dashboard] [data-focus="true"] title')).toHaveText('FLOW-PRIMARY');
  await expect(page.locator('#localPrivacyState')).toContainText('원래 파일명으로 경기 번호를 연결');
  await expect(page.locator('#replayFileTools')).not.toHaveAttribute('open','');
  await expect(page.locator('[data-search-replay-analysis]')).toHaveText('JSON 상세 분석');
  await expect(page.locator('[data-search-replay-frame] iframe')).toHaveCount(0);
  expect(assets.filter(path=>path==='/stats/sudden-attack/replay/')).toHaveLength(1);
  expect(api).toEqual([]);expect(writes).toEqual([]);expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:test.info().outputPath(`downloaded-json-analysis-${width}.png`)});
  const entryUrl=page.url(),historyLength=await page.evaluate(()=>history.length);
  const analysis=page.locator('[data-search-replay-mount]');
  for(const name of ['핵심 장면','세부 기록','라운드 기록','경기 재생']){
    await analysis.getByRole('link',{name,exact:true}).click();
    await expect(page).toHaveURL(entryUrl);
    await expect(page.locator('#searchReplayWorkspace')).toBeVisible();
    await expect(page.locator('#replayResults')).toBeVisible();
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
  }
  expect(await page.evaluate(()=>history.length)).toBe(historyLength);
  expect(api).toEqual([]);expect(writes).toEqual([]);expect(errors).toEqual([]);
  await page.locator('[data-search-replay-close]').click();
  await expect(page.locator('[data-replay-shortcut]').first()).toBeFocused();
  await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
});

for(const issue of ['different game','renamed rounded ID','missing player','ambiguous player'])test(`downloaded JSON keeps the confirmation flow for ${issue}`,async({page})=>{
  await openDownloadedReplay(page);
  const data=contextFixture();data.replay_info.replayMatchSummaryInfo.matchID=downloadedMatchId;
  data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
  if(issue==='different game')data.replay_info.replayMatchSummaryInfo.matchID='another-game';
  if(issue==='renamed rounded ID')data.replay_info.replayMatchSummaryInfo.matchID=Number(downloadedMatchId);
  if(issue==='missing player')data.replay_info.replayCharacterSummaryInfo[0].nickName='old-nickname';
  if(issue==='ambiguous player')data.replay_info.replayCharacterSummaryInfo[1].nickName='FLOW-PRIMARY';
  const upload=replayUpload(data);if(issue==='renamed rounded ID')upload.name='renamed.json';
  await chooseDownloadedReplay(page,upload);
  await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#replayResults')).toBeHidden();
  await expect(page.locator('#analyzeReplayButton')).toBeDisabled();
  if(issue==='different game'||issue==='renamed rounded ID'){
    await expect(page.locator('#replayFileStatus')).toHaveAttribute('role','alert');
    await expect(page.locator('#replayFileStatus')).toContainText(issue==='different game'?'다른 리플레이':'경기 번호를 정확히 확인');
  }else{
    await expect(page.locator('#replayDropzone')).toHaveAttribute('data-file-state','ready');
    await expect(page.locator('#replayPlayer')).toHaveValue('');
    await expect(page.locator('#replayFileTools')).toHaveAttribute('open','');
    await page.locator('#replayPlayer').selectOption('focus');
    await page.locator('#analyzeReplayButton').click();
    await expect(page.locator('#replayResults')).toBeVisible();
  }
});

test('canceling the downloaded file picker retains official playback and permits another choice',async({page})=>{
  const assets=[];page.on('request',request=>{const path=new URL(request.url()).pathname;if(path.startsWith('/stats/sudden-attack/replay/')&&!path.endsWith('/replay-entry-context.js'))assets.push(path);});
  await openDownloadedReplay(page);
  await chooseDownloadedReplay(page,[]);
  await expect(page.locator('[data-search-replay-download]')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('[data-search-replay-frame] iframe')).toHaveCount(1);
  await expect(page.locator('#replayFile')).toHaveCount(0);expect(assets).toEqual([]);
  const data=contextFixture();data.replay_info.replayMatchSummaryInfo.matchID=downloadedMatchId;
  data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
  await chooseDownloadedReplay(page,replayUpload(data));
  await expect(page.locator('#replayResults')).toBeVisible();
});

test('closing during a downloaded file read prevents a late automatic analysis',async({page})=>{
  await openDownloadedReplay(page);
  await page.evaluate(()=>{
    const original=File.prototype.text;
    const gate=new Promise(resolve=>{window.releaseDownloadedFile=resolve;});
    File.prototype.text=function(){window.downloadedFileReading=true;return gate.then(()=>original.call(this));};
  });
  const data=contextFixture();data.replay_info.replayMatchSummaryInfo.matchID=downloadedMatchId;
  data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
  await chooseDownloadedReplay(page,replayUpload(data));
  await expect.poll(()=>page.evaluate(()=>Boolean(window.downloadedFileReading))).toBe(true);
  await page.locator('[data-search-replay-close]').click();
  await page.evaluate(()=>window.releaseDownloadedFile());
  await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
  await expect(page.locator('#replayResults')).toBeHidden();
  await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
});

test('a nickname-only standalone upload still waits for the analyze button',async({page})=>{
  await page.goto('/stats/sudden-attack/replay/?nickname=focus');
  await page.locator('#replayFile').setInputFiles(replayUpload(contextFixture()));
  await expect(page.locator('#replayPlayer')).toHaveValue('focus');
  await expect(page.locator('#replayResults')).toBeHidden();
  await expect(page.locator('#analyzeReplayButton')).toBeEnabled();
  await page.locator('#analyzeReplayButton').click();
  await expect(page.locator('#replayResults')).toBeVisible();
});

test('downloaded JSON starts basic analysis while optional type resolution is pending',async({page})=>{
  await page.route('**/team-strength-forecast.js*',route=>route.fulfill({contentType:'application/javascript',body:`
    export const getReplayForecastWindow=()=>({eligible:true,matchDate:new Date()});
    export const resolveReplayCategory=()=>{window.downloadTypePending=true;return new Promise(()=>{});};
    export const loadTeamStrengthProfiles=()=>{throw new Error('Unexpected profile lookup');};
    export const buildTeamStrengthForecast=()=>null;`}));
  await openDownloadedReplay(page);
  const data=contextFixture();data.replay_info.replayMatchSummaryInfo.matchID=downloadedMatchId;
  data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
  await chooseDownloadedReplay(page,replayUpload(data));
  await expect.poll(()=>page.evaluate(()=>Boolean(window.downloadTypePending))).toBe(true);
  await expect(page.locator('#replayResults')).toBeVisible();
  await expect(page.locator('#replayResults .result-player strong')).toHaveText('flow-primary');
  await expect(page.locator('#replayFileTools')).not.toHaveAttribute('open','');
});

test('a downloaded file cannot open analysis after its lazy mount was closed for a new search',async({page})=>{
  let release,markRequested;
  const gate=new Promise(resolve=>{release=resolve;}),requested=new Promise(resolve=>{markRequested=resolve;});
  await page.route('**/stats/sudden-attack/replay/',async route=>{markRequested();await gate;await route.continue();});
  await openDownloadedReplay(page);
  const data=contextFixture();data.replay_info.replayMatchSummaryInfo.matchID=downloadedMatchId;
  data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
  await chooseDownloadedReplay(page,replayUpload(data));await requested;
  await page.locator('[data-search-replay-close]').click();
  await page.locator('#characterName').fill('flow-target');await page.locator('#searchBtn').click();
  await expect(page.locator('#resultsMeta')).toContainText('flow-target');
  release();
  await expect(page.locator('#replayFile')).toBeAttached();
  await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
  await expect(page.locator('#replayDropzone')).toHaveAttribute('data-file-state','idle');
  await expect(page.locator('#replayResults')).toBeHidden();
});

async function compare(page, target = 'flow-target') {
  await page.locator('#compareBtn').click();
  await page.locator('#vsTargetName').fill(target);
  await page.locator('#startVsBtn').click();
  await expect(page.locator('#vsResults')).toBeVisible();
  await expect(page.locator('#vsModal')).toBeHidden();
  await expect(page.locator('#compareBtn')).toBeEnabled();
}

for (const width of [390, 1280]) {
  test(`official replay map and player coordinates share one width at ${width}px`, async ({ page }) => {
    const matchId = '261201173200120001';
    let replayRequests = 0;
    const viewportHeight=width===1280?720:844;
    await page.setViewportSize({ width, height: viewportHeight });
    await page.addInitScript(id => {
      const key = 'sa_cache_v2_public:flow-primary', saved = JSON.parse(localStorage.getItem(key));
      saved.data.seasonViews.previous.matches[0].matchId = id;
      localStorage.setItem(key, JSON.stringify(saved));
    }, matchId);
    // Model the observed official renderer: coordinates use innerWidth, while
    // its desktop map uses frame height and its mobile map uses clientWidth.
    await page.route(`https://barracks.sa.nexon.com/replayM/${matchId}/`, route => { replayRequests++; return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><style>
        html,body{margin:0}body{height:100vh;display:flex;align-items:center}.content{width:100%}.map{position:relative;width:calc(100vh - 40px);height:calc(100vh - 40px);background:#123}
        .player{position:absolute;width:10px;height:10px;transform:translate(-50%,-50%);background:#f80}
        .header{height:70px}.controls{position:absolute;bottom:0;height:40px}.rounds{height:40px}.records{position:relative;height:773px}.records p{margin:0}.record-tail{position:absolute;bottom:195px}.download,.upload{position:absolute;bottom:130px;height:45px;width:calc(50% - 15px)}.download{right:15px}.upload{left:15px} @media(max-width:1024px){.map{width:100%;height:auto;aspect-ratio:1}}
        </style><div class="content"><div class="header">공식 재생</div><div class="map"><i class="player"></i><div class="controls"><button>재생 조작</button></div></div><div class="rounds">라운드 선택</div><div class="records"><p>공식 경기 기록</p><span class="record-tail">공식 기록 마지막 선수</span><button class="upload">파일 불러오기</button><button class="download">파일 다운로드</button></div></div>
        <script>function draw(){const p=document.querySelector('.player');p.style.left=innerWidth*.4+'px';p.style.top=innerWidth*.6+'px'}draw();addEventListener('resize',draw);document.querySelector('.download').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['{"rtn_code":0}'],{type:'application/json'}));a.download='${matchId}.json';a.click();URL.revokeObjectURL(a.href)}</script>`
    }); });
    await openPrevious(page);
    await page.locator('sa-match-list .match-item').first().click();
    await page.locator('[data-match-replay]').first().click();
    const frame = page.locator('[data-search-replay-frame] iframe');
    await expect(frame).toHaveAttribute('scrolling', 'no');
    const official = page.frameLocator('[data-search-replay-frame] iframe');
    await expect(official.locator('.player')).toBeVisible();
    const verifyGeometry = async () => {
      const geometry = await official.locator('.map').evaluate(map => {
        const rect = map.getBoundingClientRect(), player = map.querySelector('.player').getBoundingClientRect();
        return { viewport: innerWidth, map: rect.width, x: player.x + player.width / 2 - rect.x,
          y: player.y + player.height / 2 - rect.y, documentHeight: document.documentElement.scrollHeight, viewportHeight: innerHeight };
      });
      expect(geometry.viewport).toBeLessThanOrEqual(960);
      expect(Math.abs(geometry.map - geometry.viewport)).toBeLessThan(1);
      expect(Math.abs(geometry.x - geometry.map * .4)).toBeLessThan(1);
      expect(Math.abs(geometry.y - geometry.map * .6)).toBeLessThan(1);
      expect(geometry.documentHeight).toBeLessThanOrEqual(geometry.viewportHeight);
      expect(Math.abs(geometry.viewportHeight - geometry.map - 1000)).toBeLessThan(1);
    };
    await verifyGeometry();
    const initialFrameWidth=await frame.evaluate(el=>el.clientWidth);
    if(width>900){
      const bounds=await page.locator('.search-replay-stage').evaluate(stage=>({frame:stage.querySelector('[data-search-replay-frame]').getBoundingClientRect().toJSON(),records:stage.querySelector('.public-scoreboard').getBoundingClientRect().toJSON(),players:[...stage.querySelectorAll('.score-player')].map(row=>row.getBoundingClientRect().toJSON())}));
      expect(bounds.frame.top).toBeGreaterThanOrEqual(140);
      expect(bounds.frame.bottom).toBeLessThanOrEqual(viewportHeight);
      expect(bounds.records.left).toBeGreaterThanOrEqual(bounds.frame.right);
      expect(bounds.records.bottom).toBeLessThanOrEqual(viewportHeight);
      expect(bounds.players.every(row=>row.top>=140&&row.bottom<=viewportHeight)).toBe(true);
    }
    await page.setViewportSize({ width: width === 390 ? 1280 : 390, height: viewportHeight });
    if (width === 390) await expect.poll(() => frame.evaluate(el => el.clientWidth)).toBeGreaterThan(390);
    else await expect.poll(() => frame.evaluate(el => el.clientWidth)).toBeLessThan(390);
    await verifyGeometry();
    await official.getByRole('button', {name:'재생 조작'}).click();
    expect(await page.locator('[data-search-replay-frame]').evaluate(el=>el.scrollTop)).toBe(0);
    await expect(official.getByRole('button', {name:'재생 조작'})).toBeInViewport();
    await expect(official.getByText('공식 경기 기록', {exact:true})).not.toBeInViewport();
    await expect(official.getByRole('button', {name:'파일 다운로드',exact:true})).not.toBeInViewport();
    const downloadControl = page.locator('[data-search-replay-download]');
    await downloadControl.click();
    await expect(downloadControl).toHaveAttribute('aria-expanded','true');
    await expect(official.getByText('공식 경기 기록', {exact:true})).not.toBeInViewport();
    await expect(official.getByText('공식 기록 마지막 선수', {exact:true})).not.toBeInViewport();
    expect(await page.locator('[data-search-replay-frame]').evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(70);
    await verifyGeometry();
    await expect(official.getByRole('button', {name:'파일 다운로드',exact:true})).toBeInViewport();
    await page.setViewportSize({width,height:viewportHeight});
    await expect.poll(()=>frame.evaluate(el=>el.clientWidth)).toBe(initialFrameWidth);
    await verifyGeometry();
    await expect(official.getByRole('button', {name:'파일 다운로드',exact:true})).toBeInViewport();
    await expect(official.getByText('공식 기록 마지막 선수', {exact:true})).not.toBeInViewport();
    const cropBox=await page.locator('[data-search-replay-frame]').boundingBox();
    const downloadBox=await official.getByRole('button', {name:'파일 다운로드',exact:true}).boundingBox();
    expect(downloadBox.y).toBeGreaterThanOrEqual(cropBox.y);
    expect(downloadBox.y+downloadBox.height).toBeLessThanOrEqual(cropBox.y+cropBox.height);
    await page.screenshot({path:test.info().outputPath(`compact-official-download-${width}.png`)});
    const downloadEvent = page.waitForEvent('download');
    await official.getByRole('button', {name:'파일 다운로드',exact:true}).click();
    expect((await downloadEvent).suggestedFilename()).toBe(`${matchId}.json`);
    expect(page.context().pages()).toHaveLength(1);
    expect(replayRequests).toBe(1);
    await downloadControl.click();
    await expect(downloadControl).toHaveAttribute('aria-expanded','false');
    await expect(official.getByRole('button', {name:'재생 조작'})).toBeInViewport();
    expect(await page.locator('[data-search-replay-frame]').evaluate(el=>el.scrollTop)).toBe(0);
    await verifyGeometry();
    const result = page.locator('[data-search-replay-result]');
    await expect(result).toBeVisible();
    await expect(result.locator('.score-player')).toHaveCount(12);
    await expect(result.locator('.replay-final-bars li')).toHaveCount(12);
    await expect(result.locator('.replay-final-bars [data-subject=true] strong')).toHaveText('2,470');
    await expect(result).toContainText('경기 종료 기준');
    await expect(result.locator('.replay-final-chart')).not.toHaveAttribute('open','');
    await expect(page.locator('#replayFile')).toHaveCount(0);
    await result.locator('[data-score-filter="0"]').click();
    await expect(result.locator('[data-score-group="1"]')).toBeHidden();
    await page.locator('[data-search-replay-close]').click();
    await expect(result.locator('.score-player')).toHaveCount(0);
    await expect(page.locator('sa-match-list .match-item').first()).toHaveAttribute('aria-expanded','true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test(`file analysis connects the map to player changes, moments and sharing at ${width}px`, async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({width, height:900});
    await page.goto('/stats/sudden-attack/replay/');
    const data = spatialFixture();
    await page.locator('#replayFile').setInputFiles({name:'local-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.locator('#replayPlayer').selectOption('focus');
    await page.locator('#analyzeReplayButton').click();
    const dashboard = page.locator('[data-replay-map-dashboard]');
    await expect(dashboard).toHaveClass(/tracked-replay-dashboard/);
    await expect(page.locator('#replayPlayback')).toHaveCount(1);
    await expect(dashboard.locator('[data-focus="true"] title')).toHaveText('focus');
    await dashboard.getByRole('button',{name:'C4 설치 장면',exact:true}).click();
    await expect(dashboard.locator('[data-spatial-bomb]')).toHaveAttribute('data-state','planted');
    await dashboard.locator('[data-share-playback]').click();
    await expect(page.locator('#replayImageShareDialog')).toBeVisible();
    await page.locator('[data-image-close]').click();
    await page.locator('#replayCoach [data-key-moment]').first().click();
    await expect(dashboard.locator('[data-playback-action="play"]')).toHaveAttribute('aria-pressed','true');
    await dashboard.locator('[data-playback-action="play"]').click();
    await page.locator('#replayPlayer').selectOption('mate');
    await expect(page.locator('#replayResults')).toBeHidden();
    await expect(dashboard.locator('[data-spatial-player]')).toHaveCount(0);
    await page.locator('#analyzeReplayButton').click();
    await expect(dashboard.locator('[data-focus="true"] title')).toHaveText('mate');
    await page.locator('#resetReplayButton').click();
    await expect(page.locator('#replayPlayback')).toHaveCount(0);
    // Older files without calibration keep their existing graph.
    await page.locator('#replayFile').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(contextFixture()))});
    await page.locator('#replayPlayer').selectOption('focus');
    await page.locator('#analyzeReplayButton').click();
    await expect(page.locator('#replayPlayback')).toHaveCount(1);
    await expect(page.locator('[data-replay-map-dashboard]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`searched match opens JSON analysis directly and keeps the map when returning at ${width}px`, async ({page}) => {
    const matchId='261201173200120001', officialRequests=[];
    const height=width===390?844:720;
    let releaseStyle;const styleGate=new Promise(resolve=>{releaseStyle=resolve;});
    await page.route('**/replay-map-dashboard.css*',async route=>{await styleGate;await route.continue();});
    await page.addInitScript(()=>localStorage.setItem('theme','dark'));
    await page.setViewportSize({width,height});
    await page.addInitScript(id => {
      const key='sa_cache_v2_public:flow-primary',saved=JSON.parse(localStorage.getItem(key));
      saved.data.seasonViews.previous.matches[0].matchId=id;localStorage.setItem(key,JSON.stringify(saved));
      document.addEventListener('sa-request-replay',event=>{event.detail.replayView='analysis';},{capture:true});
    },matchId);
    page.on('request',request=>{if(new URL(request.url()).hostname==='barracks.sa.nexon.com')officialRequests.push(request.url());});
    await openPrevious(page);
    await page.locator('sa-match-list .match-item').first().click();
    await page.locator('[data-match-replay]').first().click();
    await expect(page.locator('#replayFile')).toBeAttached();
    await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy','false');
    await expect(page.locator('[data-search-replay-frame] iframe')).toHaveCount(0);
    expect(officialRequests).toEqual([]);
    const data=longSpatialFixture();data.replay_info.replayMatchSummaryInfo.matchID=matchId;
    data.replay_info.replayCharacterSummaryInfo[0].nickName='flow-primary';
    await page.locator('#replayFile').setInputFiles({name:`${matchId}.json`,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
    await expect(page.locator('#replayResults')).toBeVisible();
    const dashboard=page.locator('[data-replay-map-dashboard]');
    await expect(dashboard.locator('[data-focus="true"] title')).toHaveText('flow-primary');
    releaseStyle();
    await expect(page.locator('#replayFileTools')).not.toHaveAttribute('open','');
    await expect.poll(async()=>(await replayContrast(dashboard)).ratio).toBeGreaterThanOrEqual(4.5);
    expect((await replayContrast(dashboard)).background).toBeLessThan(.08);
    expect(await page.evaluate(()=>document.querySelector('[data-replay-map-dashboard]').getBoundingClientRect().top<document.querySelector('.result-hero').getBoundingClientRect().top)).toBe(true);
    await expect.poll(()=>dashboard.locator('.playback-controls').evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
    await page.screenshot({path:test.info().outputPath(`searched-replay-${width}.png`)});
    expect(await dashboard.locator('.tracked-replay-map').evaluate(el=>el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(120);
    const roundPicker=dashboard.locator('.playback-round-picker');
    expect(await roundPicker.locator('button').count()).toBe(11);
    const scroll=await page.evaluate(()=>scrollY);
    await dashboard.locator('[data-playback-seek]').press('End');
    await expect(roundPicker.locator('button').last()).toHaveAttribute('aria-pressed','true');
    expect(await roundPicker.evaluate(el=>el.querySelector('button:last-child').getBoundingClientRect().right<=el.getBoundingClientRect().right+1)).toBe(true);
    expect(Math.abs(await page.evaluate(()=>scrollY)-scroll)).toBeLessThan(2);
    await dashboard.locator('[data-playback-seek]').press('Home');
    await dashboard.locator('[data-playback-action="play"]').click();
    await page.locator('[data-search-replay-official]').click();
    await expect(dashboard.locator('[data-playback-action="play"]')).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('#searchReplayAnalysis')).toBeHidden();
    await page.locator('[data-search-replay-analysis]').click();
    await expect(dashboard.locator('[data-focus="true"] title')).toHaveText('flow-primary');
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
    await expect.poll(()=>dashboard.locator('.playback-controls').evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
    await page.getByText('파일·선수 설정',{exact:true}).click();
    await page.locator('#replayPlayer').selectOption('mate');
    await expect(page.locator('#replayResults')).toBeHidden();
    await expect(page.locator('#replayFileTools')).toHaveAttribute('open','');
    await page.locator('#analyzeReplayButton').click();
    await expect(dashboard.locator('[data-focus="true"] title')).toHaveText('mate');
    await expect(page.locator('#replayFileTools')).not.toHaveAttribute('open','');
    await dashboard.locator('[data-playback-action="play"]').click();
    await page.locator('[data-search-replay-close]').click();
    await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
    await expect(dashboard.locator('[data-playback-action="play"]')).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });

  test(`custom replay synchronizes the map and existing graph at ${width}px`, async ({ page }) => {
    const viewportHeight=width>700?720:844;
    await page.setViewportSize({ width, height: viewportHeight });
    await page.goto('/stats/sudden-attack/replay/');
    const data = spatialFixture();
    await page.evaluate(async source => {
      const {mountReplayMapDashboard}=await import('/stats/sudden-attack/replay/ui/replay-map-dashboard.js');
      const root=document.createElement('div');root.id='customReplayTest';document.querySelector('main').prepend(root);
      window.__mapDashboard=mountReplayMapDashboard(root,source,{playerId:'focus'});
    }, data);
    const root = page.locator('#customReplayTest');
    await expect.poll(()=>root.locator('.tracked-replay-map').evaluate(map=>map.getBoundingClientRect().width)).toBeLessThanOrEqual(400);
    await root.locator('.tracked-replay-grid').evaluate(grid=>grid.scrollIntoView({block:'start',behavior:'instant'}));
    const stage = await root.evaluate(node=>({
      map:node.querySelector('.tracked-replay-map').getBoundingClientRect().toJSON(),
      transport:node.querySelector('.playback-controls').getBoundingClientRect().toJSON(),
      graph:node.querySelector('.playback-plot').getBoundingClientRect().toJSON(),
      records:node.querySelector('.spatial-live-records').getBoundingClientRect().toJSON(),
    }));
    expect(stage.map.top).toBeGreaterThanOrEqual(70);
    expect(stage.transport.bottom).toBeLessThanOrEqual(viewportHeight);
    if(width>700){
      expect(stage.graph.bottom).toBeLessThanOrEqual(viewportHeight);
      expect(stage.records.left).toBeGreaterThanOrEqual(stage.graph.right);
      expect(stage.records.top).toBeLessThanOrEqual(stage.map.top);
      expect(stage.records.bottom).toBeLessThanOrEqual(viewportHeight);
    }
    else expect(stage.transport.bottom).toBeLessThanOrEqual(stage.graph.top);
    const marker = root.locator('[data-spatial-player="focus"]');
    const otherName=root.locator('[data-focus="false"] .spatial-player-name').first();
    await expect(otherName).toBeHidden();
    await root.locator('.spatial-map-details>summary').click();
    await root.getByLabel('전체 닉네임 표시',{exact:true}).check();
    await expect(root).toHaveAttribute('data-show-names','true');
    await root.getByLabel('전체 닉네임 표시',{exact:true}).uncheck();
    await root.locator('.spatial-map-details>summary').click();
    await expect(marker).toHaveAttribute('transform','translate(100.00 100.00)');
    await root.locator('[data-playback-seek]').evaluate(input => { input.value='1000';input.dispatchEvent(new Event('input',{bubbles:true})); });
    await expect(root).toHaveAttribute('data-local-ms','1000');
    await expect(marker).toHaveAttribute('transform','translate(200.00 200.00)');
    await expect(marker.locator('[data-spatial-direction]')).toHaveAttribute('transform','rotate(0.00)');
    await expect(root.locator('[data-spatial-throw]')).toHaveAttribute('data-phase','flight');
    await root.getByLabel('투척 참고선',{exact:true}).uncheck();
    await expect(root.locator('[data-spatial-throws]')).toBeHidden();
    await root.getByLabel('투척 참고선',{exact:true}).check();
    await expect(root.locator('[data-spatial-bomb]')).toHaveAttribute('visibility','hidden');
    await root.getByRole('button',{name:'C4 설치 장면',exact:true}).click();
    await expect(root).toHaveAttribute('data-local-ms','3000');
    await expect(root.locator('[data-spatial-bomb]')).toHaveAttribute('visibility','visible');
    await expect(root.locator('[data-spatial-bomb]')).toHaveAttribute('data-state','planted');
    await expect(root.locator('[data-spatial-bomb-state]')).toHaveText('C4 설치');
    await expect(root.locator('.spatial-live-records [data-playback-bomb]')).toHaveText('C4 설치됨');
    await expect(root.locator('.spatial-live-records [data-playback-events]')).toContainText('C4 설치');
    await root.getByLabel('사건 기록 선수 필터',{exact:true}).selectOption('focus');
    await expect(root.locator('[data-playback-event-count]')).toContainText('선택 선수');
    await root.getByLabel('사건 기록 선수 필터',{exact:true}).selectOption('');
    await root.locator('[data-playback-seek]').evaluate(input => { input.value='6000';input.dispatchEvent(new Event('input',{bubbles:true})); });
    await expect(root.locator('[data-spatial-bomb]')).toHaveAttribute('data-state','defused');
    await expect(marker.locator('[data-spatial-direction]')).toHaveAttribute('visibility','hidden');
    await root.locator('[data-playback-seek]').evaluate(input => { input.value='1000';input.dispatchEvent(new Event('input',{bubbles:true})); });
    await expect(root.locator('[data-spatial-bomb]')).toHaveAttribute('visibility','hidden');
    await expect(root.locator('[data-playback-time]')).toHaveText('00:01.0');
    await root.locator('[data-playback-action="next"]').click();
    await expect(root).toHaveAttribute('data-round','2');
    await expect(root).toHaveAttribute('data-local-ms','0');
    await expect(root.locator('[data-playback-round]')).toContainText('2라운드');
    await root.locator('[data-playback-action="play"]').click();
    await expect.poll(() => root.getAttribute('data-local-ms')).not.toBe('0');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.__mapDashboard.dispose());
    await expect(root.locator('[data-playback-action="play"]')).toHaveCount(0);
  });

  test(`official replay plays without a file and loads analysis only on request at ${width}px`, async ({ page }) => {
    const matchId = '261201173200120001';
    const officialUrl = `https://barracks.sa.nexon.com/replayM/${matchId}/`;
    const officialRequests = [], analysisRequests = [];
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(id => {
      const key = 'sa_cache_v2_public:flow-primary';
      const saved = JSON.parse(localStorage.getItem(key));
      saved.data.seasonViews.previous.matches[0].matchId = id;
      localStorage.setItem(key, JSON.stringify(saved));
    }, matchId);
    await page.route(officialUrl, route => {
      officialRequests.push(route.request().url());
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>Official replay</title><h1>공식 리플레이 준비 완료</h1>' });
    });
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/stats/sudden-attack/replay/') analysisRequests.push(request.url());
    });
    await openPrevious(page);
    expect(officialRequests).toEqual([]);
    const trigger=page.locator('[data-replay-shortcut]').first();
    await expect(page.locator('sa-match-list .match-item').first()).toHaveAttribute('aria-expanded','false');
    await page.locator('sa-match-list .match-container').first().screenshot({path:test.info().outputPath(`search-list-shortcut-${width}.png`)});
    await trigger.click();
    const frame = page.locator('[data-search-replay-frame] iframe');
    await expect(frame).toHaveAttribute('src', officialUrl);
    await expect(frame).toBeVisible();
    await expect(page.frameLocator('[data-search-replay-frame] iframe').getByRole('heading')).toHaveText('공식 리플레이 준비 완료');
    expect(officialRequests).toEqual([officialUrl]);
    await expect(page.locator('[data-search-replay-official-link]')).toHaveAttribute('href', officialUrl);
    await expect(page.locator('#replayFile')).toHaveCount(0);
    expect(analysisRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('[data-search-replay-analysis]').click();
    await expect(frame).toHaveCount(0);
    await expect(page.locator('#replayFile')).toBeAttached();
    await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy', 'false');
    const data = contextFixture();
    // The official downloader rounds the numeric body ID but keeps the filename.
    data.replay_info.replayMatchSummaryInfo.matchID = Number(matchId);
    data.replay_info.replayCharacterSummaryInfo[0].nickName = 'flow-primary';
    await page.locator('#replayFile').setInputFiles({ name: `${matchId}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
    await expect(page.locator('#localPrivacyState')).toContainText('원래 파일명으로 경기 번호를 연결');
    await page.locator('[data-search-replay-official]').click();
    await expect(frame).toHaveAttribute('src', officialUrl);
    await expect(page.locator('#searchReplayAnalysis')).toBeHidden();
    await page.locator('[data-search-replay-analysis]').click();
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
    await page.locator('[data-search-replay-official]').click();
    await page.locator('[data-search-replay-close]').click();
    await expect(frame).toHaveCount(0);
    await expect(page.locator('#resultContent')).toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page.locator('sa-match-list .match-item').first()).toHaveAttribute('aria-expanded','false');
    await expect(page.locator('#matchHistory #detail-0')).toHaveCount(1);
    await expect(page.locator('#matchHistory #detail-0')).toBeHidden();
  });

  test(`match replay retains the searched player and restores the original records at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const assets = [], errors = [], writes = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname.includes('/replay/')) assets.push(url.pathname);
      if (request.method() !== 'GET') writes.push(url.pathname);
    });
    page.on('pageerror', error => errors.push(error.message));
    await openPrevious(page);
    expect(assets).toEqual([]);
    await page.locator('sa-match-list .match-item').first().click();
    await page.evaluate(() => { window.__savedReplayList = document.querySelector('#matchHistory sa-match-list'); });
    const trigger = page.locator('#detail-0 [data-match-replay]');
    await trigger.click();
    await expect(page.locator('#searchReplayWorkspace')).toBeVisible();
    await expect(page.locator('#searchReplayTitle')).toHaveText('flow-primary · 경기 리플레이');
    await expect(page.locator('#resultContent')).toBeHidden();
    await expect(page.locator('#replayFile')).toBeAttached();
    await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy', 'false');
    expect(new URL(page.url()).searchParams.get('n')).toBe('flow-primary');
    const data = contextFixture();
    data.replay_info.replayMatchSummaryInfo.matchID = 'previous-0';
    data.replay_info.replayCharacterSummaryInfo[0].nickName = 'flow-primary';
    await page.locator('#replayFile').setInputFiles({ name: 'game.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await expect(page.locator('#replayPlayer')).toHaveValue('focus');
    await expect(page.locator('#replayResults .result-player strong')).toHaveText('flow-primary');
    await page.locator('[data-playback-action="play"]').click();
    await expect.poll(() => page.locator('[data-playback-seek]').inputValue()).not.toBe('0');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`search-replay-${width}.png`), fullPage: true });
    await page.locator('[data-search-replay-close]').click();
    await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
    await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
    await expect(page.locator('sa-match-list .match-item').first()).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => window.__savedReplayList === document.querySelector('#matchHistory sa-match-list'))).toBe(true);
    await expect(trigger).toBeFocused();
    await expect(page.locator('[data-playback-action="play"]')).toHaveAttribute('aria-pressed', 'false');
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`share explains its fixed scope and live profile link at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPrevious(page);
    await page.locator('#shareCardPanel summary').click();
    await expect(page.locator('[data-share-scope]')).toHaveText('기본 전적 카드 · 전체 최근 20경기');
    await expect(page.locator('#shareCardPanel')).toContainText('이전 20경기·매치 유형 필터가 반영되지 않습니다');
    await expect(page.locator('[data-share-metric-note]')).toContainText('K/D: 공식 최근');
    await expect(page.locator('[data-share-win-rate]')).toHaveText('75.0%');
    await page.locator('#copyResultLinkBtn').click();
    await expect.poll(() => page.evaluate(() => window.__copiedLinks.length)).toBe(1);
    const url = new URL(await page.evaluate(() => window.__copiedLinks[0]));
    expect(url.searchParams.get('n')).toBe('flow-primary');
    await expect(page.locator('#shareCardPanel')).toContainText('구간·필터·VS 비교 상태는 포함하지 않습니다');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test(`comparison leads with its table and restores the exact previous view at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await openPrevious(page);
    await page.locator('sa-match-list .match-item').first().click();
    await expect(page.locator('.score-player:visible')).toHaveCount(12);
    await page.evaluate(() => { window.__savedList = document.querySelector('#matchHistory sa-match-list'); });
    await compare(page);
    await expect(page.locator('#resultContent')).toBeHidden();
    await expect.poll(() => page.evaluate(() => {
      const exit = document.querySelector('[data-exit-vs]').getBoundingClientRect();
      const dock = document.querySelector('.sa-home-search-card.is-search-docked')?.getBoundingClientRect();
      return exit.top >= (dock?.bottom || 0) && exit.bottom <= innerHeight;
    })).toBe(true);
    await expect(page.locator('.sa-vs-profiles')).not.toHaveAttribute('open');
    await expect(page.locator('#vsStats')).toContainText('전체 이전 20경기');
    const position = await page.evaluate(() => ({
      table: document.querySelector('#vsStats .vs-comparison-table').getBoundingClientRect().top,
      radar: document.querySelector('#vsStats .vs-left').getBoundingClientRect().top,
      profiles: document.querySelector('.sa-vs-profiles').getBoundingClientRect().top,
    }));
    if (width === 390) expect(position.table).toBeLessThan(position.radar);
    expect(position.table).toBeLessThan(position.profiles);
    await page.screenshot({ path: info.outputPath(`vs-first-${width}.png`), fullPage: true });
    await page.locator('.sa-vs-profiles > summary').click();
    await expect(page.locator('#primaryCard')).toBeVisible();
    // A second comparison keeps the original return target rather than saving VS markup.
    await compare(page, 'flow-other');
    await page.locator('[data-exit-vs]').click();
    await expect(page.locator('#vsResults')).toBeHidden();
    await expect(page.locator('#resultNavigation')).toBeVisible();
    await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
    await expect(page.locator('#resultsMeta')).toContainText('25%');
    await expect(page.locator('.score-player:visible')).toHaveCount(12);
    expect(await page.evaluate(() => window.__savedList === document.querySelector('#matchHistory sa-match-list'))).toBe(true);
    await expect(page.locator('#compareBtn')).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('match replay rejects a different game and resets when another match is selected', async ({ page }) => {
  await openPrevious(page);
  await page.locator('sa-match-list .match-item').first().click();
  await page.locator('[data-match-replay]').first().click();
  await expect(page.locator('#replayFile')).toBeAttached();
  await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy', 'false');
  const data = contextFixture();
  data.replay_info.replayMatchSummaryInfo.matchID = 'previous-1';
  const upload = () => ({ name: 'previous-0.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.locator('#replayFile').setInputFiles(upload());
  await expect(page.locator('#replayFileStatus')).toContainText('선택한 경기와 다른 리플레이');
  await expect(page.locator('#analyzeReplayButton')).toBeDisabled();
  await page.locator('[data-search-replay-close]').click();
  await page.locator('sa-match-list .match-item').nth(1).click();
  await page.locator('[data-replay-shortcut]').nth(1).click();
  await expect(page.locator('#replayDropzone')).toHaveAttribute('data-file-state', 'idle');
  await page.locator('#replayFile').setInputFiles(upload());
  // A historical nickname may differ; keep the player chooser available.
  await expect(page.locator('#replayPlayer')).toHaveValue('');
  await page.locator('#replayPlayer').selectOption('focus');
  await page.locator('#analyzeReplayButton').click();
  await expect(page.locator('#replayResults')).toBeVisible();
  await page.locator('#characterName').fill('flow-target');
  await page.locator('#searchBtn').click();
  await expect(page.locator('#resultsMeta')).toContainText('flow-target');
  await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
});

test('closing a pending replay mount cannot replace the current search result', async ({ page }) => {
  let release, markRequested;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { markRequested = resolve; });
  await page.route('**/stats/sudden-attack/replay/', async route => { markRequested(); await gate; await route.continue(); });
  await openPrevious(page);
  await page.locator('sa-match-list .match-item').first().click();
  await page.locator('[data-match-replay]').first().click();
  await requested;
  await expect(page.locator('#searchReplayWorkspace')).toHaveAttribute('aria-busy', 'true');
  await page.locator('[data-search-replay-close]').click();
  release();
  await expect(page.locator('#replayFile')).toBeAttached();
  await expect(page.locator('#searchReplayWorkspace')).toBeHidden();
  await expect(page.locator('#resultContent')).toBeVisible();
  await expect(page.locator('#resultsMeta')).toContainText('전체 이전 20경기');
});

test('failed comparison keeps the modal and name ready for editing without replacing the current result', async ({ page }) => {
  const dialogs = []; page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await openPrevious(page);
  await page.locator('#compareBtn').click();
  await page.locator('#vsTargetName').fill('flow-misspelled');
  await page.locator('#startVsBtn').click();
  await expect(page.locator('#vsFeedback')).toContainText('캐릭터를 찾을 수 없습니다');
  await expect(page.locator('#vsModal')).toBeVisible();
  await expect(page.locator('#vsTargetName')).toHaveValue('flow-misspelled');
  await expect(page.locator('#vsTargetName')).toBeFocused();
  await expect(page.locator('#vsTargetName')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#resultsMeta')).toContainText('25%');
  await page.locator('#vsTargetName').fill('flow-target');
  await expect(page.locator('#vsFeedback')).toBeHidden();
  await page.locator('#startVsBtn').click();
  await expect(page.locator('#vsResults')).toBeVisible();
  expect(dialogs).toEqual([]);
});

test('closing a pending comparison discards its late UI update and preserves the selected result tab', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let started = false;
  await page.route('**/api/sa-proxy?**', async route => {
    const endpoint = new URL(route.request().url()).searchParams.get('path');
    if (endpoint.endsWith('/id')) { started = true; await gate; }
    const body = endpoint.endsWith('/id') ? { ouid: 'slow-profile' }
      : endpoint.endsWith('/user/basic') ? { user_name: 'flow-slow' }
      : endpoint.endsWith('/match') ? { match: [] } : {};
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  try {
    await openPrevious(page);
    await page.locator('[data-result-tab="analysis"]').click();
    await page.locator('#compareBtn').click();
    await page.locator('#vsTargetName').fill('flow-slow');
    await page.locator('#startVsBtn').click();
    await expect.poll(() => started).toBe(true);
    await expect(page.locator('#vsTargetName')).toBeDisabled();
    await page.locator('#closeVsModalBtn').click();
    await expect(page.locator('#vsModal')).toBeHidden();
    await expect(page.locator('[data-result-tab="analysis"]')).toHaveAttribute('aria-selected', 'true');
    await compare(page);
    release();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('sa_cache_v2_public:flow-slow'))).not.toBe(null);
    await expect(page.locator('#vsResults')).toContainText('flow-target');
    await expect(page.locator('#vsResults')).not.toContainText('flow-slow');
    await page.locator('[data-exit-vs]').click();
    await expect(page.locator('[data-result-tab="analysis"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#resultsMeta')).toContainText('25%');
  } finally { release(); }
});
