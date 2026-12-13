/* ---------- движение: плывущие ряды кейсов на время ожидания и раскрытие кейса из плитки ----------
   1. Экраны ожидания модели (scan: разбор описания; fgen: сборка брифа) получают три ряда карточек с кейсами:
      верхний и нижний едут вправо, средний влево. Экран fgen держится, пока модель пишет суть брифа (до 9 секунд),
      чтобы бриф открылся уже с готовым текстом, а не переписывался на глазах.
   2. Кейс с главной раскрывается из той плитки, на которую нажали: окно растёт из её прямоугольника,
      плитка тает, содержимое поднимается. При закрытии окно сжимается обратно в плитку.
   Файлы сайта не тронуты: ряды дописываются после render, раскрытие идёт поверх xOpen и xShut.
   Уменьшение движения в системе: ряды стоят, кейс открывается как раньше. Любой сбой здесь оставляет прежнее поведение. */
(function () {
  'use strict';
  const isFn = f => typeof f === 'function';
  const hook = (name, set) => { try { set(); } catch (e) { try { console.error('[x-z-motion] ' + name, e); } catch (x) {} } };
  const still = () => { try { return (typeof calm !== 'undefined' && calm) || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const safe = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const EASE = 'cubic-bezier(.22,.9,.24,1)';

  /* ---------- 1. ряды кейсов ---------- */
  const TINT = ['#2F4BFF', '#0E5B45', '#C2410C', '#6D28D9', '#0F766E', '#B45309', '#1E35D8', '#9D174D', '#1F2937'];
  let rowsHtml = null;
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
  function build() {
    const all = caseList().sort((a, b) => hash(String(a.id)) - hash(String(b.id)));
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
    if (rowsHtml == null) rowsHtml = build();
    if (!rowsHtml) return;
    pg.insertAdjacentHTML('beforeend', rowsHtml);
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
          const pg = document.querySelector('#app .fgen');
          if (pg && !pg.querySelector('.xz-wait')) { const n = document.createElement('p'); n.className = 'xz-wait'; n.setAttribute('aria-live', 'polite'); n.textContent = 'Формулируем суть брифа вашими словами, ещё пара секунд.'; const rows = pg.querySelector('.xz-rows'); if (rows) pg.insertBefore(n, rows); else pg.appendChild(n); }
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

  /* ---------- 2. раскрытие кейса из плитки ---------- */
  let lastTile = null, lastAt = 0, closing = null;
  const remember = e => { try { const b = e.target && e.target.closest && e.target.closest('[data-a="xopen"]'); if (b) { lastTile = b; lastAt = Date.now(); } } catch (x) {} };
  try { document.addEventListener('pointerdown', remember, true); document.addEventListener('click', remember, true); } catch (e) {}
  const inset = r => `inset(${Math.max(0, r.top)}px ${Math.max(0, window.innerWidth - r.right)}px ${Math.max(0, window.innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 18px)`;
  const visibleRect = r => r && r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

  function grow(tile, rect) {
    const root = document.getElementById('xcase'); if (!root || root.hidden) return;
    root.classList.add('xz-grow');
    const open = root.animate([{clipPath:inset(rect)}, {clipPath:'inset(0px 0px 0px 0px round 0px)'}], {duration:560, easing:EASE});
    /* сама плитка поверх окна: чуть подрастает и тает, пока из неё раскрывается окно */
    let ghost = null;
    try {
      ghost = document.createElement('div'); ghost.className = 'xz-ghost'; ghost.setAttribute('aria-hidden', 'true');
      ghost.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
      const copy = tile.cloneNode(true); copy.removeAttribute('data-a'); copy.removeAttribute('id'); copy.setAttribute('tabindex', '-1');
      copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      ghost.appendChild(copy); document.body.appendChild(ghost);
      const g = ghost.animate([{opacity:1, transform:'scale(1)'}, {opacity:0, transform:'scale(1.08)'}], {duration:300, easing:'cubic-bezier(.4,0,.2,1)', fill:'forwards'});
      g.onfinish = () => { if (ghost) ghost.remove(); ghost = null; };
    } catch (e) { if (ghost) ghost.remove(); }
    root.querySelectorAll('.xc-main, .xc-side').forEach((el, i) => el.animate([{opacity:0, transform:'translateY(26px)'}, {opacity:1, transform:'none'}], {duration:440, delay:170 + i * 70, easing:EASE, fill:'backwards'}));
    /* класс xz-grow остаётся до закрытия окна: если снять его сразу, встроенное проявление окна запустится второй раз */
    setTimeout(() => { if (ghost) { ghost.remove(); ghost = null; } }, 900);
  }

  hook('xOpen', () => { if (typeof xOpen !== 'function') return;
    const origOpen = xOpen;
    xOpen = function (id, list, fromPop) {
      if (closing) closing(); /* окно ещё сжимается после прошлого закрытия: доводим его до конца */
      let tile = null, rect = null;
      try {
        if (!fromPop && lastTile && Date.now() - lastAt < 1500 && document.contains(lastTile) && lastTile.getAttribute('data-id') === id) { tile = lastTile; rect = tile.getBoundingClientRect(); }
      } catch (e) { tile = null; rect = null; }
      lastTile = null;
      try { const r0 = document.getElementById('xcase'); if (r0) { r0.getAnimations().forEach(a => a.cancel()); r0.classList.remove('xz-grow'); } } catch (e) {}
      const out = origOpen.apply(this, arguments);
      try { if (tile && visibleRect(rect) && !still()) grow(tile, rect); } catch (e) {}
      return out;
    }; });

  hook('xShut', () => { if (typeof xShut !== 'function') return;
    const origShut = xShut;
    xShut = function (keep) {
      const self = this, args = arguments, root = document.getElementById('xcase');
      if (closing || keep || !root || root.hidden || still()) return origShut.apply(self, args);
      let rect = null;
      try { const id = XC.id, t = document.querySelector(`.xt[data-id="${CSS.escape(id)}"] .xt-open`); if (t && t.offsetParent !== null && !t.closest('[inert]')) rect = t.getBoundingClientRect(); } catch (e) {}
      let anim = null, done = false;
      const finish = () => { if (done) return; done = true; closing = null; try { origShut.apply(self, args); } catch (e) {} try { if (anim) anim.cancel(); } catch (e) {} root.classList.remove('xz-grow'); };
      closing = finish;
      try {
        root.classList.add('xz-grow');
        root.querySelectorAll('.xc-main, .xc-side').forEach(el => el.animate([{opacity:1}, {opacity:0}], {duration:150, fill:'forwards'}));
        anim = visibleRect(rect)
          ? root.animate([{clipPath:'inset(0px 0px 0px 0px round 0px)'}, {clipPath:inset(rect)}], {duration:380, easing:'cubic-bezier(.4,0,.2,1)', fill:'forwards'})
          : root.animate([{opacity:1}, {opacity:0}], {duration:200, fill:'forwards'});
        anim.onfinish = finish;
      } catch (e) { return finish(); }
      setTimeout(finish, 700); /* браузер не прислал конец анимации: закрываем всё равно */
    }; });
})();
