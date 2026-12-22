import human from '../content/human.json';

const rooms = human.rooms;
const roomSources = {
  food: 'campFire',
  cocktail: 'campShaker',
  film: 'campScreen',
  explore: 'campMap',
  resilience: 'campStage',
  now: 'campStage',
};

const tilts = [-6, 4, -3, 5, -4, 3, -5, 4, -2, 5, -4, 3, -3];

// One independent room controller. Only the Human route owns its DOM and media.
export function mountHuman(root, language) {
  const abort = new AbortController();
  const timers = new Set();
  const frames = new Set();
  const find = (id) => root.querySelector(`#${id}`);
  const listen = (target, event, callback, options = {}) =>
    target.addEventListener(event, callback, { ...options, signal: abort.signal });
  const later = (callback, delay) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
    return timer;
  };
  const cancel = (timer) => {
    clearTimeout(timer);
    timers.delete(timer);
  };
  const nextFrame = (callback) => {
    const frame = requestAnimationFrame(() => {
      frames.delete(frame);
      callback();
    });
    frames.add(frame);
    return frame;
  };
  const cancelFrame = (frame) => {
    cancelAnimationFrame(frame);
    frames.delete(frame);
  };
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stage = find('campStage');
  const popup = find('roomPop');
  const stack = find('roomPopStack');
  const lightbox = find('roomLightbox');
  const frame = lightbox.querySelector('.room-lightbox-frame');
  const lightboxImage = find('roomLightboxImg');
  const lightboxCaption = find('roomLightboxCaption');
  const tabs = [...root.querySelectorAll('.camp-tab')];
  const panels = [...root.querySelectorAll('.camp-panel')];
  const mode = find('campMode');
  const sound = find('campSound');

  let lang = language;
  let night = false;
  let activeRoom = null;
  let activeSource = null;
  let gallery = [];
  let photoIndex = 0;
  let photoTrigger = null;
  let popupTimer, popupFrame, photoTimer, photoFrame, propTimer;
  let dayAudio, nightAudio, audioFade;
  let soundOn = false;

  function clock() {
    const now = new Date();
    find('campClock').textContent =
      `BEIJING GMT+8 ${String((now.getUTCHours() + 8) % 24).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  }

  function setThemeText() {
    stage.classList.toggle('night', night);
    mode.textContent = night ? 'THEME[N]' : 'THEME[D]';
    mode.setAttribute('aria-pressed', String(night));
    find('campScr').setAttribute('fill', night ? '#ffd9a8' : '#f8f4ec');
    const screen = find('campScrTxt');
    screen.textContent = night
      ? 'NOW SHOWING · RUN FORREST RUN'
      : lang === 'en'
        ? 'OFF · after dark'
        : 'OFF · 夜间放映';
    screen.setAttribute('fill', night ? '#14110d' : '#8a857c');
  }

  function ensureAudio() {
    if (dayAudio) return;
    dayAudio = new Audio('/assets/audio/音乐修正/room-day.m4a');
    nightAudio = new Audio('/assets/audio/音乐修正/room-night.mp3');
    for (const audio of [dayAudio, nightAudio]) {
      audio.loop = true;
      audio.volume = 0;
    }
  }

  function settleAudio() {
    if (!soundOn && !dayAudio) return;
    ensureAudio();
    clearInterval(audioFade);
    const targets = [
      [dayAudio, soundOn && !night ? 0.7 : 0],
      [nightAudio, soundOn && night ? 0.7 : 0],
    ];
    for (const [audio, volume] of targets) {
      if (volume && audio.paused)
        audio.play().catch(() => {
          if (!soundOn || abort.signal.aborted || audio !== (night ? nightAudio : dayAudio)) return;
          setSound(false);
          soundStatus.textContent =
            lang === 'en' ? 'Sound unavailable. Try again.' : '声音暂时无法播放，请重试。';
        });
    }
    audioFade = setInterval(() => {
      let moving = false;
      for (const [audio, volume] of targets) {
        const difference = volume - audio.volume;
        if (Math.abs(difference) > 0.045) {
          audio.volume += Math.sign(difference) * 0.045;
          moving = true;
        } else {
          audio.volume = volume;
          if (volume === 0) audio.pause();
        }
      }
      if (!moving) clearInterval(audioFade);
    }, 90);
  }

  const soundStatus = document.createElement('span');
  soundStatus.className = 'sr-only';
  soundStatus.setAttribute('role', 'status');
  sound.after(soundStatus);
  function labelSound() {
    sound.setAttribute(
      'aria-label',
      sound.textContent + ' · ' + sound.getAttribute('data-aria-label-' + lang),
    );
  }
  function setSound(on) {
    soundOn = on;
    sound.textContent = on ? 'SOUND[ON]' : 'SOUND[OFF]';
    labelSound();
    soundStatus.textContent = '';
    sound.setAttribute('aria-pressed', String(on));
    try {
      localStorage.setItem('campSound', on ? '1' : '0');
    } catch {}
    settleAudio();
  }

  function toggleTheme() {
    night = !night;
    setThemeText();
    if (soundOn) settleAudio();
  }

  function showPanel(name) {
    for (const panel of panels) panel.classList.toggle('on', panel.id === `panel-${name}`);
    for (const tab of tabs) {
      const selected = tab.dataset.panel === name;
      tab.classList.toggle('on', selected);
      tab.setAttribute('aria-pressed', String(selected));
    }
  }

  function setNote(paragraph, text) {
    paragraph.replaceChildren();
    text.split('\\n').forEach((line, index) => {
      if (index) paragraph.append(document.createElement('br'));
      paragraph.append(line);
    });
  }

  function labelPopup() {
    if (!activeRoom) return;
    const data = rooms[activeRoom];
    find('roomPopKicker').textContent = data.kicker[lang];
    find('roomPopTitle').textContent = data.title[lang];
    find('roomPopText').textContent = data.text[lang];
    [...stack.children].forEach((card, index) => {
      const item = data.items[index];
      if (item.note) {
        setNote(card.querySelector('p'), item.note[lang]);
      } else {
        card.dataset.caption = item[lang];
        card.querySelector('img').alt = '';
        card.querySelector('.room-caption').textContent = item[lang];
      }
    });
  }

  function applyPhoto() {
    const item = gallery[photoIndex];
    if (!item) return;
    if (lightboxImage.getAttribute('src') !== item.src) lightboxImage.src = item.src;
    lightboxImage.alt = item[lang];
    lightboxCaption.textContent = item[lang];
  }

  function setPhoto(index, direction = 0) {
    if (!gallery.length) return;
    photoIndex = (index + gallery.length) % gallery.length;
    cancel(photoTimer);
    cancelFrame(photoFrame);
    if (!direction || reducedMotion()) {
      frame.classList.remove('switching');
      applyPhoto();
      return;
    }
    frame.style.setProperty('--slide-dir', direction > 0 ? '18px' : '-18px');
    frame.classList.add('switching');
    photoTimer = later(() => {
      applyPhoto();
      frame.style.setProperty('--slide-dir', direction > 0 ? '-14px' : '14px');
      photoFrame = nextFrame(() => frame.classList.remove('switching'));
    }, 120);
  }

  function openPhoto(card) {
    photoTrigger = card;
    setPhoto(Number(card.dataset.index));
    lightbox.inert = false;
    lightbox.setAttribute('aria-hidden', 'false');
    lightbox.classList.add('open');
    find('roomLightboxClose').focus({ preventScroll: true });
  }

  function movePhoto(direction) {
    if (lightbox.classList.contains('open') && gallery.length > 1)
      setPhoto(photoIndex + direction, direction);
  }

  function hidePhoto(restoreFocus = true) {
    cancel(photoTimer);
    cancelFrame(photoFrame);
    frame.classList.remove('switching');
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    lightbox.inert = true;
    if (restoreFocus && photoTrigger?.isConnected) photoTrigger.focus({ preventScroll: true });
    photoTrigger = null;
  }

  function closeRoom() {
    cancel(propTimer);
    cancel(popupTimer);
    cancelFrame(popupFrame);
    if (lightbox.classList.contains('open')) hidePhoto(false);
    popup.classList.remove('switching', 'open');
    popup.setAttribute('aria-hidden', 'true');
    popup.inert = true;
    if (activeSource?.matches('button, [tabindex]')) activeSource.focus({ preventScroll: true });
    activeRoom = null;
    activeSource = null;
  }

  function renderRoom(name, source) {
    activeRoom = name;
    activeSource = source;
    const data = rooms[name];
    if (getComputedStyle(popup).position !== 'fixed') {
      stage.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    stack.scrollTop = 0;
    popup.classList.remove('open', 'switching');
    popup.setAttribute('aria-hidden', 'false');
    popup.inert = false;
    stack.classList.toggle('dense', data.items.length > 6);
    gallery = data.items.filter((item) => item.src);
    let imageIndex = 0;
    const cards = data.items.map((item, index) => {
      const card = document.createElement(item.note ? 'div' : 'button');
      card.className = item.note ? 'room-card note' : 'room-card';
      for (const [name, value] of Object.entries({
        '--rot': `${item.r ?? tilts[index % tilts.length]}deg`,
        '--delay': `${index * 38}ms`,
      }))
        card.style.setProperty(name, value);
      if (item.note) {
        card.append(document.createElement('p'));
      } else {
        card.dataset.full = item.src;
        card.dataset.index = String(imageIndex++);
        card.type = 'button';
        card.setAttribute('aria-haspopup', 'dialog');
        const image = document.createElement('img');
        image.src = item.src;
        image.loading = 'lazy';
        const caption = document.createElement('span');
        caption.className = 'room-caption';
        card.append(image, caption);
      }
      return card;
    });
    stack.replaceChildren(...cards);
    labelPopup();
    void popup.offsetHeight;
    cancelFrame(popupFrame);
    popupFrame = nextFrame(() => {
      popup.classList.add('open');
      find('roomPopClose').focus({ preventScroll: true });
    });
  }

  function openRoom(name, source = stage) {
    if (!rooms[name]) return;
    cancel(popupTimer);
    cancelFrame(popupFrame);
    showPanel(name);
    if (popup.classList.contains('open') && stack.children.length && !reducedMotion()) {
      popup.classList.add('switching');
      popupTimer = later(() => renderRoom(name, source), 190);
    } else renderRoom(name, source);
  }

  function clickProp(source, name) {
    cancel(propTimer);
    if (!source.classList.contains('camp-prop') || reducedMotion()) {
      openRoom(name, source);
      return;
    }
    source.classList.remove('is-playing');
    void source.offsetHeight;
    source.classList.add('is-playing');
    later(() => source.classList.remove('is-playing'), 2700);
    propTimer = later(() => openRoom(name, source), name === 'cocktail' ? 540 : 440);
  }

  const activate = (element, action) => {
    listen(element, 'click', action);
    if (element.tagName.toLowerCase() !== 'button') {
      listen(element, 'keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          action();
        }
      });
    }
  };

  function setLocale(next) {
    lang = next;
    root.querySelectorAll('[data-zh][data-en]').forEach((element) => {
      element.innerHTML = element.getAttribute(`data-${lang}`);
    });
    for (const attribute of ['alt', 'aria-label']) {
      root.querySelectorAll(`[data-${attribute}-${lang}]`).forEach((element) => {
        element.setAttribute(attribute, element.getAttribute(`data-${attribute}-${lang}`));
      });
    }
    setThemeText();
    labelSound();
    labelPopup();
    if (lightbox.classList.contains('open')) applyPhoto();
  }

  activate(mode, toggleTheme);
  activate(sound, () => setSound(!soundOn));
  activate(find('roomPopClose'), closeRoom);
  activate(find('roomLightboxClose'), () => hidePhoto());
  activate(find('roomLightboxPrev'), () => movePhoto(-1));
  activate(find('roomLightboxNext'), () => movePhoto(1));
  root.querySelectorAll('.hit-window').forEach((element) => activate(element, toggleTheme));
  for (const [name, id] of Object.entries(roomSources)) {
    if (id !== 'campStage') activate(find(id), () => clickProp(find(id), name));
  }
  for (const tab of tabs) {
    listen(tab, 'click', () => {
      cancel(propTimer);
      const name = tab.dataset.panel;
      showPanel(name);
      if (popup.classList.contains('open')) openRoom(name, find(roomSources[name]) || stage);
    });
  }

  listen(popup, 'click', (event) => {
    if (event.target === popup) closeRoom();
  });
  listen(stack, 'click', (event) => {
    const card = event.target.closest('.room-card[data-full]');
    if (card) openPhoto(card);
  });
  listen(lightbox, 'click', (event) => {
    if (event.target === lightbox) hidePhoto();
  });
  listen(window, 'keydown', (event) => {
    if (lightbox.classList.contains('open')) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
      } else if (event.key === 'Escape') hidePhoto();
      else if (event.key === 'Tab') {
        const controls = [find('roomLightboxPrev'), find('roomLightboxClose'), find('roomLightboxNext')];
        const index = controls.indexOf(document.activeElement);
        event.preventDefault();
        controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus();
      }
    } else if (event.key === 'Escape' && activeRoom) closeRoom();
    else if (activeRoom && event.key === 'Tab' && getComputedStyle(popup).position === 'fixed') {
      const controls = [find('roomPopClose'), ...stack.querySelectorAll('[data-full]')];
      const i = controls.indexOf(document.activeElement);
      if (i < 0 || (!event.shiftKey && i === controls.length - 1) || (event.shiftKey && i === 0)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0]).focus();
      }
    }
  });

  let teased = false;
  function tease() {
    if (teased) return;
    teased = true;
    stage.classList.add('chips-tease');
    later(() => stage.classList.remove('chips-tease'), 3000);
  }
  if (!matchMedia('(hover: hover)').matches) {
    later(tease, 700);
    listen(stage, 'touchstart', () => later(tease, 100), { once: true, passive: true });
  }

  let soundPreference = null;
  try {
    soundPreference = localStorage.getItem('campSound');
  } catch {}
  if (soundPreference === '1') {
    listen(
      window,
      'pointerdown',
      (event) => {
        if (!sound.contains(event.target)) setSound(true);
      },
      { once: true },
    );
  }
  listen(window, 'pagehide', () => {
    clearInterval(audioFade);
    dayAudio?.pause();
    nightAudio?.pause();
  });
  listen(window, 'pageshow', (event) => {
    if (event.persisted && soundOn) settleAudio();
  });

  // Preserve the original standalone room preview controls used by local QA.
  const preview = new URLSearchParams(location.search);
  const previewName = preview.get('humanPop');
  if (previewName && Object.hasOwn(rooms, previewName)) {
    later(() => {
      openRoom(previewName, find(roomSources[previewName]) || stage);
      if (preview.get('humanPhoto'))
        later(() => {
          const card = stack.querySelector('.room-card[data-full]');
          if (card && popup.classList.contains('open')) openPhoto(card);
        }, 720);
    }, 260);
  }

  const clockTimer = setInterval(clock, 30000);
  clock();
  showPanel('food');
  sound.setAttribute('aria-pressed', 'false');
  setLocale(lang);
  return {
    setLocale,
    dispose() {
      soundStatus.remove();
      abort.abort();
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
      clearInterval(clockTimer);
      clearInterval(audioFade);
      for (const audio of [dayAudio, nightAudio]) {
        if (!audio) continue;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    },
  };
}
