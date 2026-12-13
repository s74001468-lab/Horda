/* ---------- голос через сервер: запись MediaRecorder, распознавание на /api/v12/transcribe ----------
   Работает в любом браузере с микрофоном и MediaRecorder (Chrome, Safari, Firefox, телефон и компьютер), а не только в Chrome.
   Включается, если сайт открыт по https (или с localhost), сервер отвечает speech: true на GET health
   и в браузере есть getUserMedia и MediaRecorder. Иначе остаётся встроенное распознавание из x-flow.js.
   Вёрстка та же: кнопка #vbtn, подпись #vnote, состояние S.voice (idle, rec, denied).

   Надёжность:
   - запись живёт в этом файле, а не в разметке: перерисовка экрана и прокрутка её не трогают;
   - сказанное дописывается в конец поля, набранный текст не стирается;
   - звук копится кусками раз в секунду: если запись оборвалась (забрали микрофон, сбой), отправляется то, что успели записать;
   - при сбое связи отправка повторяется сама, потом запись можно отправить ещё раз кнопкой в подписи;
   - нажали Подобрать задачи во время записи: запись заканчивается, текст дописывается, и только потом идёт разбор;
   - ушли с экрана во время записи: сказанное распознаётся и ждёт в поле, когда человек вернётся;
   - телефон свернул страницу или погасил экран: запись заканчивается и отправляется то, что сказано. */
(function () {
  'use strict';
  /* Сбой здесь не роняет страницу: голос остаётся встроенным из x-flow.js */
  try {
  if (!(location.protocol === 'http:' || location.protocol === 'https:')) return;
  if (typeof fetch !== 'function') return;
  const API = '/api/v12/';
  const MAX_MS = 120000, WAIT_MS = 40000, FIELD = 1000, FULL_MS = 60000 /* за минуту речи поле обычно заполняется */;
  const FAIL = 'Не получилось распознать запись.';
  const QUIET = 'Не расслышали речь. Проверьте микрофон и попробуйте ещё раз, говорите ближе к нему.';

  let rec = null, stream = null, chunks = [], timer = null, tick = null, since = 0, cancelled = false;
  let starting = false, startAt = 0, startId = 0, busy = false, note = '', again = null /* запись, которую не удалось распознать */, goNext = false, origDescribe = null;
  let finish = null /* завершение текущей записи: зовётся из onstop, а если браузер его не прислал, по таймеру */, form = null /* в какую форму диктовали */;

  const onDescribe = () => S.view === 'describe';
  const pickType = () => {
    const ok = t => { try { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); } catch (e) { return false; } };
    return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find(ok) || '';
  };
  const release = () => { if (stream) { try { stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); } catch (e) {} } stream = null; };
  const clock = () => { const s = Math.max(0, Math.round((Date.now() - since) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* поверх voiceUi из x-flow.js: ожидание ответа, время записи и своя подпись */
  function paint() {
    if (!onDescribe()) return;
    const b = document.getElementById('vbtn');
    if (!b) return;
    if (busy) { b.disabled = true; b.setAttribute('aria-busy', 'true'); const s = b.querySelector('span'); if (s) s.textContent = 'Распознаю речь...'; }
    else { b.disabled = false; b.removeAttribute('aria-busy'); }
    const n = document.getElementById('vnote');
    if (!n) return;
    const text = rec ? 'Идёт запись: ' + clock() + '. ' + (Date.now() - since > FULL_MS ? 'В поле помещается примерно минута речи: заканчивайте мысль и нажмите кнопку.' : 'Говорите, текст допишется в поле. Нажмите кнопку ещё раз, когда закончите.') : note;
    if (!text) return;
    /* подпись сайт переписывает при каждой своей отрисовке, поэтому ставим её заново, а не сверяем с прошлой */
    const retry = !rec && !busy && !!again;
    if (n.firstChild && n.firstChild.nodeType === 3 && n.firstChild.nodeValue === text && !!n.querySelector('button') === retry) { n.hidden = false; return; }
    n.textContent = text;
    /* запись цела, а распознать не вышло: даём отправить её ещё раз, не диктуя заново */
    if (retry) { const r = document.createElement('button'); r.type = 'button'; r.className = 'link'; r.textContent = 'Отправить запись ещё раз';
      r.style.marginLeft = '8px'; r.addEventListener('click', () => { const blob = again; if (blob && !busy) send(blob, 0); }); n.appendChild(r); }
    n.hidden = false;
  }
  const ui = () => {
    if (!onDescribe()) return; /* на чужом экране ничего не рисуем */
    try { if (typeof voiceUi === 'function') voiceUi(); else if (typeof render === 'function') render(); } catch (e) {}
    try { paint(); } catch (e) {}
  };

  /* сказанное дописывается в конец поля: то, что человек набрал или надиктовал раньше, остаётся */
  function append(text) {
    const base = String(S.form.words || '').replace(/\s+$/, ''), sep = base ? ' ' : '', add = text.trim();
    const full = base + sep + add, v = full.slice(0, FIELD);
    S.form.words = v;
    try { window.__xzDraft = v; } catch (e) {} /* черновик описания: вернётся в поле, если человек уйдёт назад и откроет экран снова */
    const el = document.getElementById('desc'); if (el) el.value = v;
    const c = document.getElementById('desc-n'); if (c) c.textContent = v.length + '/' + FIELD;
    /* сервер отдаёт не больше FIELD знаков: ответ под самый предел значит, что конец речи не вошёл */
    return full.length > FIELD || add.length >= FIELD - 2;
  }

  function done(text, ok) {
    busy = false;
    const go = goNext; goNext = false;
    /* человек ушёл с экрана, пока шло распознавание: сказанное кладём в ту же форму, оно ждёт его в поле */
    if (!onDescribe()) {
      if (text && form && S.form === form) { again = null; note = append(text) ? 'Поле заполнено: в него помещается ' + FIELD + ' знаков, конец записи не вошёл.' : ''; }
      else if (text) { again = null; note = ''; try { const d = typeof window.__xzDraft === 'string' ? window.__xzDraft.replace(/\s+$/, '') : ''; window.__xzDraft = (d + (d ? ' ' : '') + text.trim()).slice(0, FIELD); } catch (e) {} }
      else note = ok ? QUIET : FAIL;
      if (ok) again = null; return; }
    if (text) { again = null; note = append(text) ? 'Поле заполнено: в него помещается ' + FIELD + ' знаков, конец записи не вошёл.' : ''; }
    else note = ok ? QUIET : FAIL;
    if (ok) again = null;
    S.voice = 'idle'; ui();
    /* человек нажал Подобрать задачи, пока шла запись: текст дописан, идём дальше */
    if (go && origDescribe && (text || String(S.form.words || '').trim().length >= 10)) { note = ''; try { origDescribe(); } catch (e) {} }
  }

  /* try: номер попытки. Сбой связи и занятый сервер повторяем один раз сами */
  function send(blob, attempt) {
    busy = true; note = ''; again = blob; ui();
    const fd = new FormData();
    const ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    fd.append('file', blob, 'speech.' + ext);
    let ctl = null; try { ctl = new AbortController(); } catch (e) {}
    const t = setTimeout(() => { if (ctl) ctl.abort(); }, WAIT_MS);
    fetch(API + 'transcribe', {method:'POST', body:fd, credentials:'same-origin', headers:{'Accept':'application/json'}, signal:ctl ? ctl.signal : undefined})
      .then(r => r.ok ? r.json().then(d => ({d}), () => ({bad:true})) : {status:r.status}, () => ({net:true}))
      .catch(() => ({net:true}))
      .then(x => {
        clearTimeout(t);
        const retry = x.net || x.status === 429 || x.status === 502 || x.status === 503 || x.status === 504;
        if (retry && attempt < 1) return setTimeout(() => send(blob, attempt + 1), 1500);
        const d = x.d, ok = !!(d && typeof d.text === 'string');
        done(ok ? d.text.trim() : '', ok);
      });
  }

  /* остановка записи: send false значит выбросить звук (ушли с экрана) */
  function stop(sendIt) {
    clearTimeout(timer); timer = null; clearInterval(tick); tick = null;
    cancelled = !sendIt;
    if (rec && rec.state !== 'inactive') {
      const f = finish;
      try { rec.stop(); } catch (e) { if (f) f(); }
      /* браузер не прислал onstop: завершаем запись сами, чтобы кнопка не зависла */
      setTimeout(() => { if (f && finish === f) f(); }, 4000);
    }
    else if (!rec) release(); /* рекордер уже останавливается: ждём его onstop и ничего не ломаем */
    if (S.voice === 'rec') S.voice = 'idle';
  }

  async function start() {
    /* окно разрешения закрыли мимо кнопок (Firefox): прошлый запрос висит, через 4 секунды даём спросить снова */
    if (starting && Date.now() - startAt < 4000) return;
    const my = ++startId;
    starting = true; startAt = Date.now(); note = ''; again = null;
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, channelCount:1}}); }
    catch (e) {
      if (my !== startId) return;
      starting = false;
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') { S.voice = 'denied'; note = 'Доступ к микрофону закрыт. Разрешите микрофон для этого сайта в настройках браузера или наберите текст в поле.'; }
      else { S.voice = 'idle'; note = 'Микрофон не найден. Подключите его или наберите текст в поле.'; }
      if (onDescribe()) ui();
      return;
    }
    /* ответ на устаревший запрос, уход с экрана или уже идущая запись: этот поток не нужен */
    if (my !== startId || !onDescribe() || rec) { try { s.getTracks().forEach(t => t.stop()); } catch (e) {} if (my === startId) starting = false; return; }
    starting = false;
    stream = s; chunks = []; cancelled = false; form = S.form;
    const type = pickType();
    let r;
    try { r = new MediaRecorder(s, type ? {mimeType:type, audioBitsPerSecond:48000} : {audioBitsPerSecond:48000}); }
    catch (e) { try { r = type ? new MediaRecorder(s, {mimeType:type}) : new MediaRecorder(s); } catch (x) { release(); S.voice = 'idle'; note = FAIL; return ui(); } }
    r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const fin = () => {
      if (finish !== fin) return; /* уже завершена */
      finish = null;
      const parts = chunks; chunks = []; rec = null; release(); clearInterval(tick); tick = null; clearTimeout(timer); timer = null;
      if (S.voice === 'rec') S.voice = 'idle';
      if (cancelled) return;
      const blob = new Blob(parts, {type:(r.mimeType || type || 'audio/webm')});
      if (!blob.size) return done('', true); /* звука нет: говорим об этом, а набранный текст по кнопке Подобрать задачи идёт дальше */
      send(blob, 0);
    };
    r.onstop = fin;
    /* сбой записи: отправляем то, что успели записать */
    r.onerror = () => { if (rec === r) { stop(true); if (onDescribe()) ui(); } };
    /* микрофон забрали (вынули гарнитуру, звонок на телефоне): тоже отправляем записанное */
    try { s.getAudioTracks().forEach(t => { t.onended = () => { if (rec === r) { stop(true); if (onDescribe()) ui(); } }; }); } catch (e) {}
    /* куски раз в секунду: при обрыве записи сказанное не теряется. Safari пишет mp4 одним куском, ему дробление не нужно */
    try { if (/webm|ogg/.test(r.mimeType || type)) r.start(1000); else r.start(); } catch (e) { release(); S.voice = 'idle'; note = FAIL; return ui(); }
    rec = r; finish = fin; since = Date.now(); S.voice = 'rec'; ui();
    tick = setInterval(() => { try { paint(); } catch (e) {} }, 1000);
    timer = setTimeout(() => { if (rec) { stop(true); note = ''; ui(); } }, MAX_MS);
  }

  function voice() {
    /* распознавание идёт, микрофон запрашивается или рекордер ещё останавливается: второе нажатие ничего не начинает */
    if (busy || (starting && Date.now() - startAt < 4000) || (rec && S.voice !== 'rec') || (mini && (mini.rec || mini.busy || mini.starting))) return;
    if (S.voice === 'rec' && rec) { stop(true); return ui(); }
    if (S.voice === 'rec') { if (typeof voiceStop === 'function') voiceStop(); else S.voice = 'idle'; return ui(); } /* шла встроенная запись, начатая до ответа health */
    if (!onDescribe()) return;
    start();
  }

  /* уход с экрана описания во время записи: запись заканчивается, сказанное распознаётся и дописывается в поле */
  function hook() {
    if (typeof render !== 'function') return false;
    const orig = render;
    render = function () {
      try { if (!onDescribe()) { if (rec) stop(true); else if (stream && !finish) release(); goNext = false; if (!busy && !again && !finish) note = ''; } } catch (e) {}
      const out = orig.apply(this, arguments);
      try { if (onDescribe() && (rec || busy || note)) paint(); } catch (e) {}
      return out;
    };
    /* Подобрать задачи во время записи или распознавания: сначала дописываем сказанное, потом идём дальше */
    /* телефон свернул страницу или погасил экран: звук перестаёт писаться, поэтому заканчиваем и отправляем сказанное */
    try { document.addEventListener('visibilitychange', () => {
      if (document.hidden && rec && /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '')) { stop(true); ui(); } }); } catch (e) {}
    try {
      if (typeof F !== 'undefined' && F && typeof F.describe === 'function') {
        origDescribe = F.describe;
        F.describe = function () {
          if (rec || busy || finish) { goNext = true; if (rec) stop(true); ui(); return; }
          return origDescribe.apply(this, arguments);
        };
      }
    } catch (e) {}
    return true;
  }

  /* ---------- круглая кнопка голоса в полях своего варианта ----------
     Поля своего варианта в вопросах, своя формулировка задачи и правка сути брифа получают маленькую круглую кнопку микрофона.
     Нажал: идёт запись, нажал ещё раз: запись распознаётся и дописывается в конец поля. Поле обновляется так же, как при наборе,
     поэтому сайт сохраняет текст в своём состоянии. Перерисовка экрана запись не обрывает: текст находит поле по его data-bind,
     а если человек ушёл с экрана, дописывается прямо в состояние. */
  const MINI_SEL = '#app .fo-field input[type="text"], #app .fo-field textarea, #app .fctx-f #fe-in';
  const MIC = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z" fill="currentColor"/><path d="M18 11.5a6 6 0 0 1-12 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  let mini = null; /* {bind, rec, stream, chunks, timer, busy} */
  function miniStyle() {
    if (document.getElementById('xz-mic-css')) return;
    const st = document.createElement('style'); st.id = 'xz-mic-css';
    st.textContent = '.xz-mic-host{position:relative}.xz-mic-host > input,.xz-mic-host > textarea{padding-right:56px!important}'
      + '.xz-mic{position:absolute;right:10px;top:9px;width:34px;height:34px;border-radius:50%;border:0;padding:0;display:flex;align-items:center;justify-content:center;background:#EEF1FF;color:#2F4BFF;cursor:pointer;transition:background .15s,transform .12s}'
      + '.xz-mic:hover{background:#DCE3FF}.xz-mic:active{transform:scale(.92)}.xz-mic:focus-visible{outline:2px solid #2F4BFF;outline-offset:2px}'
      + '.xz-mic.on{background:#E5484D;color:#fff;animation:xzMicPulse 1.2s ease-in-out infinite}.xz-mic.busy{background:#EEF1FF;color:#8A91A5;cursor:progress}'
      + '@keyframes xzMicPulse{0%,100%{box-shadow:0 0 0 0 rgba(229,72,77,.35)}50%{box-shadow:0 0 0 7px rgba(229,72,77,0)}}'
      + '@media (prefers-reduced-motion:reduce){.xz-mic.on{animation:none}}';
    document.head.appendChild(st);
  }
  const bindOf = el => el.getAttribute('data-bind') || '';
  const fieldOf = bind => bind ? document.querySelector('#app [data-bind="' + bind.replace(/"/g, '') + '"]') : null;
  /* дописать текст в поле, а если поля на экране нет, прямо в состояние сайта по пути data-bind */
  function miniPut(bind, text) {
    const add = String(text || '').trim(); if (!add) return;
    const el = fieldOf(bind), max = el && el.maxLength > 0 ? el.maxLength : 1500;
    if (el) {
      const base = String(el.value || '').replace(/\s+$/, ''), v = (base + (base ? ' ' : '') + add).slice(0, max);
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      try { Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); } catch (e) { el.value = v; }
      el.dispatchEvent(new Event('input', {bubbles:true}));
      return;
    }
    if (!/^fx\.own\.|^p5text$/.test(bind)) return; /* правку сути отменили или поле ушло: обрывок речи в бриф не пишем */
    try { const keys = bind.split('.'); let o = S; for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') return; o = o[keys[i]]; }
      const k = keys[keys.length - 1], base = String(o[k] || '').replace(/\s+$/, ''); o[k] = (base + (base ? ' ' : '') + add).slice(0, max); } catch (e) {}
  }
  function miniPaint() {
    document.querySelectorAll('#app .xz-mic').forEach(b => { const on = !!(mini && mini.bind === b.dataset.bind);
      b.classList.toggle('on', on && !!mini.rec); b.classList.toggle('busy', on && !!mini.busy);
      b.setAttribute('aria-label', on && mini.rec ? 'Остановить запись' : on && mini.busy ? 'Распознаём речь' : 'Надиктовать');
      b.setAttribute('aria-pressed', on && mini.rec ? 'true' : 'false'); });
  }
  function miniRelease(m) { try { if (m && m.stream) m.stream.getTracks().forEach(t => t.stop()); } catch (e) {} if (m) m.stream = null; }
  function miniSend(m, blob) {
    m.busy = true; miniPaint();
    const fd = new FormData(), ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    fd.append('file', blob, 'speech.' + ext);
    let ctl = null; try { ctl = new AbortController(); } catch (e) {}
    const t = setTimeout(() => { if (ctl) ctl.abort(); }, WAIT_MS);
    fetch(API + 'transcribe', {method:'POST', body:fd, credentials:'same-origin', headers:{'Accept':'application/json'}, signal:ctl ? ctl.signal : undefined})
      .then(r => r.ok ? r.json() : null, () => null).catch(() => null)
      .then(d => { clearTimeout(t); if (d && typeof d.text === 'string') miniPut(m.bind, d.text); if (mini === m) mini = null; miniPaint(); });
  }
  function miniStop(m) {
    clearTimeout(m.timer);
    if (m.rec && m.rec.state !== 'inactive') {
      const r = m.rec;
      try { r.stop(); } catch (e) { m.rec = null; miniRelease(m); if (mini === m) mini = null; miniPaint(); return; }
      /* Safari иногда не присылает onstop: через 4 секунды завершаем сами */
      setTimeout(() => { if (m.rec === r && typeof r.onstop === 'function') r.onstop(); }, 4000);
    }
  }
  async function miniStart(bind) {
    if (busy || rec || starting || (mini && (mini.busy || mini.starting))) return; /* идёт другая запись или распознавание */
    if (mini && mini.rec) { const same = mini.bind === bind; miniStop(mini); if (same) return; }
    const m = mini = {bind, rec:null, stream:null, chunks:[], timer:null, busy:false, starting:true}; miniPaint();
    /* окно разрешения закрыли мимо кнопок: через 8 секунд кнопка снова работает */
    setTimeout(() => { if (mini === m && m.starting) { mini = null; miniPaint(); } }, 8000);
    let st; try { st = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, channelCount:1}}); }
    catch (e) { if (mini === m) mini = null; miniPaint(); return; }
    if (mini !== m) { try { st.getTracks().forEach(x => x.stop()); } catch (e) {} return; }
    m.stream = st; m.starting = false;
    const type = pickType(); let r;
    try { r = new MediaRecorder(st, type ? {mimeType:type, audioBitsPerSecond:48000} : {audioBitsPerSecond:48000}); }
    catch (e) { try { r = new MediaRecorder(st); } catch (x) { miniRelease(m); mini = null; miniPaint(); return; } }
    r.ondataavailable = e => { if (e.data && e.data.size) m.chunks.push(e.data); };
    r.onstop = () => { const parts = m.chunks; m.chunks = []; m.rec = null; miniRelease(m);
      const blob = new Blob(parts, {type:(r.mimeType || type || 'audio/webm')});
      if (!blob.size) { if (mini === m) mini = null; miniPaint(); return; }
      miniSend(m, blob); };
    try { if (/webm|ogg/.test(r.mimeType || type)) r.start(1000); else r.start(); } catch (e) { miniRelease(m); mini = null; miniPaint(); return; }
    m.rec = r; m.timer = setTimeout(() => miniStop(m), 60000); miniPaint();
  }
  function miniMount() {
    if (S.view === 'describe') return;
    document.querySelectorAll(MINI_SEL).forEach(el => {
      const host = el.parentElement, bind = bindOf(el); if (!host || !bind || host.querySelector(':scope > .xz-mic')) return;
      host.classList.add('xz-mic-host');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'xz-mic'; b.dataset.bind = bind; b.innerHTML = MIC;
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); miniStart(bind); });
      el.insertAdjacentElement('afterend', b);
    });
    miniPaint();
  }
  function miniInit() {
    miniStyle();
    if (typeof render === 'function') { const orig = render; render = function () { const r = orig.apply(this, arguments);
      /* ушли с экрана, где шла запись в поле: запись заканчиваем, микрофон не держим */
      try { if (mini && mini.rec && !fieldOf(mini.bind)) miniStop(mini); } catch (e) {}
      try { miniMount(); } catch (e) {} return r; }; }
    /* поле своего варианта появляется после отметки Другое без полной перерисовки: следим за экраном */
    try { new MutationObserver(() => { try { miniMount(); } catch (e) {} }).observe(document.getElementById('app'), {childList:true, subtree:true}); } catch (e) {}
    miniMount();
  }

  fetch(API + 'health', {credentials:'same-origin', headers:{'Accept':'application/json'}})
    .then(r => r.ok ? r.json() : null, () => null)
    .catch(() => null)
    .then(d => {
      if (!d || d.speech !== true) return;
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof window.MediaRecorder !== 'function') return;
      if (typeof A === 'undefined' || !A || typeof S === 'undefined' || !S) return;
      if (!hook()) return;
      A.voice = voice;
      try { miniInit(); } catch (e) { try { console.error('x-z-voice: кнопки голоса в полях не включены', e); } catch (x) {} }
      /* встроенный путь мог сказать, что голоса нет: на сервере он есть */
      if (S.voice === 'off') { S.voice = 'idle'; if (S.view === 'describe') ui(); }
    })
    .catch(e => { try { console.error('x-z-voice: голос через сервер не включён', e); } catch (x) {} });
  } catch (e) { try { console.error('x-z-voice: голос через сервер выключен', e); } catch (x) {} }
})();
