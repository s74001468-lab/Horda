/* ---------- связь с сервером: договор marshrut/docs/work/API-v12.md ----------
   Всё в одной обёртке, наружу ничего не выходит. Сайт работает и без сервера: с диска сеть не трогаем,
   при ошибке, коде не 2xx или таймауте молча остаётся прежняя локальная логика.
   Обёртки: startScan, afterScan, p5list (разбор описания), render (подпись модели, шаги воронки),
   fxSave и A.resetRequest (запрос), favToggle (избранное), F.peEng (заявка на разбор), A.gAskOk (выбор исполнителя),
   ctxAuto и render (суть брифа и пояснения к командам от модели). */
(function () {
  'use strict';
  /* Обёртки держатся за функции чужих файлов. Нет функции: обёртка не ставится, остальное работает.
     Сбой одной обёртки не роняет ни другие, ни запуск страницы в zz-boot.js */
  const isFn = f => typeof f === 'function';
  const hook = (name, set) => { try { set(); } catch (e) { try { console.error('x-z-api: обёртка ' + name + ' не поставлена', e); } catch (x) {} } };
  try {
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
  const SYS_OK = typeof SYS_WORDS !== 'undefined' && Array.isArray(SYS_WORDS) ? SYS_WORDS.map(x => x[0]) : [];
  const CITY_OK = typeof CITY_WORDS !== 'undefined' && Array.isArray(CITY_WORDS) ? CITY_WORDS.map(x => x[0]) : [];
  let scanSeq = 0, pend = null;
  const PARSE_MS = 9000;
  function normAi(d) {
    if (!d || typeof d !== 'object') return null;
    const tasks = typeof sols === 'object' && sols ? okArr(d.tasks).filter(id => typeof id === 'string' && sols[id]).slice(0, 4) : [];
    const provider = ['deepseek', 'gigachat', 'yandex', 'rules'].includes(d.provider) ? d.provider : 'rules';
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
  /* разбор ставится только парой: без afterScan ответ модели некому дождаться */
  hook('startScan, afterScan', () => { if (typeof startScan !== 'function' || typeof afterScan !== 'function') return;
  const origStart = startScan;
  startScan = function () {
    const seq = ++scanSeq; pend = null;
    const r = origStart.apply(this, arguments);
    try {
      const w = String((S.form && S.form.words) || '').trim();
      if (!down && w.length >= 1 && !(S.task && !w)) {
        const p = {seq, done:false, ai:null, wait:null};
        p.prom = call('POST', 'parse', {text:w.slice(0, 2000), industry:curInd()}, PARSE_MS).then(d => { p.done = true; try { p.ai = normAi(d); } catch (e) { p.ai = null; } if (p.wait) p.wait(); });
        pend = p;
      }
    } catch (e) { pend = null; }
    return r;
  };
  const origAfter = afterScan;
  afterScan = function () {
    const p = pend, seq = scanSeq, self = this, args = arguments;
    const finish = () => {
      if (seq !== scanSeq || S.view !== 'scan') return; /* человек ушёл с экрана или начал новый разбор */
      pend = null;
      if (p && p.ai) { try { S.fx.ai = p.ai; applyAi(p.ai); } catch (e) {} }
      return origAfter.apply(self, args);
    };
    if (!p || p.seq !== seq || p.done) return finish();
    p.wait = finish; /* экран scan остаётся, пока ждём ответ; таймаут внутри call */
  };
  });
  hook('p5list', () => { if (typeof p5list !== 'function') return;
  const origP5 = p5list;
  p5list = function () {
    const base = origP5.apply(this, arguments);
    try { const list = p5ai(base); if (list) return list; } catch (e) {}
    return base;
  };
  });
  function p5ai(base) {
    const ai = S.fx && S.fx.ai;
    if (!Array.isArray(base) || !ai || !ai.tasks || !ai.tasks.length) return null;
    const out = [], add = (id, kind) => { if (sols[id] && !out.some(o => o.id === id)) out.push({id, kind}); };
    if (S.p5preset && base[0] && base[0].id === S.p5preset) add(base[0].id, base[0].kind);
    ai.tasks.forEach(id => add(id, 'text'));
    base.forEach(o => { if (o.kind !== 'prev') add(o.id, o.kind); });
    const list = out.slice(0, 4);
    if (S.task && sols[S.task] && !list.some(o => o.id === S.task)) list[Math.min(3, list.length)] = {id:S.task, kind:'prev'};
    return list;
  }

  /* ---------- 2, 7. подпись модели на выборе задач и шаги воронки ---------- */
  /* подпись называет ту модель, которая ответила на самом деле: имя приходит в поле provider */
  const PROV = {deepseek:'DeepSeek', gigachat:'GigaChat', yandex:'YandexGPT'};
  let lastView = null;
  hook('render: подпись модели и шаги', () => { if (typeof render !== 'function') return;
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
  });
  hook('A.gAskOk', () => { if (typeof A === 'undefined' || !A || !isFn(A.gAskOk)) return;
    const origAsk = A.gAskOk; A.gAskOk = function () { const r = origAsk.apply(this, arguments); try { if (S.fx.proj && S.fx.proj.chosen) ev('performer_chosen'); } catch (e) {} return r; }; });

  /* ---------- 3. запрос ---------- */
  /* Отложенная отправка: один PUT через 1,5 с после последнего изменения. Снимок, равный последнему отправленному
     или полученному с сервера, не шлём. Сравниваем по каноническому виду: база возвращает ключи в другом порядке */
  const REQ_MS = 1500;
  let reqSentC = null, reqWant = null, reqT = null;
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v);
  function reqFlush() { reqT = null; const w = reqWant; reqWant = null; if (down || !w || w.c === reqSentC) return; reqSentC = w.c; fire('PUT', 'request', w.body); }
  function reqQueue(snap) {
    if (down || !snap) return;
    const c = canon(snap);
    if (c === reqSentC) { if (reqT) { clearTimeout(reqT); reqT = null; } reqWant = null; return; }
    const body = reqBody(snap); if (tooBig(body)) return;
    reqWant = {c, body}; if (reqT) clearTimeout(reqT); reqT = setTimeout(reqFlush, REQ_MS);
  }
  /* уход со страницы до истечения задержки: отправляем сразу, fire переживает выгрузку */
  try { addEventListener('pagehide', () => { if (reqT) { clearTimeout(reqT); reqFlush(); } }); } catch (e) {}
  try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && reqT) { clearTimeout(reqT); reqFlush(); } }); } catch (e) {}
  /* сервер считает предел 200 КБ в байтах UTF-8, кириллица занимает два байта */
  const tooBig = json => { try { return new Blob([json]).size > 200 * 1024; } catch (e) { return json.length * 2 > 200 * 1024; } };
  const reqBody = snap => '{"snapshot":' + JSON.stringify(snap) + '}';
  hook('fxSave', () => { if (typeof fxSave !== 'function' || typeof fxSnap !== 'function') return;
    const origSave = fxSave;
    fxSave = function () { const r = origSave.apply(this, arguments); try { if (!down && S.request) reqQueue(fxSnap()); } catch (e) {} return r; }; });
  function reqDelete() { if (reqT) { clearTimeout(reqT); reqT = null; } reqWant = null; reqSentC = null; fire('DELETE', 'request', {}); }
  /* без оригинала обёртку не ставим: x-home.js показывает кнопку Начать заново только при A.resetRequest */
  hook('A.resetRequest', () => { if (typeof A === 'undefined' || !A || !isFn(A.resetRequest)) return;
    const origReset = A.resetRequest;
    A.resetRequest = function () { const r = origReset.apply(this, arguments); try { reqDelete(); } catch (e) {} return r; }; });
  /* адрес с ?reset x-flow.js уже стёр из строки адреса, исходный адрес помнит запись навигации */
  let resetAtLoad = false;
  try { const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const u = nav && nav.name ? new URL(nav.name) : null; resetAtLoad = /[?&]reset\b/.test(location.search) || !!(u && /[?&]reset\b/.test(u.search)); } catch (e) {}

  /* ---------- 4. избранное ---------- */
  const FAV_KEY = 'marshrut.fav';
  let favSent = null, favT = null;
  function favQueue() { if (down) return; if (favT) clearTimeout(favT);
    favT = setTimeout(() => { favT = null; const json = JSON.stringify({ids:S.fav.slice(0, 200)}); if (json === favSent) return; favSent = json; fire('PUT', 'favorites', JSON.parse(json)); }, 1000); }
  hook('favToggle', () => { if (typeof favToggle !== 'function' || typeof favHas !== 'function') return;
    const origFav = favToggle;
    favToggle = function (id) { let was = null; try { was = favHas(id); } catch (e) {} const r = origFav.apply(this, arguments);
      try { if (was === false && favHas(id)) ev('fav_added'); if (was !== null && was !== favHas(id)) favQueue(); } catch (e) {} return r; }; });

  /* ---------- 6. заявка на разбор с инженером ---------- */
  let leadSent = false;
  hook('F.peEng', () => { if (typeof F === 'undefined' || !F || !isFn(F.peEng)) return;
  const origEng = F.peEng;
  {
    F.peEng = function () { let was = true; try { was = !!S.eng.done; } catch (e) {} const r = origEng.apply(this, arguments);
      try { if (!was && S.eng.done && !leadSent) { leadSent = true; const e = S.eng;
        fire('POST', 'lead', {kind:'engineer', name:String(e.name || '').trim().slice(0, 80), phone:String(e.phone || '').trim().slice(0, 30), company:String(e.company || '').trim().slice(0, 120)}); } } catch (e) {}
      return r; };
    F.fxEng = F.peEng;
  }
  });

  /* ---------- 8. суть брифа и пояснения к командам от модели ----------
     Ответы помним в памяти по содержимому запроса: повторная отрисовка запрос не шлёт.
     Ответ вставляется, только если человек всё ещё на том же экране с теми же данными. До ответа и при отказе экран прежний. */
  const AI_MS = 12000;
  const memo = new Map(); /* ключ запроса -> {done, d} */
  let meDone = null; const meReady = new Promise(res => { meDone = res; }); /* запросы к модели ждут ответа на me: он ставит куку */
  const cut = (v, n) => { const s = v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); return s ? s.slice(0, n) : null; };
  /* POST с повтором при 429: у посетителя один вызов модели за раз */
  function ask(path, body) {
    if (down || typeof fetch !== 'function') return Promise.resolve(null);
    const until = now() + AI_MS;
    const once = () => {
      const left = until - now(); if (left < 300) return Promise.resolve(null);
      let ctl = null; try { ctl = new AbortController(); } catch (e) {}
      const t = setTimeout(() => { try { if (ctl) ctl.abort(); } catch (e) {} }, left);
      return fetch(API + path, {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json', 'Accept':'application/json'}, body:JSON.stringify(body), signal:ctl ? ctl.signal : undefined})
        .then(r => { clearTimeout(t); seen(r.status);
          if (r.status === 429 && until - now() > 2500) return new Promise(res => setTimeout(res, 1500)).then(once);
          return r.ok ? r.json().catch(() => null) : null; }, () => { clearTimeout(t); return null; });
    };
    return meReady.then(once).catch(() => null);
  }
  /* ответ позже AI_MS не показываем: место под него к этому времени уже убрано, вёрстка не должна прыгать */
  function remember(key, path, body, onDone) {
    if (memo.has(key)) return;
    const m = {done:false, d:null}; memo.set(key, m);
    if (memo.size > 40) memo.delete(memo.keys().next().value);
    const end = d => { if (m.done) return; m.done = true; m.d = d && typeof d === 'object' ? d : null; try { onDone(m.d); } catch (e) {} };
    setTimeout(() => end(null), AI_MS + 500);
    ask(path, body).then(end, () => end(null));
  }
  const got = key => { const m = memo.get(key); return m && m.done ? m.d : null; };

  /* сжатый бриф: то, что человек уже ввёл и выбрал */
  function briefBody() {
    try {
      const f = S.fx, set = qsetId(), answers = [];
      ['scope', 'scale', 'goal'].forEach(k => { const id = set + ':' + k, a = cut(ansText(id), 400); if (a) answers.push({q:cut(qSpec(id).lab, 200) || k, a}); });
      if (S.brief.systems.length) answers.push({q:'Программы', a:cut(S.brief.systems.join(', '), 400)});
      if (cut(S.brief.city, 100)) answers.push({q:'Город', a:cut(S.brief.city, 100)});
      const task = cut(fxMainLabel(), 200); if (!task) return null;
      return {text:cut(S.form.words, 2000) || '', industry:cut(secText(), 120), task, also:fxAlso().map(x => cut(x, 200)).filter(Boolean).slice(0, 6), answers:answers.slice(0, 6),
        budget:cut(budgetText(), 120), start:cut(ansText('start'), 120),
        company:{name:cut(f.company, 120), size:cut(f.ans.size, 60), role:cut(ansText('role'), 120), position:cut(posText(), 120)},
        loss:typeof S.loss === 'number' && isFinite(S.loss) && S.loss > 0 ? S.loss : null};
    } catch (e) { return null; }
  }
  const briefKey = () => { const b = briefBody(); return b ? {b, key:'brief:' + JSON.stringify(b)} : null; };
  const briefAi = () => { const k = briefKey(), d = k && got(k.key); return d && typeof d.summary === 'string' && d.summary.trim() && PROV[d.provider] ? d : null; };

  /* суть: текст модели вместо собранного сайтом, пока человек не правил его сам */
  hook('ctxAuto', () => { if (typeof ctxAuto !== 'function') return;
    const origCtx = ctxAuto;
    ctxAuto = function () { const base = origCtx.apply(this, arguments); try { const d = briefAi(); if (d) return d.summary.trim(); } catch (e) {} return base; }; });
  function ctxPaint() {
    const card = document.getElementById('fb-ctx'); if (!card || S.fx.edit === 'ctx') return;
    const d = briefAi(); if (!d) return;
    if (S.fx.ctx == null) {
      const p = card.querySelector('.fctx'), n = card.querySelector('.fctx-n'), text = d.summary.trim();
      if (p && p.textContent !== text) p.textContent = text;
      if (n) n.textContent = 'Суть сформулировала модель ' + PROV[d.provider] + '.';
    }
    morePaint(card, d);
  }
  /* разбор под сутью: наблюдения про компанию и вопросы к командам. Пустые списки: блока нет */
  const strs = (v, n) => okArr(v).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, n)).slice(0, 3);
  function morePaint(card, d) {
    const ins = strs(d.insights, 200), qs = strs(d.questions, 160), sig = JSON.stringify([d.provider, ins, qs]);
    const old = card.querySelector('.xz-more');
    if (old && old.getAttribute('data-sig') === sig) return;
    if (old) old.remove();
    if (!ins.length && !qs.length) return;
    const box = document.createElement('div'); box.className = 'xz-more'; box.setAttribute('data-sig', sig);
    box.style.cssText = 'margin:20px 0 0;padding:16px 0 0;border-top:1px solid #E3E7EF;max-width:40em;min-width:0;overflow-wrap:anywhere';
    const part = (title, list) => {
      if (!list.length) return;
      const h = document.createElement('h3'); h.textContent = title;
      h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:600;line-height:1.35;color:#262C40';
      const ul = document.createElement('ul'); ul.style.cssText = 'margin:0 0 16px;padding:0 0 0 20px;list-style:disc outside;font-size:16px;line-height:1.55;color:#262C40';
      list.forEach(x => { const li = document.createElement('li'); li.style.cssText = 'margin:0 0 6px;display:list-item;list-style:disc outside'; li.textContent = x; ul.appendChild(li); });
      box.appendChild(h); box.appendChild(ul);
    };
    part('Что важно в вашей ситуации', ins);
    part('Что спросить у команд', qs);
    const n = document.createElement('p'); n.className = 'fctx-n'; n.style.marginTop = '0'; n.textContent = 'Разбор подготовила модель ' + PROV[d.provider] + '.';
    box.appendChild(n);
    card.appendChild(box);
  }
  function briefKick() {
    if (down) return;
    const k = briefKey(); if (!k) return;
    remember(k.key, 'brief', k.b, () => { const cur = briefKey(); if (cur && cur.key === k.key && (S.view === 'ready' || S.view === 'fproj')) ctxPaint(); });
  }

  /* команды: что сайт уже показывает о каждой */
  const OUTCOME = {full:'цель достигнута', partial:'цель достигнута частично', missed:'цель не достигнута'};
  function matchKey() {
    try {
      const r = S.request, b = briefBody(); if (!r || !b) return null;
      const candidates = r.to.map(id => perf[id]).filter(Boolean).slice(0, 6).map(p => {
        const list = fxProjects(p, r).slice(0, 3), m = (r.match || {})[p.id];
        /* итог проекта словами карточки: модель не должна выдавать недостигнутую цель за успех */
        const line = c => `${c.client}: ${c.title || c.metric}. ${c.metric}: было ${num(c.base)} ${c.unit}, стало ${num(c.fact)} ${c.unit}, ${OUTCOME[c.outcome] || 'итог не указан'}${c.solution === r.task ? ', такая же задача' : ''}`;
        const about = [p.about, p.city ? 'Город: ' + p.city : '', Array.isArray(p.stack) && p.stack.length ? 'Работает с программами: ' + p.stack.join(', ') : ''].filter(Boolean).join('. ');
        return {id:p.id, name:cut(p.name, 120), about:cut(about, 400),
          project:list.length ? cut(list.map(line).join(' | '), 900) : null,
          match:typeof m === 'number' ? Math.round(m) : null};
      });
      if (!candidates.length) return null;
      const body = Object.assign({}, b, {candidates});
      return {body, key:'match:' + JSON.stringify(body)};
    } catch (e) { return null; }
  }
  /* место под пояснение одной высоты и до ответа, и после: строки не сдвигают вёрстку */
  const WHY_CSS = 'margin:14px 0 0;padding:10px 14px;border-radius:12px;background:var(--wash,#F3F5F9);font-size:15px;line-height:1.45;color:#262C40;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box';
  /* место под пояснение держим заранее: на узком экране текст занимает 4-5 строк, иначе карточки ниже прыгают */
  const whyMin = () => ';min-height:' + (innerWidth < 480 ? 124 : innerWidth < 760 ? 86 : 63) + 'px';
  function teamsPaint() {
    if (S.view !== 'fproj' || !S.fx.proj || S.fx.proj.tab !== 'offers') return;
    const k = matchKey(); if (!k) return;
    const m = memo.get(k.key), wait = !!(m && !m.done), d = m && m.done ? m.d : null;
    const ok = !!(d && PROV[d.provider] && d.reasons && typeof d.reasons === 'object');
    k.body.candidates.forEach(c => {
      const row = document.getElementById('row-' + c.id), top = row && row.querySelector('.grw-top'); if (!top) return;
      const cur = row.querySelector('.xz-why');
      if (wait) {
        if (cur) return;
        const box = document.createElement('div'); box.className = 'xz-why xz-wait'; box.setAttribute('aria-hidden', 'true');
        box.style.cssText = WHY_CSS + whyMin() + ';color:#8A91A5'; box.textContent = 'Подбираем пояснение...';
        top.insertAdjacentElement('afterend', box); return;
      }
      if (cur && cur.classList.contains('xz-wait')) cur.remove();
      if (!ok || row.querySelector('.xz-why')) return;
      const why = typeof d.reasons[c.id] === 'string' ? d.reasons[c.id].trim().slice(0, 200) : '', pick = d.pick === c.id;
      if (!why && !pick) return;
      const box = document.createElement('div'); box.className = 'xz-why';
      box.style.cssText = WHY_CSS + whyMin();
      if (pick) { const t = document.createElement('p'); t.style.cssText = 'margin:0 0 4px;font-weight:600;color:var(--pine,#1E5A3C)'; t.textContent = PROV[d.provider] + ' советует начать с неё'; box.appendChild(t); }
      if (why) { const t = document.createElement('p'); t.style.margin = '0'; const b = document.createElement('b'); b.textContent = 'Почему подходит: '; t.appendChild(b); t.appendChild(document.createTextNode(why)); box.appendChild(t); }
      top.insertAdjacentElement('afterend', box);
    });
  }
  function teamsKick() {
    if (down) return;
    const k = matchKey(); if (!k) return;
    remember(k.key, 'match', k.body, () => { const cur = matchKey(); if (cur && cur.key === k.key) teamsPaint(); });
    teamsPaint();
  }
  hook('render: суть брифа и команды', () => { if (typeof render !== 'function') return;
  const origRender2 = render;
  render = function () {
    const r = origRender2.apply(this, arguments);
    try {
      if (S.view === 'fgen' || S.view === 'ready' || (S.view === 'fproj' && S.fx.proj && S.fx.proj.tab === 'brief')) briefKick();
      if (S.view === 'ready' || S.view === 'fproj') ctxPaint();
      if (S.view === 'fproj' && S.request) { teamsKick(); teamsPaint(); }
    } catch (e) {}
    return r;
  };
  });

  /* ---------- 5. восстановление при загрузке: первая отрисовка сервер не ждёт ---------- */
  const calmInput = () => { const a = document.activeElement; return !(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); };
  function boot() {
    if (down) { meDone(); return; }
    /* сначала me: его ответ ставит куку hvid, остальные запросы идут уже с ней */
    call('GET', 'me', undefined, 8000, true).then(me => {
      meDone();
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
        const local = raw && typeof fxLoad === 'function' ? fxLoad() : null;
        /* свой снимок шлём, только если он отличается от того, что сервер уже помнит */
        if (local) { const c = canon(local), json = reqBody(local);
          if (me.request && typeof me.request === 'object' && canon(me.request) === c) reqSentC = c;
          else if (!tooBig(json)) { reqSentC = c; fire('PUT', 'request', json); } }
        /* снимок с сервера кладём, только пока человек на главной и своего запроса ещё не начал:
           иначе старый запрос воскрес бы при следующей загрузке поверх нового пути */
        else if (me.request && typeof me.request === 'object' && S.view === 'home' && !S.request && typeof fxLoad === 'function' && typeof fxRestore === 'function') {
          try { localStorage.setItem('horda.request', JSON.stringify(me.request)); } catch (e) {}
          const d = fxLoad();
          if (!d) { try { localStorage.removeItem('horda.request'); } catch (e) {} }
          else { reqSentC = canon(d);
            try { fxRestore(d); } catch (e) { S.request = null; }
            redraw = true; }
        }
      }
      /* экраны вопросов не трогаем; главная, кейсы и прочие страницы перерисовываются, чтобы показать избранное и кнопку Мой запрос */
      if (redraw && !(typeof isFocus === 'function' && isFocus()) && calmInput()) { try { render(); } catch (e) {} }
    });
  }
  setTimeout(boot, 0);
  } catch (e) { try { console.error('x-z-api: связь с сервером выключена', e); } catch (x) {} }
})();
