// Explicit local research only. Never discovers/downloads/uploads original files.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const files = JSON.parse(process.env.REPLAY_AUDIT_FILES || '[]');
if (!files.length || files.length > 10) throw new Error('Set REPLAY_AUDIT_FILES to a JSON array of 1-10 local replay paths');
test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === 'http://127.0.0.1:4173' && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
});

for (const file of files) for (const width of [1280, 390]) {
  test(`original ${path.basename(file)} at ${width}px`, async ({ page }, info) => {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) requests.push(r.url()); });
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.goto('/stats/sudden-attack/replay/');
    const metrics = await page.evaluate(async source => {
      const { mountReplayMapDashboard } = await import('/stats/sudden-attack/replay/ui/replay-map-dashboard.js');
      const root = document.createElement('div'); root.id = 'originalAudit'; document.querySelector('main').prepend(root);
      const start = performance.now();
      window.__originalAudit = mountReplayMapDashboard(root, source, { playerId: String(source.replay_info.replayCharacterSummaryInfo[0].nexonSN) });
      return { mountMs: performance.now() - start };
    }, data);
    const root = page.locator('#originalAudit');
    await expect(root.locator('.tracked-replay-map')).toBeVisible();
    await root.locator('.tracked-replay-grid').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const geometry = await root.evaluate(el => {
      const rect = selector => el.querySelector(selector).getBoundingClientRect().toJSON();
      return { map: rect('.tracked-replay-map'), controls: rect('.playback-controls'), graph: rect('.playback-plot'), records: rect('.spatial-live-records'), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(geometry.overflow).toBe(false);
    expect(geometry.controls.bottom).toBeLessThanOrEqual(width === 1280 ? 720 : 844);
    if (width === 1280) {
      expect(geometry.graph.bottom).toBeLessThanOrEqual(720);
      expect(geometry.records.bottom).toBeLessThanOrEqual(720);
    }
    const seek = root.locator('[data-playback-seek]');
    for (const fraction of [0.7, 0.2, 1, 0]) {
      await seek.evaluate((el, f) => { el.value = String(Number(el.max) * f); el.dispatchEvent(new Event('input', { bubbles: true })); }, fraction);
      if (fraction === 0) {
        await expect(root.locator('[data-playback-clip]')).toHaveAttribute('width', '2');
        await expect(root.locator('[data-playback-round-jump]').last()).toHaveAttribute('data-winner', 'pending');
      }
    }
    await seek.focus(); await page.keyboard.press('ArrowRight');
    await expect(seek).not.toHaveValue('0');
    await root.locator('[data-playback-speed]').selectOption('4');
    await root.locator('[data-playback-action="play"]').click();
    const frameIntervals = await page.evaluate(() => new Promise(resolve => {
      const intervals = []; let previous = performance.now();
      function sample(now) { intervals.push(now - previous); previous = now; if (intervals.length < 60) requestAnimationFrame(sample); else resolve(intervals); }
      requestAnimationFrame(sample);
    }));
    await root.locator('[data-playback-action="play"]').click();
    const pausedAt = await seek.inputValue();
    await page.waitForTimeout(150);
    await expect(seek).toHaveValue(pausedAt);
    metrics.frameIntervalsMs = { median: frameIntervals.sort((a, b) => a - b)[30], max: Math.max(...frameIntervals) };
    // Observer metrics cover this browser/run; they are not a universal FPS promise.
    await page.evaluate(() => window.__originalAudit.dispose());
    await expect(root.locator('[data-spatial-player]')).toHaveCount(0);
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      return (await cdp.send('Runtime.getHeapUsage')).usedSize;
    };
    const afterWarmup = await heap();
    for (let cycle = 0; cycle < 10; cycle++) {
      await page.evaluate(async source => {
        const { mountReplayMapDashboard } = await import('/stats/sudden-attack/replay/ui/replay-map-dashboard.js');
        const dashboard = mountReplayMapDashboard(document.querySelector('#originalAudit'), source,
          { playerId: String(source.replay_info.replayCharacterSummaryInfo[0].nexonSN) });
        dashboard.dispose();
      }, data);
    }
    metrics.disposeCycles = 10;
    metrics.heapBytesAfterGC = { afterWarmup, afterCycles: await heap() };
    await expect(root).toBeEmpty();
    await cdp.detach();
    expect(errors).toEqual([]); expect(requests).toEqual([]);
    const reportPath = info.outputPath('local-metrics.json');
    fs.writeFileSync(reportPath, JSON.stringify({ file: path.basename(file), width, metrics, geometry }, null, 2));
    await info.attach('local-metrics', { path: reportPath, contentType: 'application/json' });
  });
}
