/* The project page owns navigation. Only the separate document creates a WebGL context. */
export const portfolioIsland = (() => {
  let session;
  const url = '/assets/island/index.html';
  const expand = '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>';
  const shrink = '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>';
  function mount(root, titles, english, autoTour) {
    if (session) return session.translate(english);
    const wrap = root.closest('.detail-wrap');
    const controller = new AbortController();
    const options = { signal: controller.signal };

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
    const find = (selector) => root.querySelector(selector);
    const scene = find('.island-scene');
    const status = find('.island-status');
    const retry = find('.island-status button');
    const tour = find('.island-tour');
    const full = find('.island-expand');
    let frame,
      timeout,
      failed = false;
    const text = (zh, en) => (english ? en : zh);
    const expanded = () => document.fullscreenElement === wrap || wrap.classList.contains('island-wide');
    function updateFull() {
      const active = expanded();
      const label = active ? text('退出全屏', 'Exit full screen') : text('全屏', 'Full screen');
      full.setAttribute('aria-label', label);
      full.title = label;
      full.querySelector('span').textContent = label;
      full.querySelector('svg').innerHTML = active ? shrink : expand;
    }
    function translate(en) {
      english = en;

      find('h1').textContent = english ? titles.en : titles.zh;
      find('.island-copy').textContent = text(
        '风屿设计社 · 4 个街区 · 68 位虚拟成员',
        '4 districts · 68 fictional members · Chinese interface',
      );
      tour.querySelector('span').textContent = text('30 秒漫游', '30s tour');
      status.querySelector('span').textContent = failed
        ? text(
            '小岛加载失败，请检查浏览器的图形加速设置。',
            'Could not load the island. Check browser graphics acceleration.',
          )
        : text('正在加载小岛…', 'Loading the island…');
      retry.textContent = text('重新加载', 'Retry');
      if (frame) frame.title = text(titles.zh, titles.en + ' (Chinese)');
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
      frame.setAttribute('allow', 'fullscreen');
      frame.src = url;
      frame.inert = true;
      translate(english);
      timeout = setTimeout(fail, 45000);
      scene.prepend(frame);
    }
    window.addEventListener(
      'message',
      (event) => {
        if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) return;
        switch (event.data?.type) {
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
      },
      options,
    );
    function playTour() {
      frame.contentWindow.postMessage(
        { type: 'island:tour' },
        location.protocol === 'file:' ? '*' : location.origin,
      );
      frame.focus();
    }
    tour.addEventListener('click', playTour);
    retry.addEventListener('click', start);
    function exit() {
      if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
      wrap.classList.remove('island-wide');
      updateFull();
    }
    full.addEventListener('click', async () => {
      if (expanded()) return exit();
      try {
        await wrap.requestFullscreen();
      } catch {
        if (!controller.signal.aborted) wrap.classList.add('island-wide');
      }
      updateFull();
    });
    document.addEventListener('fullscreenchange', updateFull, options);
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && wrap.classList.contains('island-wide')) exit();
      },
      options,
    );
    session = {
      translate,
      dispose() {
        controller.abort();
        clearTimeout(timeout);
        exit();
        root.replaceChildren();
      },
    };
    start();
  }
  function unmount() {
    session?.dispose();
    session = null;
  }
  return { mount, unmount };
})();
