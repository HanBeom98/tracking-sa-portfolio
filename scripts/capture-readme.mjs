import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { startLocalServer } from '../tests/e2e/local-server.mjs';
import { createDrawDetail } from '../tests/fixtures/sa-draw-match.js';
import { MatchRecord } from '../src/domains/stats/sudden-attack/domain/match.js';
import { SaProfileCache } from '../src/domains/stats/sudden-attack/application/sa-profile-cache.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const origin = 'http://127.0.0.1:4173';
const output = 'docs/images';

function profile(nickname, target = false) {
  const matches = Array.from({ length: 40 }, (_, index) => {
    const detail = createDrawDetail();
    detail.match_id = `readme-${target ? 'b' : 'a'}-${index}`;
    detail.match_map = ['산악기지', '올드타운', '제3보급창고'][index % 3];
    detail.date_match = new Date(Date.UTC(2026, 11, 2, 12) - index * 3_600_000).toISOString();
    detail.match_detail.forEach((row, playerIndex) => {
      row.user_name = playerIndex === 0 ? nickname : `샘플 선수 ${playerIndex}`;
      row.kill = playerIndex === 0 ? (target ? 15 : 21) : playerIndex + 6;
      row.death = playerIndex === 0 ? (target ? 15 : 9) : playerIndex + 7;
      row.headshot = playerIndex === 0 ? 5 : 2;
      row.match_result = index % 4 === 0 ? '3' : playerIndex < 6 ? '1' : '2';
    });
    const own = detail.match_detail[0];
    return new MatchRecord(detail, '퀵매치 클랜전', nickname, { names: [], ouids: [] },
      { ouid: `readme-${nickname}`, kill: own.kill, death: own.death, result: own.match_result });
  });
  const view = (rows, previous = false) => {
    const totalKills = rows.reduce((sum, row) => sum + row.kill, 0);
    const totalDeaths = rows.reduce((sum, row) => sum + row.death, 0);
    return { label: previous ? '전체 이전 20경기 · 21~40번째' : '전체 최근 20경기 · 1~20번째', matches: rows,
      stats: { totalMatchesCount: rows.length, totalKills, totalDeaths, totalAssists: 120,
        winRate: 75, kdPercent: Math.round(totalKills / (totalKills + totalDeaths) * 100),
        avgK: totalKills / rows.length, avgD: totalDeaths / rows.length, avgA: 6,
        headshotRate: 24, avgDamage: 2470, mostPlayedMap: '산악기지',
        officialRecentKd: target ? 50 : 70, officialRecentHeadshotRate: 24,
        radar: { combat: target ? 55 : 78, survival: target ? 55 : 80,
          teamwork: 60, precision: 65, victory: 75 },
        playstyleIcon: '🎯', playstyleTitle: '샘플 경기 분석',
        playstyleDescription: '가상 경기로 구성한 문서용 예시입니다.' } };
  };
  const current = view(matches.slice(0, 20));
  return { player: { nickname, ouid: `readme-${nickname}` }, viewContext: 'public',
    stats: current.stats, matches: current.matches,
    seasonViews: { current, previous: view(matches.slice(20), true) } };
}

await mkdir(output, { recursive: true });
const stopServer = await startLocalServer();
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ contentType: 'application/json', body: '[]' });
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/soop-live')) return route.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ status: 'ready', mode: 'page', page: 1, pageCount: 1, broadcasts: [] }) });
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  const cacheKeys = new SaProfileCache(null);
  await context.addInitScript(entries => {
    localStorage.setItem('theme', 'dark');
    for (const { key, data } of entries) localStorage.setItem(key,
      JSON.stringify({ timestamp: Date.now(), data }));
  }, [profile('샘플 A'), profile('샘플 B', true)].map(data => ({
    key: cacheKeys.buildKey(data.player.nickname, 'public'), data,
  })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const save = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${output}/current-${name}.png`, animations: 'disabled' });
    console.log(`Captured current-${name}.png`);
  };
  const frame = async (selector, offset = 180) => {
    await page.locator(selector).first().evaluate((element, offset) => {
      window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top - offset, behavior: 'instant' });
    }, offset);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  await expect(page.locator('[data-home-replay-entry]')).toBeVisible();
  await save('home');

  await page.goto(origin + '/stats/sudden-attack/?n=' + encodeURIComponent('샘플 A'), { waitUntil: 'networkidle' });
  await expect(page.locator('#playerProfile h2.nickname')).toHaveText('샘플 A');
  await page.setViewportSize({ width: 1440, height: 1200 });
  await frame('#playerProfile');
  await save('stats');
  await page.locator('.public-match-row').first().click();
  await page.setViewportSize({ width: 1440, height: 1420 });
  await expect(page.locator('.public-scoreboard').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await frame('.public-scoreboard', 360);
  await save('match');

  await page.locator('#compareBtn').click();
  await page.locator('#vsTargetName').fill('샘플 B');
  await page.locator('#startVsBtn').click();
  await expect(page.locator('#vsResults')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1200 });
  await frame('#resultsMeta');
  await save('vs');

  await page.goto(origin + '/stats/sudden-attack/replay/', { waitUntil: 'networkidle' });
  await page.locator('[data-replay-sample="single"]').click();
  await expect(page.locator('#replayResults')).toBeVisible();
  await page.locator('#replayResults').scrollIntoViewIfNeeded();
  await save('replay');
  await page.locator('.result-nav a[href="#replayPlayback"]').click();
  await page.locator('[data-playback-seek]').evaluate(element => {
    element.value = '210000';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await frame('#replayPlayback', 160);
  await save('replay-flow');

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + '/guides/mygun2/', { waitUntil: 'networkidle' });
  await expect(page.locator('.mg-card')).toHaveCount(12);
  await save('mygun2');
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser?.close();
  await stopServer();
}
