/* ---------- движение: плывущие ряды кейсов на время ожидания и раскрытие кейса из плитки ----------
   1. Экраны ожидания модели (scan: разбор описания; fgen: сборка брифа) получают три ряда карточек с кейсами:
      верхний и нижний едут вправо, средний влево. Экран fgen держится, пока модель пишет суть брифа (до 9 секунд),
      чтобы бриф открылся уже с готовым текстом, а не переписывался на глазах.
   2. Кейс с главной раскрывается из той плитки, на которую нажали: обложка плитки перетекает в обложку окна
      (штатный переход браузера), при закрытии обратно в плитку.
   Файлы сайта не тронуты: ряды дописываются после render, раскрытие идёт поверх xOpen и xShut.
   Уменьшение движения в системе: ряды стоят, кейс открывается как раньше. Любой сбой здесь оставляет прежнее поведение. */
(function () {
  'use strict';
  const isFn = f => typeof f === 'function';
  const hook = (name, set) => { try { set(); } catch (e) { try { console.error('[x-z-motion] ' + name, e); } catch (x) {} } };
  const still = () => { try { return (typeof calm !== 'undefined' && calm) || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const safe = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

  /* ---------- 1. ряды кейсов ---------- */
  const TINT = ['#2F4BFF', '#0E5B45', '#C2410C', '#6D28D9', '#0F766E', '#B45309', '#1E35D8', '#9D174D', '#1F2937'];
  const rowsCache = {}; /* по отрасли посетителя: её кейсы идут первыми */
  const hash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  function caseList() {
    try { return (isFn(window.xAll) ? window.xAll() : typeof xAll === 'function' ? xAll() : []).filter(x => x && x.brand && x.kind !== 'demo'); } catch (e) { return []; }
  }
  function mini(x) {
    let sub = '', fig = '';
    try { sub = [typeof XLBL_S !== 'undefined' && XLBL_S[x.sector] ? XLBL_S[x.sector] : '', typeof xPlace === 'function' ? xPlace(x) : ''].filter(Boolean).join(' · '); } catch (e) {}
    try { const v = typeof xViz === 'function' ? xViz(x) : null; if (v && v.big) fig = v.big + (v.cap ? ' ' + v.cap : ''); } catch (e) {}
    const text = x.short || x.headline || '', ini = String(x.brand).replace(/^[^A-Za-zА-Яа-яЁё0-9]+/, '').charAt(0).toUpperCase() || '·';
    return `<div class="xz-mini"><div class="xz-mini-h"><i class="xz-mini-i" style="background:${TINT[hash(String(x.id || x.brand)) % TINT.length]}">${safe(ini)}</i><span class="xz-mini-n"><b>${safe(x.brand)}</b><small>${safe(sub)}</small></span></div><p>${safe(fig ? fig + '. ' + text : text)}</p></div>`;
  }
  function build(sec) {
    const all = caseList().sort((a, b) => (sec ? (b.sector === sec) - (a.sector === sec) : 0) || hash(String(a.id)) - hash(String(b.id)));
    if (all.length < 3) return '';
    const rows = [[], [], []];
    all.forEach((x, i) => rows[i % 3].push(x));
    /* в ряду не меньше восьми карточек, иначе на широком экране видно, где ряд кончается */
    const fill = r => { const out = r.slice(); for (let i = 0; out.length < 8 && r.length; i++) out.push(r[i % r.length]); return out; };
    const row = (r, cls) => { const cards = fill(r).map(mini).join(''); return `<div class="xz-row ${cls}">${cards}${cards}</div>`; };
    return `<div class="xz-rows" aria-hidden="true">${row(rows[0], 'r1')}${row(rows[1], 'r2')}${row(rows[2], 'r3')}</div>`;
  }
  /* фон под краями рядов: цвет ближайшего непрозрачного родителя */
  function bgOf(el) {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor; if (c && c !== 'transparent' && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c)) return c; }
    return '#fff';
  }
  /* во всю ширину окна без полосы прокрутки */
  function fit(rows) {
    const pg = rows.parentElement; if (!pg) return;
    const left = pg.getBoundingClientRect().left;
    rows.style.width = document.documentElement.clientWidth + 'px';
    rows.style.marginLeft = (-left) + 'px';
  }
  function addRows() {
    if (S.view !== 'scan' && S.view !== 'fgen') return;
    const pg = document.querySelector('#app .fscan, #app .fgen'); if (!pg || pg.querySelector('.xz-rows')) return;
    let sec = ''; try { sec = typeof curSec === 'function' ? curSec() || '' : ''; } catch (e) {}
    if (rowsCache[sec] == null) rowsCache[sec] = build(sec);
    if (!rowsCache[sec]) return;
    pg.insertAdjacentHTML('beforeend', rowsCache[sec]);
    const rows = pg.querySelector('.xz-rows'); if (!rows) return;
    rows.style.setProperty('--xz-bg', bgOf(pg));
    fit(rows);
  }
  try { window.addEventListener('resize', () => { const r = document.querySelector('#app .xz-rows'); if (r) fit(r); }, {passive:true}); } catch (e) {}

  let genAt = 0, lastView = null;
  hook('render', () => { if (!isFn(window.render) && typeof render !== 'function') return;
    const origRender = render;
    render = function () {
      const out = origRender.apply(this, arguments);
      try { if (S.view === 'fgen' && lastView !== 'fgen') genAt = Date.now(); lastView = S.view; addRows(); } catch (e) {}
      return out; }; });

  /* экран Собираем бриф ждёт ответ модели о сути брифа, но не дольше 9 секунд от начала экрана */
  const GEN_MAX = 9000;
  hook('swap', () => { if (typeof swap !== 'function') return;
    const origSwap = swap;
    swap = function (view) {
      const self = this, args = arguments;
      try {
        const br = window.__xzBrief;
        if (S.view === 'fgen' && view === 'ready' && br && br.pending() && Date.now() - genAt < GEN_MAX) {
          /* меняем заголовок, а не добавляем строку: ряды под ним не сдвигаются */
          const h = document.querySelector('#app .fgen h1'); if (h) h.textContent = 'Формулируем суть брифа вашими словами';
          const tick = () => {
            if (S.view !== 'fgen') return; /* человек ушёл с экрана сам */
            if (!br.pending() || Date.now() - genAt >= GEN_MAX) return origSwap.apply(self, args);
            setTimeout(tick, 150);
          };
          setTimeout(tick, 150);
          return;
        }
      } catch (e) {}
      return origSwap.apply(this, arguments);
    }; });

  /* ---------- 2. раскрытие кейса из плитки ----------
     Штатный переход браузера (View Transitions): обложка нажатой плитки перетекает в обложку окна кейса,
     остальное плавно проявляется. При закрытии обложка окна перетекает обратно в плитку.
     Браузер без такого перехода (Firefox, Safari ниже 18) или уменьшение движения: кейс открывается как раньше. */
  const VT_NAME = 'xz-case';
  const canVT = () => typeof document.startViewTransition === 'function' && !still();
  let lastTile = null, lastAt = 0;
  const remember = e => { try { const b = e.target && e.target.closest && e.target.closest('[data-a="xopen"]'); if (b) { lastTile = b; lastAt = Date.now(); } } catch (x) {} };
  try { document.addEventListener('pointerdown', remember, true); document.addEventListener('click', remember, true); } catch (e) {}
  const onScreen = el => { try { const r = el.getBoundingClientRect(); return r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth; } catch (e) { return false; } };
  const heroOf = root => root && root.querySelector('.xc-main .xt-big');
  const cardOf = id => { try { const el = document.querySelector(`.xt[data-id="${CSS.escape(id)}"]`); return el && el.offsetParent !== null && !el.closest('[inert]') ? el : null; } catch (e) { return null; } };
  const name = (el, v) => { try { if (el) el.style.viewTransitionName = v; } catch (e) {} };
  let busy = false; /* переход уже идёт: второй не начинаем, иначе браузер оборвёт первый на полпути */

  hook('xOpen', () => { if (typeof xOpen !== 'function') return;
    const origOpen = xOpen;
    xOpen = function (id, list, fromPop) {
      const self = this, args = arguments;
      let card = null;
      try { if (!fromPop && lastTile && Date.now() - lastAt < 1500 && document.contains(lastTile) && lastTile.getAttribute('data-id') === id) card = lastTile.closest('.xt') || lastTile; } catch (e) { card = null; }
      lastTile = null;
      if (!card || busy || !canVT() || !onScreen(card)) return origOpen.apply(self, args);
      busy = true;
      let hero = null;
      name(card, VT_NAME);
      try {
        const vt = document.startViewTransition(() => {
          name(card, '');
          origOpen.apply(self, args);
          const root = document.getElementById('xcase');
          if (root) root.classList.add('xz-grow'); /* встроенное проявление окна не нужно: проявление делает переход */
          hero = heroOf(root); name(hero, VT_NAME);
        });
        vt.finished.finally(() => { name(hero, ''); name(card, ''); busy = false; });
      } catch (e) { name(card, ''); busy = false; return origOpen.apply(self, args); }
    }; });

  hook('xShut', () => { if (typeof xShut !== 'function') return;
    const origShut = xShut;
    xShut = function (keep) {
      const self = this, args = arguments, root = document.getElementById('xcase');
      const plain = () => { try { if (root) root.classList.remove('xz-grow'); } catch (e) {} return origShut.apply(self, args); };
      if (keep || busy || !root || root.hidden || !canVT()) return plain();
      let id = null; try { id = XC.id; } catch (e) {}
      const hero = heroOf(root), card0 = id ? cardOf(id) : null;
      if (!hero || !card0 || !onScreen(card0)) return plain();
      busy = true;
      let card = null;
      name(hero, VT_NAME);
      try {
        const vt = document.startViewTransition(() => {
          name(hero, '');
          plain();
          card = cardOf(id); name(card, VT_NAME); /* после закрытия главная могла перерисоваться: берём плитку заново */
        });
        vt.finished.finally(() => { name(card, ''); busy = false; });
      } catch (e) { name(hero, ''); busy = false; return plain(); }
    }; });
})();
