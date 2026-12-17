/* The project page owns navigation. Only the separate document creates a WebGL context. */
const portfolioIsland = (() => {
  let session;
  const url = 'assets/island/index.html';
  const expand = '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>';
  const shrink = '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>';
  function designNotes(en) {
    const t = pair => pair[en ? 1 : 0];
    const toc = islandNotes.map(({id, topic}, i) =>
      `<li><a href="#project/island/${id}" data-target="${id}"><span>0${i+1}</span>${t(topic)}</a></li>`).join('');
    const body = islandNotes.map(({id, title, blocks}, index) => {
      const paragraphs = blocks.map(block => {
        if (Array.isArray(block)) return `<p>${t(block)}</p>`;
        if (block.example === 'windows') return `
          <figure class="island-windows">
            ${[[en?'Ferry Routes':'渡轮航线',13],[en?'Wayfinding':'导视系统',11]].map(([team,count])=>
              `<div><span>${team}</span><span aria-hidden="true">${'<i></i>'.repeat(count)}</span><span>${count} ${en?'people':'人'}</span></div>`).join('')}
            <figcaption>${en ? 'The 24 lit windows represent the members of the two subgroups.' : '港口双塔的灯光示意。每扇亮窗对应小组里的一位同事。'}</figcaption>
          </figure>`;
        const selected = history.state?.islandViews?.[id] ?? (block.images.length - 1);
        const [file,,caption] = block.images[selected];
        return `
          <figure class="island-comparison" data-study="${id}">
            <div class="island-switch" role="group" aria-label="${en?'Compare views':'切换对照图'}">
              ${block.images.map(([,label],i)=>`<button type="button" data-view="${i}" aria-pressed="${i===selected}">${t(label)}</button>`).join('')}
            </div>
            <img src="${studyImage(file)}" alt="${t(caption)}" width="1200" height="665" loading="lazy" decoding="async">
            <figcaption aria-live="polite">${t(caption)}</figcaption>
          </figure>`;
      }).join('');
      return `<section aria-labelledby="${id}">
        <h2 id="${id}"><span aria-hidden="true">0${index+1}</span>${t(title)}</h2>
        ${paragraphs}
      </section>`;
    }).join('');
    return `<div class="island-reading">
      <aside id="detailToc" class="detail-toc" aria-label="${en?'Contents':'章节目录'}">
        <p>${en?'Design notes':'设计手记'}</p>
        <ol>${toc}</ol>
      </aside>
      <div class="island-sections">${body}
        <div class="island-end">
          <a href="#project/island/explore">${en ? 'Visit the island' : '去岛上看看'} <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </div>`;
  }
  function studyImage(file) {
    return 'assets/images/optimized/images/projects/island/' + file + '-1200.webp';
  }
  function setupComparisons(root, english) {
    root.querySelector('.island-reading').addEventListener('click', event => {
      const button = event.target.closest('button[data-view]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      const figure = button.closest('[data-study]');
      const key = figure.dataset.study, selected = Number(button.dataset.view);
      const choices = islandNotes.find(n=>n.id===key).blocks.find(b=>b.images).images;
      const [file,,caption] = choices[selected];
      const image = figure.querySelector('img');
      image.alt = caption[english ? 1 : 0];
      image.src = studyImage(file);
      figure.querySelector('figcaption').textContent = image.alt;
      figure.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
      // The reader can switch languages or visit the 3D scene and return to this view.
      history.replaceState({...history.state, islandViews:{...history.state?.islandViews, [key]:selected}}, '');
    });
  }

  // Keep the case introduction independent of the renderer and its download.
  function introduce(root, title, english) {
    const copy = english ? {
      subtitle: 'An explorable org chart', type: 'Interactive 3D',
      paragraphs: [
        'I’ve been as caught up in building AI design tools as anyone. With Paige, I spent a lot of time working out how to get a set of connected screens from a single brief.',
        'Designers are an inventive, playful bunch. I wanted to see what we could do with AI beyond generating screens, just for the fun of it.',
        'Take the way we introduce our team. We’ll happily spend hours on the feel of a single button. Then we introduce dozens of people on an org chart and give everyone the same little box.',
        'So I turned the chart into an island you can explore. I called it Makers’ Island. We spend our days making things for other people. This time I wanted to make a place for the makers themselves.'
      ],
      group: 'Harbor Transit', left: 'Ferry Routes', right: 'Wayfinding',
      enter: 'Explore the island', tour: '30s tour', note: '68 fictional team members · Chinese interface'
    } : {
      subtitle: '一张可以逛的组织架构图', type: '3D 交互作品',
      paragraphs: [
        '在当下大家都花了不少精力研究怎么让 AI 看懂产品需求，直接生成能操作的页面，主要围绕设计生成的方向。',
        '但是身为设计师本身，应该是有创意的，有意思的一个群体，因此除了设计生成之外，应该多思考一下AI还可以做什么，在这之外，我一直想用 AI 做点更「好玩」的事。',
        '设计师平时为了一个按钮按下去的微交互都能讨论半天，但轮到介绍自己时，几十个人却常常被塞进组织架构图里，变成几十个一模一样的小方框。这挺没意思的。',
        '于是我把那张枯燥的图表，变成了一座可以逛的岛。叫它「造物岛」——平时都在给别人做东西，这一次，想给造东西的人也造个地方。'
      ],
      group: '港湾交通', left: '渡轮航线', right: '导视系统',
      enter: '进入小岛', tour: '30 秒漫游', note: '演示中的团队和 68 位成员均为虚构'
    };
    root.innerHTML = `
      <article class="island-essay">
        <div class="island-prose">
          <p class="island-byline">${copy.subtitle}<span>${copy.type}</span></p>
          <h1>${title}</h1>
          ${copy.paragraphs.map(paragraph => `<p>${paragraph}</p>`).join('')}
        </div>
        <figure class="island-drawing" aria-hidden="true">
          <div class="island-tree">
            <span>${copy.group}</span>
            <span>${copy.left}</span><span>${copy.right}</span>
          </div>
          <img src="assets/island/harbor.svg" width="600" height="402" alt="">
        </figure>
        <div class="island-entry">
          <a href="#project/island/explore">${copy.enter}<span aria-hidden="true">→</span></a>
          <a href="#project/island/tour"><svg width="13" height="14" viewBox="0 0 13 14" aria-hidden="true"><path d="M2 1.5 11.5 7 2 12.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>${copy.tour}</a>
          <small>${copy.note}</small>
        </div>
        <div class="island-chapter-link detail-toc-inline">
          <a href="#project/island/${islandNotes[0].id}" data-target="${islandNotes[0].id}">${english?'Read the design notes':'阅读设计手记'} <span aria-hidden="true">↓</span></a>
        </div>
        ${designNotes(english)}
      </article>`;
    setupComparisons(root, english);
  }

  function mount(root, titles, english, autoTour) {
    if (session) return session.translate(english);
    const wrap = root.closest('.detail-wrap');
    const controller = new AbortController();
    const options = {signal:controller.signal};
    const back = wrap.querySelector('#detailBack');
    root.innerHTML = `
      <div class="island-bar">
        <h1></h1>
        <span class="island-copy"></span>
        <div class="island-actions">
          <button type="button" class="island-tour" disabled>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 2a1 1 0 0 1 1.5-.86l10 6a1 1 0 0 1 0 1.72l-10 6A1 1 0 0 1 3 14Z"/></svg>
            <span></span>
          </button>
          <button type="button" class="island-expand">
            <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" aria-hidden="true"></svg>
            <span></span>
          </button>
        </div>
      </div>
      <div class="island-scene">
        <div class="island-status" role="status">
          <span></span>
          <button type="button" hidden></button>
        </div>
      </div>`;
    const find = selector => root.querySelector(selector);
    const scene = find('.island-scene');
    const status = find('.island-status');
    const retry = find('.island-status button');
    const tour = find('.island-tour');
    const full = find('.island-expand');
    let frame, timeout, failed = false;
    const text = (zh,en) => english ? en : zh;
    const expanded = () => document.fullscreenElement === wrap || wrap.classList.contains('island-wide');
    function updateFull() {
      const active = expanded();
      const label = active ? text('退出全屏','Exit full screen') : text('全屏','Full screen');
      full.setAttribute('aria-label',label);
      full.title = label;
      full.querySelector('span').textContent = label;
      full.querySelector('svg').innerHTML = active ? shrink : expand;
    }
    function translate(en) {
      english = en;
      back.textContent = text('← 设计思路','← Design notes');
      find('h1').textContent = english ? titles.en : titles.zh;
      find('.island-copy').textContent = text('风屿设计社 · 4 个街区 · 68 位虚拟成员','4 districts · 68 fictional members · Chinese interface');
      tour.querySelector('span').textContent = text('30 秒漫游','30s tour');
      status.querySelector('span').textContent = failed
        ? text('小岛加载失败，请检查浏览器的图形加速设置。','Could not load the island. Check browser graphics acceleration.')
        : text('正在加载小岛…','Loading the island…');
      retry.textContent = text('重新加载','Retry');
      if (frame) frame.title = text(titles.zh,titles.en + ' (Chinese)');
      updateFull();
    }
    function fail() {
      clearTimeout(timeout);
      failed = true;
      tour.disabled = true;
      tour.hidden = false;
      status.hidden = false;
      retry.hidden = false;
      frame?.remove();
      frame = null;
      translate(english);
    }
    function start() {
      failed = false;
      retry.hidden = true;
      frame = document.createElement('iframe');
      frame.setAttribute('allow','fullscreen');
      frame.src = url;
      frame.inert = true;
      translate(english);
      timeout = setTimeout(fail, 45000);
      scene.prepend(frame);
    }
    window.addEventListener('message', event => {
      if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) return;
      switch(event.data?.type) {
        case 'island:ready':
          clearTimeout(timeout);
          status.hidden = true;
          frame.inert = false;
          tour.disabled = false;
          if (autoTour) {
            autoTour = false;
            playTour();
          }
          break;
        case 'island:showcase':
          tour.hidden = !!event.data.active;
          break;
        case 'island:error':
          fail();
      }
    },options);
    function playTour() {
      frame.contentWindow.postMessage({type:'island:tour'},location.protocol === 'file:' ? '*' : location.origin);
      frame.focus();
    }
    tour.addEventListener('click',playTour);
    retry.addEventListener('click', start);
    function exit() {
      if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
      wrap.classList.remove('island-wide');
      updateFull();
    }
    full.addEventListener('click', async () => {
      if (expanded()) return exit();
      try { await wrap.requestFullscreen(); }
      catch { if (!controller.signal.aborted) wrap.classList.add('island-wide'); }
      updateFull();
    });
    document.addEventListener('fullscreenchange',updateFull,options);
    document.addEventListener('keydown',event => {
      if (event.key === 'Escape' && wrap.classList.contains('island-wide')) exit();
    },options);
    session = {translate, dispose() {
      controller.abort();
      clearTimeout(timeout);
      exit();
      root.replaceChildren();
    }};
    start();
  }
  function unmount() {
    session?.dispose();
    session = null;
  }
  return {introduce,mount,unmount};
})();
