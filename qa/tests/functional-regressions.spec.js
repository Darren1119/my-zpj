const { test, expect } = require('@playwright/test');

// The existing iframe stub covers the parent but cannot catch failures in
// the actual scene's postMessage sender. Run this on a machine with WebGL.
if (process.env.PORTFOLIO_REAL_3D === '1') {
  test.describe('real island', () => {
    test.use({ reducedMotion: 'no-preference' });
    test('the actual scene becomes interactive and can exit its tour', async ({ page }) => {
      test.slow();
      await page.goto('/#project/island/tour');
      await expect(page.locator('iframe:not([inert])')).toBeVisible({ timeout: 52000 });
      await page.frameLocator('iframe').getByRole('button', { name: '退出展示' }).click();
      await expect(page.locator('.island-tour')).toBeVisible();
      await expect(page.locator('.island-tour')).toBeEnabled();
    });
  });
}

test('the caption opens the selected project and Back restores the preview', async ({ page }) => {
  await page.goto('/#work');
  await page.locator('.fd-open').first().click();
  await page.locator('#stageNext').click();
  const cover = page.locator('#stageTrack a[data-pos="0"]');
  const destination = await cover.getAttribute('href');
  const link = page.locator('#stageCap a');
  await expect(link).toHaveAttribute('href', destination);
  await link.click();
  await expect(page.locator('#page-detail')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(destination);
  await page.locator('#detailBack').click();
  await expect(link).toBeVisible();
  await expect(cover).toHaveAttribute('href', destination);
});

test('short screens leave room for wrapped captions and controls', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/#work');
  await page.locator('.fd-open').first().click();
  await page.locator('#stageNext').click();
  await expect(page.locator('#stagePosition')).toHaveText('2 / 3');
  await expect.poll(() => page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const caption = rect('#stageCap');
    return rect('.st-card[data-pos="0"]').bottom <= caption.top + 1 &&
      caption.bottom <= rect('#stageNext').top && rect('#stageNext').bottom <= innerHeight;
  })).toBe(true);
});

test('section links survive refresh and the name returns to the top even on #home', async ({ page }) => {
  await page.goto('/#work');
  await page.locator('.mh-navright a[href="#about"]').click();
  await expect(page).toHaveURL(/#about$/);
  await expect(page.locator('#about')).toBeFocused();
  await page.reload();
  await expect(page.locator('#about')).toBeInViewport();
  await expect.poll(() => page.locator('#about').evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(155);
  const logo = page.locator('.nav-logo');
  await logo.click();
  await expect(page).toHaveURL(/#home$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await logo.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
});

test('switching back to Chinese restores both the heading and the share URL', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#project/paige');
  async function choose(index) {
    const contents = page.locator('.detail-toc-inline');
    if (await contents.getAttribute('open') === null) await contents.locator('summary').click();
    const link = contents.locator('a').nth(index);
    const hash = await link.getAttribute('href');
    await link.click();
    return hash;
  }
  const chinese = await choose(1);
  await page.locator('#langBtn').click();
  expect(await choose(4)).not.toBe(chinese);
  await page.locator('#langBtn').click();
  expect(new URL(page.url()).hash).toBe(chinese);
  const heading = page.locator('#detail-content #' + chinese.split('/').pop());
  await expect(heading).toBeInViewport();
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
});

test('the sidebar tracks the selected chapter even at the end of the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#project/metrics');
  const items = page.locator('#detailToc a');
  for (const link of [items.last(), items.nth(-2), items.last()]) {
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('#detailToc a.active')).toHaveAttribute('href', await link.getAttribute('href'));
  }
});

test('the image viewer isolates scrolling and restores the trigger', async ({ page }) => {
  await page.goto('/#project/resource-workshop');
  const link = page.locator('a[data-team-ai-zoom]').first();
  await link.click();
  const dialog = page.locator('#teamAiZoom');
  await dialog.locator('img').evaluate(img => img.decode());
  const top = await page.evaluate(() => scrollY);
  await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');
  await expect(page.locator('body')).toHaveCSS('overflow-y', 'hidden');
  await dialog.getByRole('button', { name: /关闭/ }).click();
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(top, 0);
});

test('a failed original has a working retry and does not affect the next photo', async ({ page }) => {
  await page.goto('/#project/resource-workshop');
  const photos = page.locator('a[data-team-ai-zoom]');
  const original = await photos.first().evaluate(a => a.href);
  await page.route(original, route => route.abort('failed'), { times: 1 });
  await photos.first().click();
  const dialog = page.locator('#teamAiZoom');
  const retry = dialog.getByRole('button', { name: '重试' });
  await expect(retry).toBeVisible();
  await retry.click();
  const decodedSource = () => dialog.locator('img').evaluate(img => img.naturalWidth ? img.currentSrc : '');
  await expect.poll(decodedSource).toBe(original);
  await expect(retry).toBeHidden();
  await dialog.getByRole('button', { name: /关闭/ }).click();
  await photos.nth(1).click();
  await expect.poll(decodedSource).toBe(await photos.nth(1).evaluate(a => a.href));
  await expect(retry).toBeHidden();
});

test('legacy photo cards preserve their frame and Archive links support Enter', async ({ page }) => {
  await page.goto('/#human');
  const photo = page.locator('.camp-panel.on .camp-photo img').first();
  await expect(photo).toBeVisible();
  expect(await photo.evaluate(img => img.clientWidth / img.clientHeight)).toBeCloseTo(4/3, 1);
  await page.goto('/#archive');
  const cards = page.locator('#page-archive .project-card');
  expect(await cards.evaluateAll(links => links.every(a => a.tabIndex === 0 && a.hash.startsWith('#project/')))).toBe(true);
  const first = cards.first();
  const href = await first.getAttribute('href');
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#page-detail')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(href);
});
