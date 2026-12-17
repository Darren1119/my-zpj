const {test,expect} = require('@playwright/test');

const features = ['signal-ai-team','harness','metrics','evals'];
const all = [...features.slice(0,2), 'signal-agents', ...features.slice(2),
  'signal-audit','signal-reliability','signal-reuse','signal-discipline','signal-agent'];
const destinations = links => links.evaluateAll(items => items.map(link => link.hash.split('/')[1]));

test('work folders exclude editorial links and are usable by keyboard', async ({page}) => {
  await page.goto('/');
  const folders = page.locator('#work .fd-open');
  await expect(folders).toHaveCount(2);
  await expect(folders.first()).toHaveAccessibleName('AI 作品 3');
  await expect(folders.last()).toHaveAccessibleName('复杂 B 端产品 5+');
  const cover = page.locator('.st-card[data-pos="0"]');
  await folders.first().press('Enter');
  for (const key of ['paige','resource-workshop','island']) {
    await expect(cover).toHaveAttribute('href','#project/'+key);
    await cover.locator('img').evaluate(i => i.decode());
    if (key!=='island') await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Escape');
  await expect(folders.first()).toBeFocused();
  await folders.last().click();
  const links = await destinations(page.locator('#stageTrack a[href^="#project/"]'));
  expect(links).toEqual(['onvideo','babi','kslive','material','videocloud']);
  await expect(page.locator('#stageTrack a[target="_blank"]')).toHaveAttribute('href',/^https:\/\/www.yuque.com/);
});

test.describe('writing before the detail scripts arrive', () => {
  test.use({ javaScriptEnabled: false });
  test('initial list matches the selected articles and shows the total', async ({page}) => {
    await page.goto('/');
    const allLinks = page.locator('#writingList a');
    await expect(page.locator('#writingList a:visible')).toHaveCount(features.length);
    await expect(page.locator('#writingList a:visible:not([data-featured])')).toHaveCount(0);
    await expect(page.locator('#writingList h3:visible')).toHaveCount(0);
    await expect(page.locator('#writingToggle')).toHaveAccessibleName('查看全部 ' + await allLinks.count() + ' 篇');
  });
});

test('writing shows four highlights or ten articles in three groups and retains context', async ({page}) => {
  await page.goto('/#work');
  await page.locator('nav a[href="#writing"]').click();
  await expect(page).toHaveURL(/#writing$/);
  const list=page.locator('#writingList .writing-link:visible');
  const button=page.locator('#writingToggle');
  expect(await destinations(list)).toEqual(features);
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded','true');
  expect(await destinations(list)).toEqual(all);
  expect(await page.locator('#writingList h3:visible').allTextContents()).toEqual(['AI 与设计','研究与实验','开发手记']);
  const last=list.last();
  const article=await last.textContent();
  await last.evaluate(el => el.addEventListener('click', () => {
    window.articleLinkTop = el.getBoundingClientRect().top;
  }, { once:true, capture:true }));
  await last.click();
  const pos=await page.evaluate(() => window.articleLinkTop);
  await expect(page.locator('#detail-content h1')).toHaveText(article);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.locator('#detailBack').click();
  await expect(page).toHaveURL(/#writing$/);
  await expect(list).toHaveCount(10);
  await expect(last).toBeFocused();
  await expect.poll(()=>last.evaluate(el=>el.getBoundingClientRect().top)).toBeCloseTo(pos,0);
  await page.locator('#langBtn').click();
  await expect(button).toHaveAccessibleName('Show highlights');
  expect(await destinations(list)).toEqual(all);
  await expect(last).not.toHaveText(article);
  await page.reload();
  await expect(list).toHaveCount(10);
  await button.click();
  await expect(button).toHaveAccessibleName('All 10 articles');
  expect(await destinations(list)).toEqual(features);
});

test('non-featured deep links return to the full writing index', async ({page}) => {
  await page.goto('/#project/signal-agents');
  await expect(page.locator('#detailBack')).toHaveText('← 返回写作');
  await page.locator('#detailBack').click();
  await expect(page).toHaveURL(/#writing$/);
  await expect(page.locator('#writingList a:visible')).toHaveCount(10);
  await expect(page.locator('#writing')).toBeFocused();
});

test('all reading links resolve, former covers are retained, and language changes update titles', async ({page}) => {
  await page.goto('/#writing');
  await page.locator('#writingToggle').click();
  for (const key of all) {
    const link=page.locator('#writingList a[href="#project/'+key+'"]');
    const title=await link.textContent();
    await link.click();
    await expect(page.locator('#detail-content h1')).toHaveText(title);
    if (['harness','metrics','evals'].includes(key)) {
      await page.locator('#detail-content .detail-hero img').evaluate(img=>img.decode());
    }
    await page.goBack();
    await expect(link).toBeVisible();
  }
});

test('Paige links to three articles, keeping previous reading position on return', async ({page}) => {
  await page.goto('/#project/paige');
  const related=page.locator('#detail-content .further-reading a');
  expect(await destinations(related)).toEqual(['metrics','evals','signal-agent']);
  await page.locator('#langBtn').click();
  await expect(page.locator('.further-reading h2')).toHaveText('Further reading');
  await expect(page.locator('#detail-content a[href="#project/metrics"]')).toHaveCount(1);
  await expect(page.locator('#detail-content a[href="#project/evals"]')).toHaveCount(1);
  const last=related.last();
  await last.scrollIntoViewIfNeeded();
  const title=await last.textContent();
  await last.click();
  await expect(page.locator('#detail-content h1')).toHaveText(title);
  await page.locator('#detailBack').click();
  await expect(page).toHaveURL(/#project\/paige$/);
  await expect(last).toBeInViewport();
});

test('each life link opens the correct photo section and restores the trigger', async ({page}) => {
  await page.goto('/');
  const links=page.locator('.life-link');
  await expect(links).toHaveCount(4);
  for (const index of [2,0,3,1]) {
    const link=links.nth(index);
    await link.click();
    const title=page.locator('#album .al-sec h3').nth(index);
    await expect(title).toHaveText(await link.textContent());
    await expect(title).toBeInViewport();
    const photo=page.locator('#album .al-sec').nth(index).locator('button').first();
    await photo.click();
    await expect(page.locator('#stage')).toBeVisible();
    await page.locator('#stageClose').click();
    await expect(photo).toBeFocused();
    await page.locator('#albumClose').click();
    await expect(link).toBeFocused();
  }
});

test('short phone screens and landscape keep both folders and navigation reachable in either language', async ({page}) => {
  await page.goto('/');
  for(const [width,height] of [[320,568],[375,812],[844,390],[768,1024],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height});
    for (let i=0; i<2; i++) {
      const ok=await page.evaluate(()=>{
        const nav=[...document.querySelectorAll('.mh-navright a, #langBtn, .nav-logo')];
        const [a,b]=document.querySelectorAll('#work .fd-open');
        return document.documentElement.scrollWidth<=innerWidth+1 && a.offsetTop===b.offsetTop &&
          nav.every(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
      });
      expect(ok, width+'px '+i).toBe(true);
      await page.locator('#langBtn').click();
    }
  }
});
