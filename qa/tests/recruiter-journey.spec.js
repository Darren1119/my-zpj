const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.__errors = errors;
});
test.afterEach(async ({ page }) => {
  expect(page.__errors, 'No uncaught JavaScript exceptions').toEqual([]);
});

async function openResource(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'AI 作品 3', exact: true }).click();
  await page.locator('#stageNext').click();
  await expect(page.locator('#stagePosition')).toHaveText('2 / 3');
  await page.locator('#stageTrack a[data-pos="0"]').click();
  await expect(page).toHaveURL(/#project\/resource-workshop$/);
}

// Exercise the embedding lifecycle without requiring WebGL on the test machine.
async function stubIsland(page) {
  const requests = [];
  await page.route('**/assets/island/index.html', route => {
    requests.push(route.request().url());
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><input aria-label="Scene state">
        <script>parent.postMessage({ type: 'island:ready' }, location.origin)</script>`
    });
  });
  return requests;
}

async function previewIsland(page) {
  await page.getByRole('button', { name:'AI 作品' }).click();
  await expect(page.locator('#stageCap a')).toHaveAttribute('href', '#project/paige');
  await page.locator('#stageNext').click();
  await expect(page.locator('#stageCap a')).toHaveAttribute('href', '#project/resource-workshop');
  await page.locator('#stageNext').click();
  await expect(page.locator('#stageCap a')).toHaveAttribute('href', '#project/island');
}

async function expectIslandIntro(page) {
  await expect(page).toHaveURL(/#project\/island$/);
  await expect(page.locator('.island-essay h1')).toHaveText('造物岛');
  await expect(page.locator('.island-chapter-link a')).toHaveAttribute('href', '#project/island/island-structure');
  await expect(page.getByRole('link', { name: /进入小岛/ })).toHaveAttribute('href', '#project/island/explore');
  await expect(page.getByRole('link', { name: /30 秒漫游/ })).toHaveAttribute('href', '#project/island/tour');
  await expect(page.locator('#detail-content iframe')).toHaveCount(0);
}

test('island introduction defers the scene, preserves it across languages and returns to the original island card', async ({ page }) => {
  const requests = await stubIsland(page);
  const card = page.locator('#stageTrack a[data-pos="0"]');
  const island = page.locator('#detail-content iframe[src="assets/island/index.html"]');
  await page.goto('/');
  await expect(page.locator('iframe')).toHaveCount(0);
  await previewIsland(page);
  await expect(page.locator('#stagePosition')).toHaveText('3 / 3');
  await expect(card).toHaveAttribute('href', '#project/island');
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(requests).toHaveLength(0);

  await card.click();
  await expectIslandIntro(page);
  expect(requests).toHaveLength(0);
  await page.getByRole('link', { name: /进入小岛/ }).click();
  await expect(page).toHaveURL(/#project\/island\/explore$/);
  await expect(island).toBeVisible();
  await expect(page.locator('#detailBack')).toHaveText('← 设计思路');
  const state = island.contentFrame().getByRole('textbox', { name: 'Scene state' });
  await state.fill('harbor');
  await page.locator('#langBtn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(state).toHaveValue('harbor');
  await page.locator('#langBtn').click();
  await expect(state).toHaveValue('harbor');
  expect(requests).toHaveLength(1);

  await page.locator('#detailBack').click();
  await expectIslandIntro(page);
  expect(requests).toHaveLength(1);
  await page.locator('#detailBack').click();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.locator('#stagePosition')).toHaveText('3 / 3');
  await expect(card).toHaveAttribute('href', '#project/island');
  await expect(card).toBeFocused();
});

test('island tour waits for a ready scene and starts exactly once', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/island/index.html', route => {
    requests++;
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><output>0</output><script>
        const count = document.querySelector('output');
        addEventListener('message', event => {
          if (event.source === parent && event.data?.type === 'island:tour') {
            count.value = String(Number(count.value) + 1);
          }
        });
      </script>`
    });
  });
  await page.goto('/#project/island');
  await expectIslandIntro(page);
  expect(requests).toBe(0);
  await page.getByRole('link', { name: /30 秒漫游/ }).click();
  await expect(page).toHaveURL(/#project\/island\/tour$/);
  const count = page.frameLocator('#detail-content iframe').locator('output');
  await expect(count).toHaveText('0');
  // Explicitly release the loading state. Repeated ready events must not restart a running tour.
  await count.evaluate(() => {
    parent.postMessage({type:'island:ready'}, location.origin);
    parent.postMessage({type:'island:ready'}, location.origin);
  });
  await expect(count).toHaveText('1');
  await page.locator('#langBtn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(count).toHaveText('1');
  expect(requests).toBe(1);
  await page.locator('#detailBack').click();
  await expect(page).toHaveURL(/#project\/island$/);
  await expect(page.locator('#detail-content iframe')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('#langBtn').click();
  await expectIslandIntro(page);
});

test('return from a zoomed project restores its folder and leaves no stale dialog', async ({ page }) => {
  await openResource(page);
  await page.reload();
  await page.locator('#detail-content a[data-team-ai-zoom]').first().click();
  await expect(page.locator('#teamAiZoom')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#stagePosition')).toHaveText('2 / 3');
  await expect(page.locator('#teamAiZoom')).not.toBeVisible();
  await page.locator('#stageClose').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'AI 作品 3', exact: true })).toBeFocused();
});

test('language round trip remembers expanded content and reading position', async ({ page }) => {
  await page.goto('/#project/paige');
  await page.locator('.detail-toc-inline > summary').click();
  await page.locator('.detail-toc-inline > summary').scrollIntoViewIfNeeded();
  const original = await page.locator('.detail-toc-inline').evaluate(el => el.getBoundingClientRect().top);
  await page.locator('#langBtn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
  await page.locator('#langBtn').click();
  await expect(page.locator('.detail-toc-inline')).toHaveAttribute('open', '');
  await expect.poll(async () => Math.abs(await page.locator('.detail-toc-inline').evaluate(el => el.getBoundingClientRect().top) - original)).toBeLessThan(4);
});

test('related article back restores the previous article rather than home', async ({ page }) => {
  await page.goto('/#project/paige');
  const link = page.locator('.further-reading').getByRole('link', { name: /0 产出也会骗过指标/ });
  // A click may scroll the link again after scrollIntoViewIfNeeded.
  // Compare the actual point of departure with the same link on return.
  await link.evaluate(el => el.addEventListener('click', () => {
    window.metricsLinkTop = el.getBoundingClientRect().top;
  }, { once:true, capture:true }));
  await link.click();
  const before = await page.evaluate(() => window.metricsLinkTop);
  expect(before).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#project\/metrics$/);
  await page.locator('#detailBack').click();
  await expect(page).toHaveURL(/#project\/paige$/);
  await expect.poll(async () => Math.abs(await link.evaluate(el => el.getBoundingClientRect().top) - before)).toBeLessThan(4);
});

test('a returning English reader can manually copy WeChat when clipboard access is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw new Error('Clipboard blocked by browser'); } }
    });
  });
  await page.goto('/');
  await page.locator('#langBtn').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const trigger = page.locator('#page-home button.mh-quick-link');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Copy manually' });
  await expect(dialog.getByText('Automatic copying is unavailable. Copy the text below.')).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Text to copy' })).toHaveValue('opposite_way');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('related links support a modified click and a real new tab', async ({ page, context }) => {
  await page.goto('/#project/paige');
  const link = page.locator('.further-reading').getByRole('link', { name: /0 产出也会骗过指标/ });
  await expect(link).toHaveAttribute('href', '#project/metrics');
  const newTabPromise = context.waitForEvent('page');
  await link.click({ modifiers: ['ControlOrMeta'] });
  const newTab = await newTabPromise;
  await expect(newTab).toHaveURL(/#project\/metrics$/);
  await expect(newTab.locator('#page-detail')).toHaveClass(/active/);
  await expect(page).toHaveURL(/#project\/paige$/);
  await newTab.close();
});

test('fresh deep links and reloads have a safe return to work', async ({ page }) => {
  await page.goto('/#project/resource-workshop');
  await page.reload();
  await expect(page.locator('#detailBack')).toHaveText('← 返回作品');
  await page.locator('#detailBack').click();
  await expect(page.locator('#page-home')).toHaveClass(/active/);
  await expect(page.locator('#work')).toBeInViewport();
  await expect(page.locator('#work')).toBeFocused();
});

test('project entry works on the first click when separate JS requests are unavailable', async ({ page }) => {
  const scenes = await stubIsland(page);
  const requests = [];
  await page.route('**/assets/*.js', route => { requests.push(route.request().url()); return route.abort(); });
  await page.goto('/');
  await previewIsland(page);
  await expect(page.locator('#stage')).toBeVisible();
  await page.locator('#stageTrack a[data-pos="0"]').click();
  await expect(page.locator('#page-detail')).toHaveClass(/active/);
  await expectIslandIntro(page);
  expect(scenes).toHaveLength(0);
  expect(requests, 'Critical behavior no longer depends on secondary JS downloads').toEqual([]);
});

test('Paige starts with compressed posters and does not download video before play', async ({ page }) => {
  const mediaRequests = [], unrelatedImages = [], originalPosters = [];
  page.on('request', request => {
    if (/\.mp4(?:\?|$)/.test(request.url())) mediaRequests.push(request.url());
    if (request.url().includes('/optimized/images/human/')) unrelatedImages.push(request.url());
    if (/\/videos\/paige\/.*\.png/.test(request.url())) originalPosters.push(request.url());
  });
  await page.goto('/#project/paige');
  const videos = page.locator('#detail-content video');
  await expect(videos).toHaveCount(1);
  for (const video of await videos.all()) {
    await expect(video).toHaveAttribute('poster', /\/optimized\/.*\.webp$/);
    await expect(video).toHaveAttribute('preload', 'none');
    const box = await video.boundingBox();
    expect(Math.abs(box.width / box.height - 16/9), 'Poster keeps the original video aspect ratio').toBeLessThan(.02);
  }
  await videos.first().scrollIntoViewIfNeeded();
  await expect(videos.first()).not.toHaveAttribute('src');
  expect(mediaRequests).toEqual([]);
  expect(unrelatedImages, 'Direct project entry must not fetch hidden homepage photos').toEqual([]);
  expect(originalPosters, 'No temporary original PNG poster requests').toEqual([]);
  // Verify deferred media is still reachable and usable when playback is requested.
  await page.locator('.detail-video-start').first().click();
  await expect.poll(() => videos.first().evaluate(v => v.readyState), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  expect(mediaRequests.length).toBeGreaterThan(0);
  await page.getByRole('link', { name: '谢松伦', exact: true }).click();
  await expect(page.locator('#page-home')).toHaveClass(/active/);
  await expect.poll(() => videos.first().evaluate(v => v.paused)).toBe(true);
});

test('keyboard preview closes with Escape and pages fit their viewport', async ({ page }) => {
  await page.goto('/');
  const folder = page.getByRole('button', { name: 'AI 作品 3', exact: true });
  await folder.press('Enter');
  await expect(page.locator('#stage')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#stage')).not.toBeVisible();
  await expect(folder).toBeFocused();
  for (const hash of ['home', 'project/paige', 'project/resource-workshop']) {
    await page.goto('/#' + hash);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test('phone and tablet enlarge case images and keep Close reachable after panning', async ({ page }) => {
  const dialog = page.locator('#teamAiZoom');
  const viewer = dialog.locator('.zoom-viewport');
  const close = dialog.getByRole('button');
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [id, index] of [['paige', 3], ['resource-workshop', 8]]) {
      await page.goto('/#project/' + id);
      const link = page.locator('.case-figure a').nth(index);
      const inline = await link.locator('img').boundingBox();
      await link.click();
      const image = viewer.locator('img');
      await image.evaluate(img => img.decode());
      expect((await image.boundingBox()).width).toBeGreaterThan(inline.width);
      expect(await viewer.evaluate(el => el.scrollLeft)).toBe(0);
      await viewer.evaluate(el => el.scrollTo(el.scrollWidth, el.scrollHeight));
      await expect.poll(() => viewer.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
      expect(await close.evaluate(btn => {
        const rect = btn.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === btn;
      })).toBe(true);
      await close.click();
      await expect(dialog).not.toBeVisible();
      await expect(link).toBeFocused();
    }
  }
});

async function expectChapter(page, id) {
  const heading = page.locator('#detail-content h2[id="' + id + '"]');
  await expect(heading).toBeFocused();
  await expect.poll(() => heading.evaluate(el => Math.abs(el.getBoundingClientRect().top - 84))).toBeLessThan(4);
}

test('a contents link can be shared, opened in a new tab and reloaded without losing its chapter', async ({ page, context }) => {
  await openResource(page);
  await page.locator('.detail-toc-inline > summary').click();
  const chapter = 'resource-workshop-20261104-03';
  const link = page.locator('.detail-toc-inline a').nth(2);
  await expect(link).toHaveAttribute('href', '#project/resource-workshop/' + chapter);
  const popup = context.waitForEvent('page');
  await link.click({ modifiers: ['ControlOrMeta'] });
  const shared = await popup;
  await expectChapter(shared, chapter);
  await shared.reload();
  await expectChapter(shared, chapter);
  await shared.close();
  await expect(page).toHaveURL(/#project\/resource-workshop$/);
  await link.click();
  await expect(page).toHaveURL(new RegExp('/' + chapter + '$'));
  await expectChapter(page, chapter);
  await page.locator('#detailBack').click();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#stagePosition')).toHaveText('2 / 3');
});

test('previously copied chapter IDs work in either language', async ({ page }) => {
  await page.goto('/#paige-20261104-03');
  await expectChapter(page, 'paige-20261104-03');
  await page.goto('/#mx-en-02');
  await expect(page).toHaveURL(/#project\/metrics\/mx-02$/);
  await expectChapter(page, 'mx-02');
  await page.locator('#langBtn').click();
  await expectChapter(page, 'mx-en-02');
  await page.reload();
  await expectChapter(page, 'mx-en-02');
  await page.goto('/#flowsec-2');
  await expect(page).toHaveURL(/#project\/babi\/flowsec-2$/);
  await expectChapter(page, 'flowsec-2');
});

test('retired and invalid project URLs land on the work list', async ({ page }) => {
  for (const hash of ['next', 'project/missing', 'project/constructor', 'project/__proto__', 'project/%E0%A4']) {
    await page.goto('/#' + hash);
    await expect(page).toHaveURL(/#work$/);
    await expect(page.locator('#page-home')).toHaveClass(/active/);
    await expect(page.locator('#work')).toBeInViewport();
    await expect(page.locator('#work')).toBeFocused();
  }
});

test('island caption opens the introduction and a failed scene can be retried', async ({ page }) => {
  let attempts = 0;
  await page.route('**/assets/island/index.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script>parent.postMessage({type:'island:${++attempts === 1 ? 'error' : 'ready'}'}, location.origin)</script>`,
  }));
  await page.goto('/#work');
  await previewIsland(page);
  await page.getByRole('link', { name:/设计思路与体验/ }).click();
  await expectIslandIntro(page);
  expect(attempts).toBe(0);
  await page.getByRole('link', { name:/进入小岛/ }).click();
  await expect(page).toHaveURL(/#project\/island\/explore$/);
  await page.getByRole('button', { name:'重新加载' }).click();
  await expect(page.getByRole('button', { name:'30 秒漫游' })).toBeEnabled();
  expect(attempts).toBe(2);
  await page.goBack();
  await expectIslandIntro(page);
  await page.goBack();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#stagePosition')).toHaveText('3 / 3');
});

test('old island notes links open the new first chapter', async ({ page }) => {
  await page.goto('/#project/island/island-search');
  await expect(page).toHaveURL(/#project\/island\/island-structure$/);
  await expect(page.locator('#island-structure')).toBeFocused();
  await expect(page.locator('#island-structure')).toBeInViewport();
});

test('island case study keeps the selected terrain view across languages without loading 3D', async ({ page }) => {
  await page.goto('/#project/island');
  const reading = page.locator('.island-reading');
  async function expectChapters() {
    const ids = ['island-structure', 'island-terrain', 'island-landmarks', 'island-camera', 'island-review'];
    const language = await page.locator('html').getAttribute('lang');
    await expect(page.locator('.island-essay h1')).toHaveText(language === 'en' ? 'Makers’ Island' : '造物岛');
    const headings = reading.locator('section h2');
    const links = reading.locator('#detailToc a');
    await expect(headings).toHaveCount(ids.length);
    expect(await headings.evaluateAll(nodes => nodes.map(h => h.id))).toEqual(ids);
    expect(await links.evaluateAll(nodes => nodes.map(a => a.hash))).toEqual(ids.map(id => '#project/island/' + id));
    const numbers = ['01', '02', '03', '04', '05'];
    await expect(headings.locator('span')).toHaveText(numbers);
    await expect(links.locator('span')).toHaveText(numbers);
    await expect(page.locator('.island-essay :is(h1,h2,#detailToc a)').filter({ hasText: /[？?]/ })).toHaveCount(0);
    await expect(page.locator('.island-drawing img')).toHaveAttribute('src', 'assets/island/harbor.svg');
    await expect(reading.locator('.island-windows')).toHaveCount(1);
    await expect(reading.locator('.island-comparison')).toHaveCount(3);
    await expect(reading.locator('.island-results')).toHaveCount(0);
  }
  await expectChapters();
  await expect(page.locator('#detail-content iframe')).toHaveCount(0);
  await page.locator('.island-chapter-link a').click();
  await expect(page).toHaveURL(/#project\/island\/island-structure$/);
  await expect(reading.locator('#island-structure')).toBeInViewport();

  const terrain = 'a[data-target="island-terrain"]';
  const tocLink = page.locator('#detailToc ' + terrain);
  if (await tocLink.isVisible()) {
    await tocLink.click();
  } else {
    const summary = page.locator('.detail-toc-inline:not([open]) > summary');
    if (await summary.isVisible()) await summary.click();
    await page.locator('.detail-toc-inline ' + terrain).click();
  }
  await expect(page).toHaveURL(/#project\/island\/island-terrain$/);
  await expect(reading.locator('#island-terrain')).toBeInViewport();

  const comparison = reading.locator('.island-comparison[data-study="island-terrain"]');
  const choices = comparison.locator('button[aria-pressed]');
  await expect(choices).toHaveCount(3);
  await expect(choices.last()).toHaveAttribute('aria-pressed', 'true');
  for (const file of ['ridge', 'iris-open', 'cable']) {
    await expect(reading.locator('.island-comparison img[src$="/' + file + '-1200.webp"]')).toHaveCount(1);
  }
  await choices.first().click();
  async function expectFirstSketch() {
    await expect(choices.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(comparison.locator('button[aria-pressed="true"]')).toHaveCount(1);
    await expect(comparison.locator('img')).toHaveAttribute('src', /rock-1200\.webp$/);
    await expect(page.locator('#detail-content iframe')).toHaveCount(0);
  }
  await expectFirstSketch();
  await page.locator('#langBtn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectChapters();
  await expectFirstSketch();
  await expect(page.locator('.island-end a[href="#project/island/explore"]')).toBeVisible();
});
