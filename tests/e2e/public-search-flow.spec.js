import { test, expect } from '@playwright/test';
import { createDrawDetail } from '../fixtures/sa-draw-match.js';
import { MatchRecord } from '../../src/domains/stats/sudden-attack/domain/match.js';

const sample = new MatchRecord(createDrawDetail(), '퀵매치 클랜전', 'Subject', { names: [], ouids: [] }, { ouid: 'local-subject', kill: 16, death: 13, result: '3' });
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

async function compare(page, target = 'flow-target') {
  await page.locator('#compareBtn').click();
  await page.locator('#vsTargetName').fill(target);
  await page.locator('#startVsBtn').click();
  await expect(page.locator('#vsResults')).toBeVisible();
  await expect(page.locator('#vsModal')).toBeHidden();
  await expect(page.locator('#compareBtn')).toBeEnabled();
}

for (const width of [390, 1280]) {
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
