// Local fixture only. No production API, analytics, Firebase or extra telemetry.
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { startLocalServer } from '../tests/e2e/local-server.mjs';
import { createDrawDetail } from '../tests/fixtures/sa-draw-match.js';

const label = process.argv[2] || 'current';
if (!/^[a-z0-9-]+$/.test(label)) throw new Error('Use a simple lowercase report label');
const origin = 'http://127.0.0.1:4173';
const output = path.resolve('test-results/public-search-performance');
await fs.mkdir(output, { recursive: true });
const rows = Array.from({ length: 40 }, (_, index) => ({
  match_id: `local-perf-${index}`, match_type: '랭크전 솔로', match_mode: '폭파미션',
  date_match: new Date(Date.UTC(2026, 10, 24, 12) - index * 3600000).toISOString(),
  match_result: '3', kill: 16, death: 13, assist: 6,
}));
const probes = {
  '/stats/sudden-attack/application/season-view-builder.js': `
    const originalBuild = buildSeasonViews;
    buildSeasonViews = (...args) => {
      const start = performance.now();
      try { return originalBuild(...args); }
      finally { window.__searchPerf.calculationMs += performance.now() - start; }
    };`,
  '/stats/sudden-attack/ui/runtime/public-search-view.js': `
    const originalCreate = createPublicSearchView;
    createPublicSearchView = options => {
      const view = originalCreate(options), render = view.renderProfile;
      view.renderProfile = (...args) => {
        const start = performance.now();
        try { return render(...args); }
        finally { window.__searchPerf.renderMs += performance.now() - start; }
      };
      return view;
    };`,
};
const stop = await startLocalServer();
const browser = await chromium.launch({ headless: true });
const runs = [];
try {
  for (let iteration = 0; iteration < 3; iteration++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const requests = [], errors = [];
    let activeDetails = 0, maxActiveDetails = 0;
    await context.addInitScript(() => {
      window.__searchPerf = { calculationMs: 0, renderMs: 0 };
      document.addEventListener('click', event => {
        if (!event.target.closest('#searchBtn')) return;
        const entry = window.__searchPerf;
        Object.assign(entry, { start: performance.now(), calculationMs: 0, renderMs: 0, profileMs: null, resultMs: null, resultPaintMs: null });
        const observer = new MutationObserver(() => {
          if (entry.profileMs === null && document.querySelector('#playerProfile [data-player-preview], #playerProfile .nickname')) {
            entry.profileMs = performance.now() - entry.start;
          }
          if (entry.resultMs === null && document.querySelector('#statsSummary .quick-kpi')) {
            entry.resultMs = performance.now() - entry.start;
            requestAnimationFrame(() => requestAnimationFrame(() => { entry.resultPaintMs = performance.now() - entry.start; }));
            observer.disconnect();
          }
        });
        observer.observe(document, { subtree: true, childList: true });
      }, true);
    });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (probes[url.pathname]) {
        const source = await fs.readFile(path.join('public', url.pathname.slice(1)), 'utf8');
        return route.fulfill({ contentType: 'text/javascript', body: source + probes[url.pathname] });
      }
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname !== '/api/sa-proxy') return route.abort();
        const endpoint = url.searchParams.get('path');
        const isDetail = endpoint.endsWith('/match-detail');
        requests.push(endpoint);
        if (isDetail) maxActiveDetails = Math.max(maxActiveDetails, ++activeDetails);
        await new Promise(resolve => setTimeout(resolve, 120));
        let body = {};
        if (endpoint.endsWith('/id')) body = { ouid: 'local-perf-player' };
        else if (endpoint.endsWith('/user/basic')) body = { user_name: 'LocalFixture', character_name: 'LocalFixture', clan_name: 'LocalClan' };
        else if (endpoint.endsWith('/user/rank')) body = { grade: '특무대장', grade_ranking: 100, grade_exp: 100000 };
        else if (endpoint.endsWith('/user/tier')) body = { solo_rank_match_tier: 'GOLD I', party_rank_match_tier: 'MASTER' };
        else if (endpoint.endsWith('/user/recent-info')) body = { recent_win_rate: 50, recent_kill_death_rate: 55 };
        else if (endpoint.endsWith('/match')) body = { match: url.searchParams.get('match_type') === '랭크전 솔로' ? rows : [] };
        else if (isDetail) {
          const row = rows.find(item => item.match_id === url.searchParams.get('match_id'));
          body = { ...createDrawDetail(), ...row };
          body.match_detail[0].user_name = 'LocalFixture';
          body.match_detail[0].ouid = 'local-perf-player';
        }
        if (isDetail) activeDetails--;
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(`${origin}/stats/sudden-attack/`);
    await page.locator('#characterName').fill('LocalFixture');
    await page.locator('#searchBtn').click();
    await page.waitForFunction(() => window.__searchPerf.resultPaintMs > 0);
    const cold = await page.evaluate(() => ({ ...window.__searchPerf }));
    const coldRequests = requests.length;
    await page.waitForFunction(() => !document.getElementById('searchBtn').disabled);
    // Reset UI only; repeat the same name through the existing profile cache.
    await page.locator('#resetSearchBtn').click();
    await page.locator('#characterName').fill('LocalFixture');
    await page.locator('#searchBtn').click();
    await page.waitForFunction(() => window.__searchPerf.resultPaintMs > 0);
    const warm = await page.evaluate(() => ({ ...window.__searchPerf }));
    if (errors.length) throw new Error(errors.join('\n'));
    runs.push({ cold, warm, coldRequests, warmRequests: requests.length - coldRequests, maxActiveDetails });
    await context.close();
  }
} finally {
  await browser.close();
  await stop();
}
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summary = Object.fromEntries(['cold', 'warm'].map(mode => [mode, Object.fromEntries(
  ['profileMs', 'resultMs', 'resultPaintMs', 'calculationMs', 'renderMs'].map(key => [key, Math.round(median(runs.map(run => run[mode][key])))]),
)]));
const report = { label, conditions: { cpuThrottle: 4, viewport: '390x844', apiDelayMs: 120, fixtureMatches: 40, iterations: 3,
  networkThrottle: false, externalServices: 'blocked', note: 'Controlled local fixture; not live API or user performance. DOM observation and two animation frames approximate presentation.' }, summary, runs };
await fs.writeFile(path.join(output, `${label}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ label, summary, requests: runs.map(run => ({ cold: run.coldRequests, warm: run.warmRequests, concurrentDetails: run.maxActiveDetails })) }));
