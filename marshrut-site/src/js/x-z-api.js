/* ---------- связь с сервером: договор marshrut/docs/work/API-v12.md ----------
   Всё в одной обёртке, наружу ничего не выходит. Сайт работает и без сервера: с диска сеть не трогаем,
   при ошибке, коде не 2xx или таймауте молча остаётся прежняя локальная логика.
   Обёртки: startScan, afterScan, p5list (разбор описания), render (подпись модели, шаги воронки),
   fxSave и A.resetRequest (запрос), favToggle (избранное), F.peEng (заявка на разбор), A.gAskOk (выбор исполнителя),
   ctxAuto и render (суть брифа и пояснения к командам от модели),
   vQ, qSpec и A.fp5Next (вопросы под описание от модели), resetPath, fxSnap и fxRestore (подписи задач и вопросы модели
   переживают обновление страницы и возвращаются к обычным при новом пути). */
(function () {
  'use strict';
  /* Обёртки держатся за функции чужих файлов. Нет функции: обёртка не ставится, остальное работает.
     Сбой одной обёртки не роняет ни другие, ни запуск страницы в zz-boot.js */
  const isFn = f => typeof f === 'function';
  let qHold = false; /* A.fp5Next подставляет свою формулировку задачи: вопросы попросим после этого */
  const hook = (name, set) => { try { set(); } catch (e) { try { console.error('x-z-api: обёртка ' + name + ' не поставлена', e); } catch (x) {} } };
  try {
  const API = '/api/v12/';
  let down = !(location.protocol === 'http:' || location.protocol === 'https:');
  const now = () => Date.now();
  const okArr = v => Array.isArray(v) ? v : [];
  const curInd = () => { try { const v = S.industry || (S.brief && S.brief.industry) || null; return typeof v === 'string' ? v : null; } catch (e) { return null; } };
  /* отрасль, которую выбрал сам человек (сектор, отрасль вручную, кейс). Догадку сайта по словам серверу не шлём:
     он принял бы её за выбор, и модель её уже не исправит */
  const pickedInd = () => { try {
    if (typeof S.industry === 'string' && S.industry) return S.industry;
    const b = S.brief && S.brief.industry; if (typeof b !== 'string' || !b) return null;
    return (S.nk && S.nk.sector) || (S.auto && S.auto.industry === 'case') ? b : null; } catch (e) { return null; } };
  const cut = (v, n) => { const s = v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); return s ? s.slice(0, n).trim() : null; };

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
    const known = typeof sols === 'object' && sols ? sols : null;
    const tasks = known ? okArr(d.tasks).filter(id => typeof id === 'string' && known[id]).slice(0, 4) : [];
    const provider = ['model', 'deepseek', 'gigachat', 'yandex', 'rules'].includes(d.provider) ? d.provider : 'rules';
    /* карточки задач словами заказчика: только от модели, id из каталога, без повторов, не больше трёх */
    const cards = [];
    if (known && provider !== 'rules') okArr(d.cards).forEach(c => {
      if (!c || typeof c !== 'object' || cards.length >= 3) return;
      const label = cut(c.label, 90);
      if (typeof c.id !== 'string' || !known[c.id] || !label || cards.some(x => x.id === c.id)) return;
      cards.push({id:c.id, label, sub:cut(c.sub, 160) || '', near:c.near === true}); });
    return {tasks, cards, niche:cut(d.niche, 80), systems:okArr(d.systems).filter(x => typeof x === 'string'), city:typeof d.city === 'string' ? d.city : null,
      industry:typeof d.industry === 'string' ? d.industry : null, loss:typeof d.loss === 'number' && isFinite(d.loss) ? d.loss : null, off:d.off === true && provider !== 'rules', provider};
  }
  /* подписи карточек: сайт читает их из QBANK.tasks_meta, поэтому на время пути кладём туда слова модели и помним прежние.
     Прежние возвращаются при новом разборе, при сбросе пути и когда карточек от модели нет */
  const metaOrig = new Map();
  const metaTab = () => { try { return typeof QBANK === 'object' && QBANK && QBANK.tasks_meta && typeof QBANK.tasks_meta === 'object' ? QBANK.tasks_meta : null; } catch (e) { return null; } };
  function metaBack() { const tm = metaTab(); if (tm) metaOrig.forEach((v, id) => { if (v === undefined) delete tm[id]; else tm[id] = v; }); metaOrig.clear(); }
  function metaSync() {
    metaBack();
    const tm = metaTab(), ai = S.fx && S.fx.ai; if (!tm || !ai || !okArr(ai.cards).length) return;
    ai.cards.forEach(c => { if (!metaOrig.has(c.id)) metaOrig.set(c.id, tm[c.id]); tm[c.id] = {label:c.label, sub:c.sub}; });
  }
  /* Сайт дописывает текст задачи Другое в описание и не убирает его, когда отметку сняли.
     Модели шлём описание без него: иначе снятая задача всплывает в вопросах и в брифе */
  function words() {
    let w = String((S.form && S.form.words) || '');
    try { const t = String(S.p5text || '').trim();
      if (t.length >= 3 && S.fx && !okArr(S.fx.tasks).includes('__own')) [t.charAt(0).toUpperCase() + t.slice(1), t].some(x => { const i = w.lastIndexOf(x); if (i < 0) return false; w = w.slice(0, i) + w.slice(i + x.length); return true; });
    } catch (e) {}
    return cut(w, 2000) || '';
  }
  /* Точного типа работ под задачу в каталоге нет: модель пометила карточку как ближайший тип, или человек вписал задачу сам.
     Типовая цена, срок, окупаемость и слова такая же задача для неё были бы от другой работы: их не показываем */
  function nearTask() {
    try { const f = S.fx; if (!f) return false;
      if (f.ownTask) return true;
      const c = f.ai && okArr(f.ai.cards).find(x => x.id === S.task); return !!(c && c.near); } catch (e) { return false; }
  }
  const SYS_STRICT = {
    'Почта': w => /почт(?!и(?![а-яё])|ен)/i.test(w),
    /* без просмотра назад (?<!): старый WebKit на iOS ниже 16.4 не разбирает такие выражения, и весь общий скрипт сайта не запускается */
    'amoCRM': w => /amo\s?crm|(?:^|[^а-яёa-z])амо(?![а-яёa-z])/i.test(w),
    'iiko': w => /iiko|(?:^|[^а-яё])айко(?![а-яё])/i.test(w),
    'МойСклад': w => /мойсклад/i.test(w) || /Мой\s?Склад/.test(w),
  };
  /* из ответа берём только то, что сайт знает, и только туда, где сейчас пусто */
  function applyAi(ai) {
    const b = S.brief; if (!S.auto) S.auto = {};
    /* сайт ищет программы по буквам и находит их внутри других слов: Почту в почти, amoCRM в само, iiko в Майкоп, МойСклад в мой склад.
       Догадку сайта оставляем, только если программа названа в нынешнем описании отдельным словом. Выбранное руками не трогаем */
    try { if (S.auto.systems) { const w = String(S.form.words || '');
      b.systems = b.systems.filter(n => { const row = typeof SYS_WORDS !== 'undefined' && Array.isArray(SYS_WORDS) ? SYS_WORDS.find(x => x[0] === n) : null;
        return (!row || row[1].test(w)) && (!SYS_STRICT[n] || SYS_STRICT[n](w)); });
      if (!b.systems.length) S.auto.systems = false; } } catch (e) {}
    if (!b.systems.length) { const sys = SYS_OK.filter(n => ai.systems.some(x => x.trim().toLowerCase() === n.toLowerCase())); if (sys.length) { b.systems = sys; S.auto.systems = true; } }
    if (!String(b.city || '').trim() && ai.city) { const c = CITY_OK.find(n => n.toLowerCase() === ai.city.trim().toLowerCase()); if (c) { b.city = c; S.auto.city = true; } }
    /* отрасль: выбор человека (сектор или отрасль вручную) и отрасль из кейса не трогаем; догадку сайта по словам модель заменяет */
    if (ai.industry && inds[ai.industry] && !S.industry && !(S.nk && S.nk.sector) && S.auto.industry !== 'case') { b.industry = ai.industry; S.auto.industry = true; }
    if (S.loss == null && S.fx.lossSrc !== 'input' && ai.loss && ai.loss >= 1000 && ai.loss <= 1e8) { S.loss = Math.round(ai.loss); S.fx.lossSrc = 'text'; }
  }
  /* разбор ставится только парой: без afterScan ответ модели некому дождаться */
  hook('startScan, afterScan', () => { if (typeof startScan !== 'function' || typeof afterScan !== 'function') return;
  const origStart = startScan;
  startScan = function () {
    const seq = ++scanSeq; pend = null;
    try { if (S.fx) S.fx.ai = null; metaBack(); } catch (e) {}
    const r = origStart.apply(this, arguments);
    try {
      const w = String((S.form && S.form.words) || '').trim();
      if (!down && w.length >= 1 && !(S.task && !w)) {
        const p = {seq, done:false, ai:null, wait:null};
        p.prom = call('POST', 'parse', {text:w.slice(0, 2000), industry:pickedInd()}, PARSE_MS).then(d => { p.done = true; try { p.ai = normAi(d); } catch (e) { p.ai = null; } if (p.wait) p.wait(); });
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
      try { metaSync(); } catch (e) {}
      const r = origAfter.apply(self, args);
      /* задачи в описании нет: сайт всё равно отметил первую строку общего списка. Отметку снимаем, человек выберет сам */
      try { if (S.fx.ai && S.fx.ai.off && S.view === 'pick5' && !S.p5preset && !okArr(S.fx.tasks).includes('__own')) { S.fx.tasks = []; render(); } } catch (e) {}
      try { qAhead(); } catch (e) {} /* вопросы под первую карточку просим заранее, пока человек читает экран задач */
      return r;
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
    if (!Array.isArray(base) || !ai) return null;
    const cards = okArr(ai.cards), tasks = okArr(ai.tasks);
    /* запрос не по адресу: слова из описания задачу не выбирают, остаётся общий список */
    if (ai.off) { const rest = base.filter(o => o.kind !== 'text'), all = rest.concat(base.filter(o => o.kind === 'text')); return all.slice(0, 4).map(o => ({id:o.id, kind:o.kind === 'text' ? 'common' : o.kind})); }
    if (!cards.length && !tasks.length) return null;
    const out = [], add = (id, kind) => { if (sols[id] && !out.some(o => o.id === id)) out.push({id, kind}); };
    if (S.p5preset && base[0] && base[0].id === S.p5preset) add(base[0].id, base[0].kind);
    /* модель назвала задачи сама: показываем только их, правилами до четырёх не добиваем */
    if (cards.length) { cards.forEach(c => add(c.id, 'text')); if (cards.length === 1) tasks.slice(0, 3).forEach(id => add(id, 'text')); }
    else { tasks.forEach(id => add(id, 'text')); base.forEach(o => { if (o.kind !== 'prev') add(o.id, o.kind); }); }
    const list = out.slice(0, 4);
    if (S.task && sols[S.task] && !list.some(o => o.id === S.task)) list[Math.min(3, list.length)] = {id:S.task, kind:'prev'};
    return list;
  }

  /* ---------- 2, 7. подпись модели на выборе задач и шаги воронки ---------- */
  /* подпись называет ту модель, которая ответила на самом деле: имя приходит в поле provider */
  const PROV = {model:1, deepseek:1, gigachat:1, yandex:1}; /* ответила модель, а не правила */
  const P5_TAIL = 'В рабочей версии их подбирает языковая модель.', QVIEW = /^fq[123]$/;
  const P5_OFF = 'В описании не нашлось задачи, с которой помогают команды площадки. Здесь автоматизируют работу компании: заявки, документы, учёт, прогнозы. Кредиты, закупки, найм и разработку сайтов здесь не подбирают. Отметьте в списке то, что ближе, или вернитесь и опишите, что именно мешает работе.';
  let lastView = null;
  hook('render: подпись модели и шаги', () => { if (typeof render !== 'function') return;
  const origRender = render;
  render = function () {
    const r = origRender.apply(this, arguments);
    try {
      const ai = S.fx && S.fx.ai;
      if (S.view === 'pick5' && ai && PROV[ai.provider]) {
        const pg = document.querySelector('#app .fpage'), sub = pg && pg.querySelector('.fsub');
        /* кто именно разбирал описание, на экране не пишем. Строка нужна только когда задача в описании не нашлась */
        const none = !okArr(ai.cards).length && !okArr(ai.tasks).length;
        if (pg && none && !document.getElementById('xz-prov')) { const n = document.createElement('p'); n.className = 'fnote'; n.id = 'xz-prov';
          n.textContent = ai.off ? P5_OFF : 'В описании не нашлось задачи. Ниже общий список: отметьте подходящее или вернитесь и опишите подробнее.';
          if (sub) sub.insertAdjacentElement('afterend', n); else pg.appendChild(n);
          pg.querySelectorAll('.fnote').forEach(x => { if (x !== n && /подобраны по вашему описанию/i.test(x.textContent)) x.remove(); }); }
        /* модель уже ответила: обещание про рабочую версию на этом экране неправда */
        if (pg) pg.querySelectorAll('.fnote').forEach(n => { const t = n.textContent, i = t.indexOf(P5_TAIL); if (n.id !== 'xz-prov' && i >= 0) n.textContent = (t.slice(0, i) + t.slice(i + P5_TAIL.length)).trim(); });
      }
      if (QVIEW.test(S.view)) qNotes();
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
  /* POST с повтором при 429: у посетителя один вызов модели за раз */
  function ask(path, body, ms) {
    if (down || typeof fetch !== 'function') return Promise.resolve(null);
    const until = now() + (ms || AI_MS);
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
      return {text:words(), industry:cut(secText(), 120), task, also:fxAlso().map(x => cut(x, 200)).filter(Boolean).slice(0, 6), answers:answers.slice(0, 6),
        budget:cut(budgetText(), 120), start:cut(ansText('start'), 120),
        company:{name:cut((siteOf() || {}).name || f.company, 120), about:cut((siteOf() || {}).about, 160), size:cut(f.ans.size, 60), role:cut(ansText('role'), 120), position:cut(posText(), 120)},
        loss:typeof S.loss === 'number' && isFinite(S.loss) && S.loss > 0 ? Math.min(S.loss, 1e10) : null};
    } catch (e) { return null; }
  }
  /* сумма потерь в ключ не входит: человек вписал её на брифе, а суть при этом молча переписываться не должна */
  const noLoss = b => Object.assign({}, b, {loss:null, company:Object.assign({}, b.company, {name:null})});
  const briefKey = () => { const b = briefBody(); return b ? {b, key:'brief:' + JSON.stringify(noLoss(b))} : null; };
  const briefAi = () => { const k = briefKey(), d = k && got(k.key); return d && typeof d.summary === 'string' && d.summary.trim() && PROV[d.provider] ? d : null; };

  /* суть: текст модели вместо собранного сайтом, пока человек не правил его сам */
  hook('ctxAuto', () => { if (typeof ctxAuto !== 'function') return;
    const origCtx = ctxAuto;
    ctxAuto = function () { const base = origCtx.apply(this, arguments); try { const d = briefAi(); if (d) return d.summary.trim(); } catch (e) {} return base; }; });
  let lastBrief = null, ctxWas = null; /* последний ответ модели и текст сайта, который закрыли на время ожидания */
  function ctxPaint() {
    const card = document.getElementById('fb-ctx'); if (!card || S.fx.edit === 'ctx') return;
    const d = briefAi();
    if (!d) {
      /* ответ в пути: вместо склеенного текста показываем прежнюю суть модели или строку ожидания; при отказе возвращаем текст сайта */
      if (S.fx.ctx != null) return;
      const k = briefKey(), m = k && memo.get(k.key), wait = !!(m && !m.done), p = card.querySelector('.fctx'), n = card.querySelector('.fctx-n');
      if (wait && p && !card.getAttribute('data-xzw')) {
        ctxWas = {p:p.textContent, n:n ? n.textContent : ''}; card.setAttribute('data-xzw', '1');
        p.textContent = lastBrief ? lastBrief.summary.trim() : 'Формулируем суть вашими словами...';
        if (n) n.textContent = lastBrief ? 'Уточняем суть под ваши правки, несколько секунд.' : 'Несколько секунд.';
        if (lastBrief) morePaint(card, lastBrief);
      } else if (!wait && card.getAttribute('data-xzw') && ctxWas) {
        card.removeAttribute('data-xzw'); if (p) p.textContent = ctxWas.p; if (n) n.textContent = ctxWas.n;
        const old = card.querySelector('.xz-more'); if (old) old.remove();
      }
      return;
    }
    lastBrief = d;
    /* ответ пришёл: строку ожидания под сутью меняем обратно на подпись сайта */
    if (card.getAttribute('data-xzw')) { card.removeAttribute('data-xzw'); const w = card.querySelector('.fctx-n'); if (w && ctxWas) w.textContent = ctxWas.n; }
    if (S.fx.ctx == null) {
      const p = card.querySelector('.fctx'), n = card.querySelector('.fctx-n'), text = d.summary.trim();
      if (p && p.textContent !== text) p.textContent = text;
    }
    morePaint(card, d);
  }
  /* разбор под сутью: наблюдения про компанию и вопросы к командам. Пустые списки: блока нет */
  const strs = (v, n) => okArr(v).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, n)).slice(0, 3);
  /* постановка для исполнителя: три строки от модели, каждая со своей подписью */
  const specOf = d => { const s = d && d.spec; if (!s || typeof s !== 'object') return [];
    return [['Сейчас', s.now], ['Нужно', s.need], ['Готово, если', s.done]].map(x => [x[0], typeof x[1] === 'string' ? cut(x[1], 260) : null]).filter(x => x[1]); };
  function specWrap(sp) {
    const wrap = document.createElement('div'); wrap.className = 'xz-spec'; wrap.style.cssText = 'margin:0 0 16px;font-size:16px;line-height:1.55;color:#262C40';
    sp.forEach(x => { const p = document.createElement('p'); p.style.margin = '0 0 6px'; const b = document.createElement('b'); b.style.fontWeight = '600'; b.textContent = x[0] + ': ';
      p.appendChild(b); p.appendChild(document.createTextNode(x[1])); wrap.appendChild(p); });
    return wrap;
  }
  /* страница Так ваш бриф видят исполнители: постановка стоит в самом брифе, исполнителю есть с чем работать */
  function seenPaint() {
    const art = document.querySelector('#app .gseen .gsb'); if (!art) return;
    /* окупаемость по чужому типу работ не считаем: вместо пустой строки исполнитель видит сумму потерь, если заказчик её назвал */
    try { if (nearTask()) art.querySelectorAll('.gsb-l > div').forEach(row => { const dt = row.querySelector('dt'), dd = row.querySelector('dd');
      if (!dt || !dd || dt.textContent !== 'Прогноз окупаемости') return;
      if (typeof S.loss === 'number' && S.loss > 0 && typeof rub === 'function') { dt.textContent = 'Во что обходится проблема'; dd.textContent = rub(S.loss) + ' в месяц, со слов заказчика'; } else row.remove(); }); } catch (e) {}
    /* главная обещает, что бриф читают целиком: дописываем то, чего в этом списке нет */
    try { const list = art.querySelector('.gsb-l'), b = list && !list.querySelector('.xz-row') ? briefBody() : null;
      if (b) { const add = (k, v) => { if (!v) return; const row = document.createElement('div'); row.className = 'xz-row';
          const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v.charAt(0).toUpperCase() + v.slice(1); row.appendChild(dt); row.appendChild(dd); list.appendChild(row); };
        add('Следом', (b.also || []).join('; '));
        (b.answers || []).forEach(x => { if (x.q !== 'Программы' && x.q !== 'Город') add(x.q, x.a); });
        add('Сотрудников', b.company && b.company.size); } } catch (e) {}
    try { const st = siteOf(), list = art.querySelector('.gsb-l');
      /* в строке Компания вместо адреса сайта стоит название с этого сайта */
      if (st && st.name && list) list.querySelectorAll(':scope > div').forEach(row => { const dt = row.querySelector('dt'), dd = row.querySelector('dd');
        if (dt && dd && dt.textContent.trim() === 'Компания' && dd.textContent.trim().toLowerCase() === st.q.toLowerCase()) dd.textContent = st.name + ', ' + st.host; });
      if (st && st.about && list && !list.querySelector('.xz-site-row')) { const row = document.createElement('div'); row.className = 'xz-site-row';
        const dt = document.createElement('dt'); dt.textContent = 'О компании'; const dd = document.createElement('dd'); dd.textContent = st.about.charAt(0).toUpperCase() + st.about.slice(1) + ' (с сайта ' + st.host + ')';
        row.appendChild(dt); row.appendChild(dd); list.appendChild(row); } } catch (e) {}
    const d = briefAi(), sp = d ? specOf(d) : [], sig = JSON.stringify(sp), old = art.querySelector('.xz-seen');
    if (old && old.getAttribute('data-sig') === sig) return;
    if (old) old.remove();
    if (!sp.length) return;
    const box = document.createElement('div'); box.className = 'xz-seen'; box.setAttribute('data-sig', sig);
    box.style.cssText = 'margin:18px 0 4px;padding:16px 0 0;border-top:1px solid #E3E7EF;min-width:0;overflow-wrap:anywhere';
    const h = document.createElement('h3'); h.textContent = 'Постановка'; h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:600;line-height:1.35;color:#262C40';
    box.appendChild(h); box.appendChild(specWrap(sp));
    const list = art.querySelector('.gsb-l'); if (list) list.insertAdjacentElement('afterend', box); else art.appendChild(box);
  }
  function morePaint(card, d) {
    const sp = specOf(d), ins = strs(d.insights, 200), qs = strs(d.questions, 160), sig = JSON.stringify([d.provider, sp, ins, qs]);
    const old = card.querySelector('.xz-more');
    if (old && old.getAttribute('data-sig') === sig) return;
    if (old) old.remove();
    if (!sp.length && !ins.length && !qs.length) return;
    const box = document.createElement('div'); box.className = 'xz-more'; box.setAttribute('data-sig', sig);
    box.style.cssText = 'margin:20px 0 0;padding:16px 0 0;border-top:1px solid #E3E7EF;max-width:40em;min-width:0;overflow-wrap:anywhere';
    const head = title => { const h = document.createElement('h3'); h.textContent = title;
      h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:600;line-height:1.35;color:#262C40'; return h; };
    if (sp.length) { box.appendChild(head('Постановка для исполнителя')); box.appendChild(specWrap(sp)); }
    const part = (title, list) => {
      if (!list.length) return;
      const h = head(title);
      const ul = document.createElement('ul'); ul.style.cssText = 'margin:0 0 16px;padding:0 0 0 20px;list-style:disc outside;font-size:16px;line-height:1.55;color:#262C40';
      list.forEach(x => { const li = document.createElement('li'); li.style.cssText = 'margin:0 0 6px;display:list-item;list-style:disc outside'; li.textContent = x; ul.appendChild(li); });
      box.appendChild(h); box.appendChild(ul);
    };
    part('Что важно в вашей ситуации', ins);
    part('Что спросить у команд', qs);
    card.appendChild(box);
  }
  /* карточку задачи назвала модель, а цена и срок в прогнозе взяты по типу работ из каталога: говорим об этом прямо под блоком */
  const CAST_ID = 'xz-cast';
  const NEAR_CAST = 'Готового типа работ под такую задачу в каталоге нет. Типовую цену и окупаемость не показываем: они были бы от другой работы. Цену и срок назовут команды в ответ на бриф.';
  /* окупаемость по бюджету, который назвал заказчик: его бюджет делим на возврат в месяц из расчёта. Считает код, модель чисел не называет */
  function budgetPay() {
    try {
      const b = S.budget; if (!b || b.mode !== 'range' || typeof pos2rub !== 'function' || typeof calc !== 'function' || !(S.loss > 0) || !sols[S.task]) return '';
      const lo = pos2rub(b.lo), hi = pos2rub(b.hi), c = calc(S.task, S.loss); if (!c || !c.ret || !c.ret[0] || !c.ret[1] || !(hi > 0)) return '';
      /* бюджет ниже цены похожих работ: окупаемость по нему была бы обманчиво короткой */
      if (hi < sols[S.task].price.min) return '';
      const a = Math.max(0.1, Math.round(lo / c.ret[1] * 10) / 10), z = Math.max(a, Math.round(hi / c.ret[0] * 10) / 10);
      return 'При вашем бюджете ' + range(lo, hi) + ': окупаемость ' + (a > 36 ? 'дольше 3 лет' : a === z ? num(a) + ' мес' : 'от ' + num(a) + ' до ' + (z > 36 ? '3 лет и дольше' : num(z) + ' мес')) + '.';
    } catch (e) { return ''; }
  }
  function budgetLine(cast) {
    const text = budgetPay(); let n = cast.querySelector('.xz-bpay');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('p'); n.className = 'xz-bpay';
      n.style.cssText = 'font-size:15px;line-height:1.5;color:rgba(255,255,255,.86);margin:10px 0 0;overflow-wrap:anywhere';
      const top = cast.querySelector('.fcast-top'); if (top) top.insertAdjacentElement('afterend', n); else cast.appendChild(n); }
    if (n.textContent !== text) n.textContent = text;
  }
  function castNote() {
    const old = document.getElementById(CAST_ID), cast = document.getElementById('fb-cast');
    if (cast) budgetLine(cast);
    if (cast && nearTask()) {
      if (old) old.remove();
      const h = cast.querySelector('#fbh-cast'); if (h && h.textContent !== 'Оценка по похожему типу работ') h.textContent = 'Оценка по похожему типу работ';
      let label = ''; try { const was = metaOrig.has(S.task) ? metaOrig.get(S.task) : null; label = cut((was && was.label) || (sols[S.task] ? sols[S.task].title : ''), 120) || ''; } catch (e) {}
      const text = 'Точного типа работ под вашу задачу в каталоге нет. Цена, срок и окупаемость ниже посчитаны по ближайшему типу' + (label ? ': ' + (/^[А-ЯЁ][а-яё]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label).replace(/[.!?]+$/, '') : '') + '. Это ориентир, точные назовут команды.';
      let p = cast.querySelector('.xz-near');
      if (!p) { p = document.createElement('p'); p.className = 'xz-near';
        p.style.cssText = 'font-size:15px;line-height:1.5;color:rgba(255,255,255,.78);margin:8px 0 12px;max-width:44em;overflow-wrap:anywhere';
        const head = cast.querySelector('.fcard-h'); if (head) head.insertAdjacentElement('afterend', p); else cast.insertBefore(p, cast.firstChild); }
      if (p.textContent !== text) p.textContent = text;
      return;
    }
    let text = '';
    try { const was = metaOrig.has(S.task) ? metaOrig.get(S.task) : null, base = cut((was && was.label) || (metaOrig.has(S.task) && sols[S.task] ? sols[S.task].title : ''), 120);
      const cur = cut((metaTab() || {})[S.task] && metaTab()[S.task].label, 120);
      if (cast && base && cur && base !== cur) text = 'Цена и срок взяты из каталога для похожего типа работ: ' + (/^[А-ЯЁ][а-яё]/.test(base) ? base.charAt(0).toLowerCase() + base.slice(1) : base).replace(/[.!?]+$/, '') + '. Точные назовут команды.'; } catch (e) { text = ''; }
    if (!text) { if (old) old.remove(); return; }
    if (old && old.previousElementSibling === cast) { if (old.textContent !== text) old.textContent = text; return; }
    if (old) old.remove();
    const n = document.createElement('p'); n.id = CAST_ID; n.className = 'fnote';
    n.style.cssText = 'margin:-8px 0 -4px;padding:0 4px;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere';
    n.textContent = text; cast.insertAdjacentElement('afterend', n);
  }
  /* бюджет: для ближайшего типа вилку из каталога заранее не ставим и ориентир по чужой работе не называем */
  hook('presetBudget', () => { if (typeof presetBudget !== 'function') return;
    const origPreset = presetBudget;
    presetBudget = function () { const r = origPreset.apply(this, arguments); try { if (S.view !== 'budget' && nearTask()) S.budget.mode = 'none'; } catch (e) {} return r; }; });
  hook('V.budget', () => { if (typeof V === 'undefined' || !V || !isFn(V.budget)) return;
    const origBudget = V.budget;
    V.budget = function () { try { if (S.budget && S.budget.mode === null && nearTask()) S.budget.mode = 'none'; } catch (e) {} return origBudget.apply(this, arguments); }; });
  function budgetFix() {
    if (!nearTask()) return;
    const tip = document.querySelector('#app .ftip'); if (!tip || tip.querySelector('.xz-bnear')) return;
    const n = document.createElement('p'); n.className = 'xz-bnear'; n.style.cssText = 'font-size:13px;line-height:1.45;color:var(--mute,#565D75);margin:0 0 8px';
    n.textContent = 'Точного типа работ под вашу задачу в каталоге нет. Ориентир и примеры ниже взяты по похожему типу работ, точную цену назовут команды.';
    const h = tip.querySelector('h2'); if (h) h.insertAdjacentElement('afterend', n); else tip.insertBefore(n, tip.firstChild);
  }
  /* команды: проект по ближайшему типу не называем вашей задачей и не считаем за полное совпадение */
  hook('fxMatchRaw', () => { if (typeof fxMatchRaw !== 'function') return;
    const origRaw = fxMatchRaw;
    fxMatchRaw = function (p, r) { const v = origRaw.apply(this, arguments);
      try { if (r && r.id === 'own' && nearTask() && p && okArr(p.solutions).includes(r.task)) return v - 22; } catch (e) {}
      return v; }; });
  function teamsNear() {
    if (!S.request || S.request.id !== 'own' || !nearTask()) return;
    document.querySelectorAll('#app .gpt-same').forEach(n => { if (n.textContent !== 'ближайший тип работ') n.textContent = 'ближайший тип работ'; });
    document.querySelectorAll('#app .gco-why li').forEach(n => { const t = n.textContent; if (t.includes('по такой же задаче')) n.textContent = t.replace('по такой же задаче', 'по ближайшему типу работ'); });
  }
  function briefKick() {
    if (down) return;
    const k = briefKey(); if (!k) return;
    remember(k.key, 'brief', k.b, () => { const cur = briefKey(); if (!cur || cur.key !== k.key) return; if (S.view === 'ready' || S.view === 'fproj') ctxPaint(); if (S.view === 'fseen') seenPaint(); });
    ctxPaint();
  }

  /* для x-z-motion.js: идёт ли сейчас запрос сути брифа. Экран Собираем бриф ждёт его, чтобы бриф открылся уже с готовым текстом */
  try { window.__xzBrief = { pending: () => { try { const k = briefKey(); if (!k) return false; const m = memo.get(k.key); return !!(m && !m.done); } catch (e) { return false; } } }; } catch (e) {}

  /* команды: что сайт уже показывает о каждой */
  const OUTCOME = {full:'цель достигнута', partial:'цель достигнута частично', missed:'цель не достигнута'};
  function matchKey() {
    try {
      const r = S.request, b = briefBody(); if (!r || !b) return null;
      const near = nearTask();
      const candidates = r.to.map(id => perf[id]).filter(Boolean).slice(0, 6).map(p => {
        const list = fxProjects(p, r).slice(0, 3), m = (r.match || {})[p.id];
        /* итог проекта словами карточки: модель не должна выдавать недостигнутую цель за успех */
        const line = c => `${c.client}: ${c.title || c.metric}. ${c.metric}: было ${num(c.base)} ${c.unit}, стало ${num(c.fact)} ${c.unit}, ${OUTCOME[c.outcome] || 'итог не указан'}${c.solution === r.task && !near ? ', такая же задача' : ''}`;
        const about = [p.about, p.city ? 'Город: ' + p.city : '', Array.isArray(p.stack) && p.stack.length ? 'Работает с программами: ' + p.stack.join(', ') : ''].filter(Boolean).join('. ');
        return {id:p.id, name:cut(p.name, 120), about:cut(about, 400),
          project:list.length ? cut(list.map(line).join(' | '), 900) : null,
          match:typeof m === 'number' ? Math.round(m) : null};
      });
      if (!candidates.length) return null;
      const body = Object.assign({}, b, {candidates});
      return {body, key:'match:' + JSON.stringify(noLoss(body))};
    } catch (e) { return null; }
  }
  /* место под пояснение одной высоты и до ответа, и после: строки не сдвигают вёрстку */
  const WHY_CSS = 'margin:14px 0 0;padding:10px 14px;border-radius:12px;background:var(--wash,#F3F5F9);font-size:15px;line-height:1.45;color:#262C40;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box';
  /* место под пояснение держим заранее: на узком экране текст занимает 4-5 строк, иначе карточки ниже прыгают */
  /* одна высота блоков пояснения нужна только в ряд на компьютере; на телефоне карточки идут столбиком, и пустые строки лишние */
  const whyMin = () => innerWidth < 760 ? '' : ';min-height:63px';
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
      if (pick) { const t = document.createElement('p'); t.style.cssText = 'margin:0 0 4px;font-weight:600;color:var(--pine,#1E5A3C)'; t.textContent = 'Советуем начать с неё'; box.appendChild(t); }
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
    /* окупаемость по чужому типу работ исполнителю тоже не показываем */
    const r = origRender2.apply(this, arguments);
    try {
      if (S.view === 'fgen' || S.view === 'ready' || S.view === 'fseen' || (S.view === 'fproj' && S.fx.proj && S.fx.proj.tab === 'brief')) briefKick();
      if (S.view === 'ready' || S.view === 'fproj') { ctxPaint(); castNote(); }
      if (S.view === 'budget') budgetFix();
      if (S.view === 'fseen') seenPaint();
      if (S.view === 'fproj' && S.request) { teamsKick(); teamsPaint(); }
      teamsNear();
    } catch (e) {}
    /* карточка компании по сайту: отдельно, чтобы её сбой не задел остальное */
    try {
      if (S.view === 'fcomp') { siteKick(); sitePaint(); }
      if (S.view === 'ready') { siteKick(); siteBrief(); }
      if (S.view === 'fproj') siteBrief();
    } catch (e) {}
    return r;
  };
  });

  /* ---------- 9. вопросы под описание от модели ----------
     Набор живёт в S.fx.aiq[набор] = {task, sig, provider, q:{scope, scale, goal}}: подпись задачи и отпечаток описания, под которые он составлен.
     Вопрос модели подменяет вопрос банка в qSpec; тип вопроса и строка Другое остаются из банка. Вопроса нет или сервер отказал: остаётся банк.
     Пока ответ в пути, экран вопроса показывает заглушку сайта, но не дольше QS_MS. На вопрос, на который человек уже ответил, новый набор не ложится */
  const QS_MS = 9000, QKEYS = ['scope', 'scale', 'goal'];
  const qPend = {}; /* набор -> {fx, task, sig, done}: запрос в пути или уже завершённый, чтобы не просить то же дважды */
  let qOn = false;  /* вопросы модели включены, только когда стоят обе обёртки: qSpec и vQ */
  let qFly = 0;     /* запросов вопросов в пути: сервер держит два вызова модели на посетителя, третий получил бы 429 */
  const h32 = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const escH = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const noTags = v => String(v == null ? '' : v).replace(/<[^>]*>/g, '');
  const bankSet = set => { try { const t = QBANK.tasks[set]; return Array.isArray(t) && t.length ? t : null; } catch (e) { return null; } };
  /* один вопрос: из ответа сервера (варианты строками) или из сохранённого набора (варианты парами) */
  function qClean(x) {
    if (!x || typeof x !== 'object') return null;
    const h = cut(noTags(x.h), 120); if (!h) return null;
    const o = []; okArr(x.o).forEach(v => { const t = cut(Array.isArray(v) ? v[0] : v, 60); if (t && t !== '__own' && !o.includes(t) && o.length < 4) o.push(t); });
    if (o.length < 2) return null;
    const mark = typeof x.mark === 'string' ? cut(x.mark, 120) : null;
    const picked = okArr(x.picked).map(v => cut(v, 60)).filter((t, i, a) => t && o.includes(t) && a.indexOf(t) === i);
    return {h, mark:mark && h.includes(mark) ? mark : null, hint:typeof x.hint === 'string' ? cut(x.hint, 120) : null, lab:typeof x.lab === 'string' ? cut(x.lab, 40) : null, o:o.map(t => [t, null]), picked};
  }
  /* заголовок: текст модели экранируем, выделение ставим сами; сайт превращает <mark> в свой span */
  const qHead = q => { const h = q.h, m = q.mark, i = m ? h.indexOf(m) : -1; return i < 0 ? escH(h) : escH(h.slice(0, i)) + '<mark>' + escH(m) + '</mark>' + escH(h.slice(i + m.length)); };
  function aiQ(id) {
    if (typeof id !== 'string') return null; const i = id.indexOf(':'); if (i < 1) return null;
    const e = S.fx && S.fx.aiq && S.fx.aiq[id.slice(0, i)], q = e && e.q && e.q[id.slice(i + 1)];
    return q && q.h && Array.isArray(q.o) ? {e, q} : null;
  }
  const qFresh = (e, w) => !!(e && w && e.task === w.task && e.sig === w.sig);
  const qSig = () => h32(words());
  /* что нужно сейчас: набор, подпись главной задачи и её пояснение */
  function qWant() {
    try { const task = cut(fxMainLabel(), 200); if (!task) return null;
      return {set:qsetId(), task, sig:qSig(), sub:S.fx.ownTask ? null : cut((fxMeta(S.task) || {}).sub, 200)}; } catch (e) { return null; }
  }
  const qWaiting = w => { const p = w && qPend[w.set]; return !!(p && p.fx === S.fx && !p.done && qFresh(p, w)); };
  /* ответ пришёл или время вышло: если человек всё ещё смотрит на заглушку этого набора, показываем вопрос */
  function qShow(set) {
    try { if (!QVIEW.test(S.view) || qsetId() !== set || S.fx.skel === S.view) return; /* свою заглушку сайт снимет сам и перерисует */
      if (document.querySelector('#app .fsk')) render(true); } catch (e) {}
  }
  function qTake(w, d) {
    const f = S.fx, set = w.set, bank = bankSet(set) || bankSet('other'); if (!bank) return;
    const prev = f.aiq && typeof f.aiq === 'object' ? f.aiq[set] : null, inc = {};
    const prov = d && PROV[d.provider] ? d.provider : null;
    if (prov) okArr(d.questions).forEach(x => { const k = x && x.key; if (QKEYS.includes(k) && !inc[k]) { const q = qClean(x); if (q) inc[k] = q; } });
    const e = {task:w.task, sig:w.sig, provider:prov || (prev && prev.provider) || null, q:{}};
    QKEYS.forEach(k => {
      const id = set + ':' + k, b = bank.find(q => q && q.key === k); if (!b) return;
      const old = prev && prev.q && prev.q[k], q = inc[k];
      if (f.seenQ[id]) { if (old) e.q[k] = old; return; } /* человек уже ответил: вопрос под его ответом не меняем */
      if (!q && !old) return;                             /* был и остаётся вопрос банка */
      delete f.ans[id]; delete f.pre[id]; delete f.preHit[id]; delete f.own[id];
      if (!q) return;                                     /* вопрос под прежнюю задачу убираем, остаётся банк */
      e.q[k] = {h:q.h, mark:q.mark, hint:q.hint, lab:q.lab, o:q.o};
      /* варианты, которые модель нашла в описании, отмечаем заранее, как сайт делает с вопросами банка */
      if (b.type === 'multi') { f.ans[id] = q.picked.slice(0, 4); f.pre[id] = true; f.preHit[id] = q.picked.length > 0; }
    });
    if (!f.aiq || typeof f.aiq !== 'object') f.aiq = {};
    if (Object.keys(e.q).length) f.aiq[set] = e; else delete f.aiq[set];
  }
  function qEnsure(w) {
    if (!qOn || down || !w) return;
    const f = S.fx; if (!f || !f.ai) return; /* сервер описание не разбирал: вопросы остаются из банка */
    if (qFresh(f.aiq && f.aiq[w.set], w)) return;
    const p = qPend[w.set]; if (p && p.fx === f && qFresh(p, w)) return;
    const bank = bankSet(w.set) || bankSet('other'), text = words(); if (!bank || !text) return;
    const base = bank.filter(q => q && QKEYS.includes(q.key)).slice(0, 3).map(q => ({key:q.key, h:cut(noTags(q.h), 200) || q.key, lab:cut(q.lab, 60) || q.key,
      type:q.type === 'multi' ? 'multi' : 'single', o:okArr(q.o).map(o => cut(Array.isArray(o) ? o[0] : o, 80)).filter(Boolean).slice(0, 6)}));
    if (!base.length) return;
    const rec = qPend[w.set] = {fx:f, task:w.task, sig:w.sig, done:false};
    if (qFly >= 2) { rec.done = true; return; } /* человек быстро перебирает задачи: под эту остаются вопросы банка */
    const end = d => { if (rec.done) return; rec.done = true; if (S.fx !== rec.fx || qPend[w.set] !== rec) return; try { qTake(w, d); } catch (e) {} qShow(w.set); };
    setTimeout(() => end(null), QS_MS);
    qFly++; let landed = false; const land = () => { if (!landed) { landed = true; qFly--; } };
    ask('questions', {text, industry:cut(secText(), 120), niche:cut(f.ai.niche, 80), task:w.task, sub:w.sub || null, base}, QS_MS)
      .then(d => { land(); end(d); }, () => { land(); end(null); });
  }
  /* сразу после разбора: первая карточка модели почти всегда и есть главная задача */
  function qAhead() {
    const ai = S.fx && S.fx.ai, c = ai && okArr(ai.cards)[0]; if (!c || S.view !== 'pick5') return;
    qEnsure({set:bankSet(c.id) ? c.id : 'other', task:c.label, sig:qSig(), sub:c.sub || null});
  }
  /* подписи на экране вопроса, когда вопрос от модели */
  function qNotes() {
    if (typeof qIdOf !== 'function' || document.querySelector('#app .fsk')) return;
    const a = aiQ(qIdOf(S.view)); if (!a) return;
    const n = document.querySelector('#app .fqllm'), sub = document.querySelector('#app .fpage .fsub');
    if (n) n.remove(); /* вопрос уже составлен под описание: строка сайта про рабочую версию здесь неправда, а кто составлял, не пишем */
    if (sub && /^Один вариант отметили/.test(sub.textContent)) sub.textContent = 'Отметили по вашему описанию. Можно выбрать несколько.';
  }
  hook('qSpec, vQ: вопросы модели', () => { if (typeof qSpec !== 'function' || typeof vQ !== 'function') return;
    const origSpec = qSpec;
    qSpec = function (id) {
      const base = origSpec.apply(this, arguments);
      try { const a = aiQ(id); if (a && base && typeof base === 'object') return Object.assign({}, base, {h:qHead(a.q), hint:a.q.hint || '', lab:a.q.lab || base.lab, o:a.q.o, sec:false, secH:false}); } catch (e) {}
      return base;
    };
    const origVQ = vQ;
    vQ = function () {
      try { const w = qWant(); if (!qHold) qEnsure(w); if (qWaiting(w) && typeof fxSkel === 'function') return fxSkel(); } catch (e) {}
      return origVQ.apply(this, arguments);
    };
    qOn = true;
  });
  /* главная задача выбрана: если набора под неё нет или он под другую подпись, просим новый (в том числе под Другое: опишу сам) */
  hook('A.fp5Next', () => { if (typeof A === 'undefined' || !A || !isFn(A.fp5Next)) return;
    const origNext = A.fp5Next;
    A.fp5Next = function () {
      let own = '';
      try { const sel = okArr(S.fx.tasks), t = String(S.p5text || '').trim(); if (sel[0] === '__own' && t.length >= 3) own = t; } catch (e) {}
      qHold = !!own; /* пока не подставлены слова человека, вопросы под типовую задачу не просим */
      let r; try { r = origNext.apply(this, arguments); } finally { qHold = false; }
      /* человек поставил главной свою формулировку: сайт подменяет её ближайшей типовой задачей. Оставляем его слова, типовая идёт подписью */
      try { if (own && QVIEW.test(S.view) && !S.fx.ownTask && okArr(S.fx.tasks)[0] === '__own') S.fx.ownTask = typeof fxCap === 'function' ? fxCap(own) : own; } catch (e) {}
      try { if (QVIEW.test(S.view)) { const w = qWant(); qEnsure(w); if (own && qWaiting(w)) render(); } } catch (e) {}
      return r; }; });

  /* ---------- 13. честные подписи на прогнозе и карточках команд ----------
     Находки жюри и тайных покупателей: Окупится примерно за от 1,1 мес., крупно только лучший случай,
     Работал в вашей отрасли у команды без проекта в этой отрасли, прочитали бриф до отправки, нет согласия у поля телефона */
  /* соглашение о конфиденциальности: его принимает каждая команда при отборе. Шаблон для прототипа, юридическая редакция до запуска */
  const NDA_HTML = '<details class="xz-nda" style="margin-top:14px;max-width:640px;background:#F4F6FC;border:1px solid #E1E6F3;border-radius:14px;padding:12px 16px">'
    + '<summary style="cursor:pointer;font-weight:600;font-size:15px;color:var(--ink,#0E1326)">Как защищены данные вашей компании</summary>'
    + '<div style="font-size:14px;line-height:1.55;color:#3E4560;margin-top:10px">'
    + '<p style="margin:0 0 8px">Бриф получают только команды, прошедшие отбор. Ваш контакт открывается одной команде, когда вы сами запросите у неё цену. Телефоны, почту и номера документов площадка скрывает до отправки языковой модели.</p>'
    + '<p style="margin:0 0 6px;font-weight:600">Соглашение о конфиденциальности, которое команда принимает при отборе</p>'
    + '<ol style="margin:0 0 8px;padding-left:20px">'
    + '<li>Бриф и материалы заказчика команда использует только для оценки задачи и ответа ему.</li>'
    + '<li>Не передаёт их третьим лицам, не публикует и не использует в других проектах.</li>'
    + '<li>Не загружает данные заказчика в сторонние нейросети и сервисы без его письменного согласия.</li>'
    + '<li>После отказа от проекта удаляет полученные материалы.</li>'
    + '<li>За нарушение команда исключается из реестра, заказчик вправе требовать возмещения убытков.</li></ol>'
    + '<p style="margin:0;color:#727990;font-size:13px">Это шаблон для прототипа: юридическую редакцию утвердим до запуска.</p></div></details>';
  function honestPaint() {
    const app = document.getElementById('app'); if (!app) return;
    if (S.view === 'fseen') { try { const P = typeof gProj === 'function' ? gProj() : null, who = P && P.chosen && typeof perf !== 'undefined' && perf[P.chosen] ? perf[P.chosen].name : '';
      if (who) { app.querySelectorAll('.fpage p').forEach(n => { const t = n.textContent;
        if (/^Контакт откроется одной команде/.test(t)) n.textContent = 'Контакт открыт одной команде: ' + who + '. Вы запросили у неё цену.';
        else if (/Ваш контакт скрыт, пока вы сами не запросите цену у одной из них\.$/.test(t)) n.textContent = t.replace('Ваш контакт скрыт, пока вы сами не запросите цену у одной из них.', 'Ваш контакт видит только ' + who + ': у неё вы запросили цену.'); }); } } catch (e) {} }
    if (S.view === 'ready' && !app.querySelector('.xz-nda')) { try { const head = app.querySelector('.fbr header') || app.querySelector('.fpage header'); if (head) head.insertAdjacentHTML('beforeend', NDA_HTML); } catch (e) {} }
    if (S.view === 'contact') { const f = app.querySelector('form.fct'); if (f && !f.querySelector('.xz-consent')) { const n = document.createElement('p'); n.className = 'fnote xz-consent';
      n.textContent = 'Отправляя контакт, вы соглашаетесь на его обработку для связи по этому запросу. Командам он не виден, пока вы сами не запросите цену у одной из них.';
      const acts = f.querySelector('.facts'); if (acts) f.insertBefore(n, acts); else f.appendChild(n); } }
  }
  hook('render: честные подписи', () => { if (typeof render !== 'function') return;
    const origRender4 = render;
    render = function () { const r = origRender4.apply(this, arguments); try { honestPaint(); } catch (e) {} return r; }; });

  /* ---------- 12. черновик описания ----------
     Человек набрал или надиктовал описание, нажал Назад и снова открыл Описать задачу: сайт начинает путь заново и поле пустое.
     Текст держим в памяти страницы и возвращаем в пустое поле. Черновик снимается, когда описание ушло в разбор или человек сам стёр поле.
     Голос (x-z-voice.js) пишет в тот же черновик window.__xzDraft */
  const draftGet = () => { try { return typeof window.__xzDraft === 'string' ? window.__xzDraft : ''; } catch (e) { return ''; } };
  const draftSet = v => { try { window.__xzDraft = String(v || '').slice(0, 1000); } catch (e) {} };
  let draftView = null;
  try { document.addEventListener('input', e => { const t = e.target; if (t && t.id === 'desc') draftSet(t.value); }); } catch (e) {}
  hook('render: черновик описания', () => { if (typeof render !== 'function') return;
    const origRender3 = render;
    render = function () {
      try { const v = S.view;
        if (v === 'describe' && draftView !== 'describe' && S.form && !String(S.form.words || '').trim() && draftGet().trim()) S.form.words = draftGet();
        if (v === 'scan' || v === 'pick5') draftSet('');
        draftView = v; } catch (e) {}
      return origRender3.apply(this, arguments); }; });

  /* сумма потерь: больше ста миллионов в месяц площадка не считает, иначе прогноз показывает окупаемость за дни и миллиарды возврата */
  const LOSS_MAX = 1e8;
  hook('F.fxLoss', () => { if (typeof F === 'undefined' || !F || !isFn(F.fxLoss)) return;
    const origLoss = F.fxLoss;
    F.fxLoss = function () {
      try { const f = S.fx, m = typeof money === 'function' ? money(f.lossDraft) : 0;
        /* поле необязательное: пустое значит, что сумму убрали */
        if (!String(f.lossDraft || '').trim()) { S.loss = null; f.lossSrc = null; f.lossErr = ''; f.lossEdit = false; render(); return; }
        if (m > LOSS_MAX) { f.lossErr = 'Проверьте сумму: больше 100 млн ₽ в месяц площадка не считает. Назовите потери за месяц в рублях.'; render(); if (typeof focusId === 'function') focusId('loss-in'); return; } } catch (e) {}
      return origLoss.apply(this, arguments); }; });

  /* ---------- 11. карточка компании по её сайту ----------
     Человек вписал адрес в поле Название или сайт компании: сервер читает главную страницу и отдаёт название,
     чем занимается компания, отрасль и город. Подставляем в бриф то, что человек ещё не выбрал сам. Всё можно поправить.
     Карточка живёт в S.fx.site = {q, host, name, about, industry, city, set, prev}: q это введённый адрес, под который она получена,
     set значит, что отрасль подставили мы, prev помнит, что стояло до этого.
     Экран компании мы не перерисовываем: меняем только подпись под полем и то, что видно в поле отрасли.
     Иначе перерисовка сбивает ввод, прячет клавиатуру телефона и съедает нажатие, пришедшее в тот же миг */
  const SITE_MS = 21000, SITE_AGAIN = 15000, SITE_TRIES = 3;
  const SITE_RE = /^(?:https?:\/\/)?(?:[a-zа-яё0-9](?:[a-zа-яё0-9-]*[a-zа-яё0-9])?\.)+[a-zа-яё]{2,}(?:\/\S*)?$/i;
  const SITE_HINT = 'Подставили по сайту компании, можно сменить';
  let sitePend = null, siteT = null; /* последний запрос: {q, fx, done, found, at} */
  const siteTries = {}; /* сколько раз спрашивали адрес: сайт, который не открывается, не дёргаем без конца */
  const siteHit = {}; /* что сервер уже ответил по адресу: вернули тот же адрес в поле, и карточка встаёт сразу */
  const siteQ = () => { try { const v = cut(S.fx.company, 200); return v && SITE_RE.test(v) ? v : null; } catch (e) { return null; } };
  function siteNorm(d, q) {
    if (!d || typeof d !== 'object' || !q) return null;
    const name = cut(d.name, 60) || '', about = cut(d.about, 160) || '';
    if (!name && !about) return null;
    const pv = d.prev && typeof d.prev === 'object' ? {industry:typeof d.prev.industry === 'string' && inds[d.prev.industry] ? d.prev.industry : null, auto:d.prev.auto === true || d.prev.auto === 'case' ? d.prev.auto : undefined} : null;
    return {q:cut(q, 200), host:cut(d.host, 120) || '', name, about, industry:typeof d.industry === 'string' && inds[d.industry] ? d.industry : null, city:cut(d.city, 60) || null, set:d.set === true, prev:pv};
  }
  /* карточка под то, что сейчас стоит в поле: человек стёр или поменял адрес, и прежняя карточка не действует */
  function siteOf() { try { const st = S.fx && S.fx.site; return st && st.q === siteQ() ? st : null; } catch (e) { return null; } }
  function siteApply(st) {
    const b = S.brief; if (!S.auto) S.auto = {};
    /* отрасль: выбор человека и отрасль из кейса не трогаем; догадку по описанию сайт компании уточняет */
    /* отрасль по сайту ставим, только если её ещё нет: догадка по словам заказчика (дистрибьютор) сильнее его сайта (завод) */
    if (st.industry && !b.industry && !S.industry && !(S.nk && S.nk.sector) && S.auto.industry !== 'case') {
      st.prev = {industry:typeof b.industry === 'string' ? b.industry : null, auto:S.auto.industry};
      b.industry = st.industry; S.auto.industry = true; st.set = true; }
    if (!String(b.city || '').trim() && st.city) { const c = CITY_OK.find(n => n.toLowerCase() === st.city.trim().toLowerCase()); if (c) { b.city = c; S.auto.city = true; } }
  }
  /* адрес стёрли или сменили: отрасль, которую подставили по сайту, возвращаем к прежней. Если человек её уже поменял сам, не трогаем */
  function siteUndo(st) {
    try { if (!st || !st.set) return; st.set = false;
      if (S.brief.industry !== st.industry || S.auto.industry !== true || S.industry || (S.nk && S.nk.sector)) return;
      S.brief.industry = st.prev ? st.prev.industry : null; S.auto.industry = st.prev ? st.prev.auto : undefined;
    } catch (e) {}
  }
  /* что видно в поле отрасли на шаге о компании, без перерисовки экрана */
  function secShow() {
    try { if (S.view !== 'fcomp') return; const el = document.getElementById('pks-csec'); if (!el || document.activeElement === el) return;
      if (S.nk && S.nk.sector === 'own') return;
      if (typeof fxSecName === 'function' && typeof curSec === 'function') { const id = curSec(); el.value = id ? (fxSecName(id) || '') : ''; }
    } catch (e) {}
  }
  function siteDrop(f) { if (f.site) { siteUndo(f.site); f.site = null; secShow(); } }
  function siteKick() {
    if (down) return;
    const q = siteQ(), f = S.fx; if (!f) return;
    if (!q) { siteDrop(f); return; }
    if (f.site && f.site.q === q) return;
    siteDrop(f);
    const hit = siteHit[q] ? siteNorm(siteHit[q], q) : null;
    if (hit) { f.site = hit; try { siteApply(hit); } catch (e) {} siteShown(hit); return; }
    const p = sitePend;
    if (p && p.fx === f && p.q === q && (!p.done || Date.now() - p.at < SITE_AGAIN)) return;
    if ((siteTries[q] || 0) >= SITE_TRIES) return;
    siteTries[q] = (siteTries[q] || 0) + 1;
    const rec = sitePend = {q, fx:f, done:false, found:false, at:0};
    ask('site', {url:q}, SITE_MS).then(d => {
      rec.done = true; rec.at = Date.now(); rec.why = d && (d.why === 'closed' || d.why === 'empty') ? d.why : null;
      /* человек уже поменял адрес или начал заново: ответ не годится */
      if (S.fx !== rec.fx || siteQ() !== q) { if (sitePend === rec) sitePend = null; if (S.view === 'fcomp') sitePaint(); return; }
      const st = d && d.found === true ? siteNorm(d, q) : null;
      rec.found = !!st;
      if (st) { siteHit[q] = {host:st.host, name:st.name, about:st.about, industry:st.industry, city:st.city}; rec.fx.site = st; try { siteApply(st); } catch (e) {} }
      siteShown(st);
    });
    if (S.view === 'fcomp') sitePaint();
  }
  /* карточка получена (или не получена): показываем это на том экране, где человек сейчас */
  function siteShown(st) {
    if (S.view === 'fcomp') { if (st) secShow(); sitePaint(); }
    if (S.view === 'ready') { try { if (st && !siteBusy && !S.fx.modal && !S.fx.edit && calmInput()) { siteBusy = true; try { render(); } finally { siteBusy = false; } } else siteBrief(); briefKick(); } catch (e) {} }
  }
  let siteBusy = false; /* перерисовка брифа из-за карточки уже идёт: вторую из неё же не начинаем */
  /* подпись под полем: что нашли на сайте; подпись под отраслью: откуда она взята на самом деле */
  function sitePaint() {
    const inp = document.getElementById('fc-name'), box = inp && inp.closest('.ff'); if (!box) return;
    const q = siteQ(), st = siteOf(), p = sitePend && sitePend.q === q ? sitePend : null, wait = !!(q && p && !p.done), miss = !!(q && !st && p && p.done);
    try { const sec = document.getElementById('pks-csec'), wrap = sec && sec.closest('.ff');
      if (wrap) { let hint = wrap.querySelector('.fhint'); const ours = !!(st && st.set && S.brief.industry === st.industry && S.auto.industry === true);
        if (ours) { if (!hint) { hint = document.createElement('p'); hint.className = 'fhint'; hint.dataset.xzNew = '1'; wrap.appendChild(hint); }
          if (hint.textContent !== SITE_HINT) { if (hint.dataset.xzWas == null && !hint.dataset.xzNew) hint.dataset.xzWas = hint.textContent; hint.textContent = SITE_HINT; } }
        else if (hint && hint.textContent === SITE_HINT) { if (hint.dataset.xzNew || !(S.auto.industry === true || S.auto.industry === 'case')) hint.remove(); else hint.textContent = hint.dataset.xzWas || 'Подставили по вашему описанию, можно сменить'; } } } catch (e) {}
    let text = '';
    if (st) { text = 'С сайта: ' + [st.name, st.about].filter(Boolean).join(', ') + '. Это попадёт в бриф.';
      try { if (st.industry && S.brief.industry && st.industry !== S.brief.industry && inds[st.industry]) text += ' По сайту отрасль другая: ' + fxLow(inds[st.industry].name) + '. Поменяйте ниже, если так точнее.'; } catch (e) {} }
    else if (wait) text = 'Смотрим сайт, чтобы вам меньше вводить...';
    else if (miss) text = p.why === 'closed' ? 'Этот сайт закрыт от автоматического чтения: на нём защита от роботов или он открывается только из России. Укажите размер и отрасль ниже, это пара секунд.'
      : p.why === 'empty' ? 'На главной странице сайта почти нет текста, понять по ней дело компании не вышло. Укажите отрасль ниже.'
      : 'Сайт не открылся. Проверьте адрес или укажите размер и отрасль ниже.';
    let n = box.querySelector('.xz-site');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('p'); n.className = 'fhint xz-site'; n.setAttribute('role', 'status'); n.style.cssText = 'margin:8px 0 0;overflow-wrap:anywhere'; box.appendChild(n); }
    if (n.textContent !== text) n.textContent = text;
  }
  /* бриф: в карточке Компания название с сайта вместо адреса и строка о том, чем компания занимается */
  function siteBrief() {
    const card = document.getElementById('fb-company'); if (!card) return;
    const st = siteOf(), text = st && st.about ? 'С сайта ' + st.host + ': ' + st.about + '.' : '';
    try { if (st && st.name) card.querySelectorAll('*').forEach(el => { if (!el.children.length && el.textContent.trim().toLowerCase() === st.q.toLowerCase()) el.textContent = st.name + ', ' + st.host; }); } catch (e) {}
    let n = card.querySelector('.xz-site-b');
    if (!text) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('p'); n.className = 'fnote xz-site-b'; n.style.cssText = 'margin:10px 0 0;overflow-wrap:anywhere'; card.appendChild(n); }
    if (n.textContent !== text) n.textContent = text;
  }
  /* адрес дописали и остановились, ушли из поля или нажали Дальше: смотрим сайт */
  try {
    document.addEventListener('input', e => { const t = e.target; if (!t || t.id !== 'fc-name') return; if (siteT) clearTimeout(siteT);
      siteT = setTimeout(() => { siteT = null; try { if (S.view === 'fcomp') { siteKick(); sitePaint(); } } catch (x) {} }, 900); });
    document.addEventListener('focusout', e => { const t = e.target; if (!t || t.id !== 'fc-name') return; try { siteKick(); sitePaint(); } catch (x) {} });
  } catch (e) {}
  hook('A.fcompNext', () => { if (typeof A === 'undefined' || !A || !isFn(A.fcompNext)) return;
    const origComp = A.fcompNext;
    A.fcompNext = function () { try { siteKick(); } catch (e) {} return origComp.apply(this, arguments); }; });

  /* ---------- 10. память: подписи задач и вопросы модели ----------
     Сайт кладёт в снимок запроса только свои поля S.fx. Добавляем к ним разбор и вопросы модели: снимок уходит и в localStorage, и на сервер.
     После восстановления (загрузка страницы, Мой запрос, снимок с сервера) данные проверяются заново и подписи карточек ставятся снова */
  function aiRevive() {
    try { const f = S.fx; if (f) {
      if (f.ai) f.ai = normAi(f.ai);
      if (f.site) f.site = siteNorm(f.site, f.site.q);
      if (f.aiq) { const out = {};
        if (typeof f.aiq === 'object') Object.keys(f.aiq).slice(0, 12).forEach(set => { const e = f.aiq[set]; if (!e || typeof e !== 'object' || !bankSet(set)) return;
          const q = {}; QKEYS.forEach(k => { const c = qClean(e.q && e.q[k]); if (c) q[k] = {h:c.h, mark:c.mark, hint:c.hint, lab:c.lab, o:c.o}; });
          if (Object.keys(q).length) out[set] = {task:cut(e.task, 200) || '', sig:cut(e.sig, 20) || '', provider:PROV[e.provider] ? e.provider : null, q}; });
        f.aiq = out; }
    } } catch (e) {}
    try { metaSync(); } catch (e) {}
  }
  hook('fxSnap', () => { if (typeof fxSnap !== 'function') return;
    const origSnap = fxSnap;
    fxSnap = function () { const s = origSnap.apply(this, arguments);
      try { const f = S.fx; if (s && s.fx && f) { if (f.ai) s.fx.ai = f.ai; if (f.aiq && typeof f.aiq === 'object' && Object.keys(f.aiq).length) s.fx.aiq = f.aiq; if (f.site) s.fx.site = f.site; } } catch (e) {}
      return s; }; });
  hook('fxRestore', () => { if (typeof fxRestore !== 'function') return;
    const origRestore = fxRestore;
    fxRestore = function () { const r = origRestore.apply(this, arguments); aiRevive(); return r; }; });
  hook('resetPath', () => { if (typeof resetPath !== 'function') return;
    const origPath = resetPath;
    resetPath = function () { const r = origPath.apply(this, arguments); try { metaBack(); } catch (e) {} return r; }; });
  /* x-flow.js уже вернул сохранённый запрос до загрузки этого файла */
  hook('память после загрузки', aiRevive);
  /* для x-z-keep.js: после возврата пути из памяти вкладки подписи задач и вопросы модели встают на место */
  try { window.__xzRevive = aiRevive; } catch (e) {}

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
            try { fxRestore(d); } catch (e) { S.request = null; try { localStorage.removeItem('horda.request'); } catch (x) {} }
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
