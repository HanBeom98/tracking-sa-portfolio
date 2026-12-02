import { test, expect } from "@playwright/test";

test.beforeEach(async ({ context, baseURL }) => {
  const target = new URL(baseURL);
  if (target.hostname === '127.0.0.1' || target.hostname === 'localhost') {
    await context.route('**/*', route => new URL(route.request().url()).origin === target.origin
      ? route.continue() : route.abort());
  }
});

test("sudden attack public home loads core search UI", async ({ page, baseURL }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto(`${baseURL}/stats/sudden-attack/`, { waitUntil: "domcontentloaded" });

  await expect(page.locator("h1")).toContainText("서든어택 전적 검색", { timeout: 15000 });
  await expect(page.locator("#characterName")).toBeVisible();
  await expect(page.locator("#searchBtn")).toBeVisible();
  await expect(page.locator("#resultsShell")).toBeHidden();

  // Empty public searches defer result components until the user shows intent.
  expect(await page.evaluate(() => Boolean(customElements.get("sa-stats-summary")))).toBe(false);
  expect(await page.evaluate(() => Boolean(customElements.get("sa-player-card")))).toBe(false);
  await page.locator("#characterName").focus();
  await expect.poll(() => page.evaluate(() => Boolean(customElements.get("sa-stats-summary"))))
    .toBe(true);
  await expect.poll(() => page.evaluate(() => Boolean(customElements.get("sa-player-card"))))
    .toBe(true);
  expect(pageErrors).toEqual([]);
});

test("sudden attack league hub loads league controls", async ({ page, baseURL }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto(`${baseURL}/stats/sudden-attack/league/`, { waitUntil: "domcontentloaded" });

  await expect(page.locator("h1")).toContainText("서든어택 리그 허브", { timeout: 15000 });
  await expect(page.locator("#characterName")).toBeVisible();
  await expect(page.locator("#searchBtn")).toBeVisible();
  await expect(page.locator("#applyCrewBtn")).toBeVisible();
  // This read-only smoke checks the hub contract, not live ranking availability.
  await expect(page.getByRole('link', { name: '현재 리그 보기', exact: true }))
    .toHaveAttribute('href', '#crewRanking');
  await expect(page.locator("#crewRanking")).toBeAttached();

  const summaryDefined = await page.evaluate(() => Boolean(window.customElements.get("sa-stats-summary")));
  const playerCardDefined = await page.evaluate(() => Boolean(window.customElements.get("sa-player-card")));
  expect(summaryDefined).toBe(true);
  expect(playerCardDefined).toBe(true);
  expect(pageErrors).toEqual([]);
});
