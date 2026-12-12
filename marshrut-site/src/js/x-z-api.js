/* ---------- связь с сервером: договор marshrut/docs/work/API-v12.md ----------
   Всё в одной обёртке, наружу ничего не выходит. Сайт работает и без сервера: с диска сеть не трогаем,
   при ошибке, коде не 2xx или таймауте молча остаётся прежняя локальная логика.
   Обёртки: startScan, afterScan, p5list (разбор описания), render (подпись модели, шаги воронки),
   fxSave и A.resetRequest (запрос), favToggle (избранное), F.peEng (заявка на разбор), A.gAskOk (выбор исполнителя). */
(function () {
  'use strict';
  const API = '/api/v12/';
  let down = !(location.protocol === 'http:' || location.protocol === 'https:');
  const now = () => Date.now();
  const okArr = v => Array.isArray(v) ? v : [];
  const curInd = () => { try { const v = S.industry || (S.brief && S.brief.industry) || null; return typeof v === 'string' ? v : null; } catch (e) { return null; } };

  /* сервер считаем выключенным до перезагрузки только при 404 или 5xx на GET me при загрузке
     либо после трёх неудач подряд; сетевой сбой и таймаут сами по себе флаг не ставят */
  let fails = 0;
  const good = () => { fails = 0; };
  const bad = () => { if (++fails >= 3) down = true; };
  const deadCode = st => st === 404 || st === 405 || st >= 500;
  const seen = st => { if (deadCode(st)) bad(); else good(); }; /* 2xx и прочие 4xx: сервер жив */

  /* запрос к серверу: всегда промис, который не отклоняется; null значит идём по локальной логике */
  function call(method, path, body, ms, atBoot) {
    if (down || typeof fetch !== 'function') return Promise.resolve(null);
    let ctl = null, timer = null, settled = false;
    try { ctl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { ctl = null; }
    const opt = {method, credentials:'same-origin', headers:{'Accept':'application/json'}};
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = typeof body === 'string' ? body : JSON.stringify(body); }
    if (ctl) opt.signal = ctl.signal;
    const timeout = new Promise(res => { timer = setTimeout(() => { if (!settled) { settled = true; bad(); } try { if (ctl) ctl.abort(); } catch (e) {} res(null); }, ms || 8000); });
    let req;
    try { req = fetch(API + path, opt); } catch (e) { clearTimeout(timer); bad(); return Promise.resolve(null); }
    const work = req.then(r => {
      if (settled) return null; settled = true;
      /* сервера нет совсем: при загрузке это видно по ответу на me */
      if (atBoot && (r.status === 404 || r.status >= 500)) down = true;
      seen(r.status);
      if (!r.ok) return null;
      return r.json().catch(() => null);
    }, () => { if (!settled) { settled = true; bad(); } return null; });
    return Promise.race([work, timeout]).then(v => { clearTimeout(timer); return v; }, () => { clearTimeout(timer); return null; });
  }
  /* отправка, ответ которой не нужен: переживает уход со страницы; keepalive браузер разрешает только для небольших тел */
  function fire(method, path, body) {
    if (down) return;
    const json = typeof body === 'string' ? body : JSON.stringify(body);
    let size = Infinity; try { size = new Blob([json]).size; } catch (e) {}
    try {
      if (typeof fetch === 'function') {
        fetch(API + path, {method, credentials:'same-origin', keepalive:size <= 48 * 1024, headers:{'Content-Type':'application/json'}, body:json})
          .then(r => seen(r.status), bad);
        return;
      }
      if (navigator.sendBeacon && method === 'POST') navigator.sendBeacon(API + path, new Blob([json], {type:'application/json'}));
    } catch (e) {}
  }

  /* ---------- шаги воронки ---------- */
  const EV_SENT = {};
  function ev(type) {
    if (type !== 'fav_added') { if (EV_SENT[type]) return; EV_SENT[type] = true; }
    fire('POST', 'event', {type, industry:curInd()});
  }
  const VIEW_EV = {n2:'sector_entered', describe:'describe_started', pick5:'tasks_shown', ready:'brief_ready', contact:'performers_clicked', fcode:'contact_entered', fproj:'performers_shown'};

  /* ---------- 1. разбор описания ---------- */
  const SYS_OK = typeof SYS_WORDS !== 'undefined' ? SYS_WORDS.map(x => x[0]) : [];
  const CITY_OK = typeof CITY_WORDS !== 'undefined' ? CITY_WORDS.map(x => x[0]) : [];
  let scanSeq = 0, pend = null;
  const PARSE_MS = 7000;
  function normAi(d) {
    if (!d || typeof d !== 'object') return null;
    const tasks = okArr(d.tasks).filter(id => typeof id === 'string' && sols[id]).slice(0, 4);
    const provider = ['gigachat', 'yandex', 'rules'].includes(d.provider) ? d.provider : 'rules';
    return {tasks, systems:okArr(d.systems).filter(x => typeof x === 'string'), city:typeof d.city === 'string' ? d.city : null,
      industry:typeof d.industry === 'string' ? d.industry : null, loss:typeof d.loss === 'number' && isFinite(d.loss) ? d.loss : null, provider};
  }
  /* из ответа берём только то, что сайт знает, и только туда, где сейчас пусто */
  function applyAi(ai) {
    const b = S.brief; if (!S.auto) S.auto = {};
    if (!b.systems.length) { const sys = SYS_OK.filter(n => ai.systems.some(x => x.trim().toLowerCase() === n.toLowerCase())); if (sys.length) { b.systems = sys; S.auto.systems = true; } }
    if (!String(b.city || '').trim() && ai.city) { const c = CITY_OK.find(n => n.toLowerCase() === ai.city.trim().toLowerCase()); if (c) { b.city = c; S.auto.city = true; } }
    if (!S.industry && !b.industry && !(S.nk && S.nk.sector) && ai.industry && inds[ai.industry]) { b.industry = ai.industry; S.auto.industry = true; }
    if (S.loss == null && S.fx.lossSrc !== 'input' && ai.loss && ai.loss >= 1000 && ai.loss <= 5e8) { S.loss = Math.round(ai.loss); S.fx.lossSrc = 'text'; }
  }
  const origStart = startScan;
  startScan = function () {
    const seq = ++scanSeq; pend = null;
    const r = origStart.apply(this, arguments);
    const w = String((S.form && S.form.words) || '').trim();
    if (!down && w.length >= 1 && !(S.task && !w)) {
      const p = {seq, done:false, ai:null, wait:null};
      p.prom = call('POST', 'parse', {text:w.slice(0, 2000), industry:curInd()}, PARSE_MS).then(d => { p.done = true; p.ai = normAi(d); if (p.wait) p.wait(); });
      pend = p;
    }
    return r;
  };
  const origAfter = afterScan;
  afterScan = function () {
    const p = pend, seq = scanSeq, self = this, args = arguments;
    const finish = () => {
      if (seq !== scanSeq || S.view !== 'scan') return; /* человек ушёл с экрана или начал новый разбор */
      pend = null;
      if (p && p.ai) { S.fx.ai = p.ai; try { applyAi(p.ai); } catch (e) {} }
      return origAfter.apply(self, args);
    };
    if (!p || p.seq !== seq || p.done) return finish();
    p.wait = finish; /* экран scan остаётся, пока ждём ответ; таймаут внутри call */
  };
  const origP5 = p5list;
  p5list = function () {
    const base = origP5.apply(this, arguments), ai = S.fx && S.fx.ai;
    if (!ai || !ai.tasks || !ai.tasks.length) return base;
    const out = [], add = (id, kind) => { if (sols[id] && !out.some(o => o.id === id)) out.push({id, kind}); };
    if (S.p5preset && base[0] && base[0].id === S.p5preset) add(base[0].id, base[0].kind);
    ai.tasks.forEach(id => add(id, 'text'));
    base.forEach(o => { if (o.kind !== 'prev') add(o.id, o.kind); });
    const list = out.slice(0, 4);
    if (S.task && sols[S.task] && !list.some(o => o.id === S.task)) list[Math.min(3, list.length)] = {id:S.task, kind:'prev'};
    return list;
  };

  /* ---------- 2, 7. подпись модели на выборе задач и шаги воронки ---------- */
  const PROV = {gigachat:'GigaChat', yandex:'YandexGPT'};
  let lastView = null;
  const origRender = render;
  render = function () {
    const r = origRender.apply(this, arguments);
    try {
      const ai = S.fx && S.fx.ai;
      if (S.view === 'pick5' && ai && PROV[ai.provider] && !document.getElementById('xz-prov')) {
        const pg = document.querySelector('#app .fpage'), sub = pg && pg.querySelector('.fsub');
        if (pg) { const n = document.createElement('p'); n.className = 'fnote'; n.id = 'xz-prov'; n.textContent = 'Описание разобрала модель ' + PROV[ai.provider] + '.';
          if (sub) sub.insertAdjacentElement('afterend', n); else pg.appendChild(n); }
      }
      if (S.view !== lastView) { lastView = S.view; if (VIEW_EV[S.view]) ev(VIEW_EV[S.view]); }
    } catch (e) {}
    return r;
  };
  if (A.gAskOk) { const origAsk = A.gAskOk; A.gAskOk = function () { const r = origAsk.apply(this, arguments); try { if (S.fx.proj && S.fx.proj.chosen) ev('performer_chosen'); } catch (e) {} return r; }; }

  /* ---------- 3. запрос ---------- */
  let reqSent = null, reqWant = null, reqAt = 0, reqT = null;
  function reqFlush() { reqT = null; if (down || reqWant === null || reqWant === reqSent) return; reqSent = reqWant; reqAt = now(); fire('PUT', 'request', reqWant); }
  function reqQueue(json) {
    if (down || tooBig(json)) return; reqWant = json; if (json === reqSent || reqT) return;
    const left = 2000 - (now() - reqAt); if (left <= 0) reqFlush(); else reqT = setTimeout(reqFlush, left);
  }
  /* сервер считает предел 200 КБ в байтах UTF-8, кириллица занимает два байта */
  const tooBig = json => { try { return new Blob([json]).size > 200 * 1024; } catch (e) { return json.length * 2 > 200 * 1024; } };
  const reqBody = snap => '{"snapshot":' + JSON.stringify(snap) + '}';
  const origSave = fxSave;
  fxSave = function () { const r = origSave.apply(this, arguments); try { if (!down && S.request) reqQueue(reqBody(fxSnap())); } catch (e) {} return r; };
  function reqDelete() { if (reqT) { clearTimeout(reqT); reqT = null; } reqWant = null; reqSent = null; fire('DELETE', 'request', {}); }
  const origReset = A.resetRequest;
  A.resetRequest = function () { const r = origReset.apply(this, arguments); reqDelete(); return r; };
  /* адрес с ?reset x-flow.js уже стёр из строки адреса, исходный адрес помнит запись навигации */
  let resetAtLoad = false;
  try { const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const u = nav && nav.name ? new URL(nav.name) : null; resetAtLoad = /[?&]reset\b/.test(location.search) || !!(u && /[?&]reset\b/.test(u.search)); } catch (e) {}

  /* ---------- 4. избранное ---------- */
  const FAV_KEY = 'marshrut.fav';
  let favSent = null, favT = null;
  function favQueue() { if (down) return; if (favT) clearTimeout(favT);
    favT = setTimeout(() => { favT = null; const json = JSON.stringify({ids:S.fav.slice(0, 200)}); if (json === favSent) return; favSent = json; fire('PUT', 'favorites', JSON.parse(json)); }, 1000); }
  const origFav = favToggle;
  favToggle = function (id) { const was = favHas(id), r = origFav.apply(this, arguments); try { if (!was && favHas(id)) ev('fav_added'); if (was !== favHas(id)) favQueue(); } catch (e) {} return r; };

  /* ---------- 6. заявка на разбор с инженером ---------- */
  let leadSent = false;
  const origEng = F.peEng;
  if (origEng) {
    F.peEng = function () { const was = !!S.eng.done, r = origEng.apply(this, arguments);
      try { if (!was && S.eng.done && !leadSent) { leadSent = true; const e = S.eng;
        fire('POST', 'lead', {kind:'engineer', name:String(e.name || '').trim().slice(0, 80), phone:String(e.phone || '').trim().slice(0, 30), company:String(e.company || '').trim().slice(0, 120)}); } } catch (e) {}
      return r; };
    F.fxEng = F.peEng;
  }

  /* ---------- 5. восстановление при загрузке: первая отрисовка сервер не ждёт ---------- */
  const calmInput = () => { const a = document.activeElement; return !(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); };
  function boot() {
    if (down) return;
    /* сначала me: его ответ ставит куку hvid, остальные запросы идут уже с ней */
    call('GET', 'me', undefined, 8000, true).then(me => {
      ev('visit');
      if (resetAtLoad) reqDelete();
      if (!me || typeof me !== 'object') return;
      let redraw = false;
      /* избранное */
      const sv = okArr(me.favorites).filter(x => typeof x === 'string' && x.length <= 60).slice(0, 200);
      if (S.fav.length) { const json = JSON.stringify({ids:S.fav.slice(0, 200)}); if (json !== JSON.stringify({ids:sv})) { favSent = json; fire('PUT', 'favorites', {ids:S.fav.slice(0, 200)}); } else favSent = json; }
      else if (sv.length) { S.fav.push(...sv); try { localStorage.setItem(FAV_KEY, JSON.stringify(S.fav)); } catch (e) {} favSent = JSON.stringify({ids:S.fav.slice(0, 200)}); redraw = true; }
      /* запрос */
      if (!resetAtLoad) {
        let raw = null; try { raw = localStorage.getItem('horda.request'); } catch (e) {}
        const local = raw ? fxLoad() : null;
        if (local) { const json = reqBody(local); if (!tooBig(json)) { reqSent = json; reqAt = now(); fire('PUT', 'request', json); } }
        else if (me.request && typeof me.request === 'object') {
          try { localStorage.setItem('horda.request', JSON.stringify(me.request)); } catch (e) {}
          const d = fxLoad();
          if (!d) { try { localStorage.removeItem('horda.request'); } catch (e) {} }
          else { reqSent = reqBody(d); reqAt = now();
            if (!S.request && S.view === 'home') { try { fxRestore(d); } catch (e) { S.request = null; } }
            redraw = true; }
        }
      }
      /* экраны вопросов не трогаем; главная, кейсы и прочие страницы перерисовываются, чтобы показать избранное и кнопку Мой запрос */
      if (redraw && !(typeof isFocus === 'function' && isFocus()) && calmInput()) { try { render(); } catch (e) {} }
    });
  }
  setTimeout(boot, 0);
})();
