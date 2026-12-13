/* ---------- голос через сервер: запись MediaRecorder, распознавание SaluteSpeech на /api/v12/transcribe ----------
   Включается, только если сайт открыт по http или https, сервер отвечает speech: true на GET health
   и в браузере есть getUserMedia и MediaRecorder. Иначе остаётся встроенное распознавание из x-flow.js.
   Вёрстка та же: кнопка #vbtn, подпись #vnote, состояние S.voice (idle, rec, denied). */
(function () {
  'use strict';
  /* Сбой здесь не роняет страницу: голос остаётся встроенным из x-flow.js */
  try {
  if (!(location.protocol === 'http:' || location.protocol === 'https:')) return;
  if (typeof fetch !== 'function') return;
  const API = '/api/v12/';
  const MAX_MS = 60000, WAIT_MS = 30000;
  const FAIL = 'Не получилось распознать. Попробуйте ещё раз или впишите текст.';

  let rec = null, stream = null, chunks = [], timer = null, cancelled = false;
  let busy = false, note = '';

  const pickType = () => {
    const ok = t => { try { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); } catch (e) { return false; } };
    return ['audio/webm;codecs=opus', 'audio/mp4'].find(ok) || '';
  };
  const release = () => { if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} } stream = null; };

  /* поверх voiceUi из x-flow.js: ожидание ответа и своя подпись */
  function paint() {
    if (S.view !== 'describe') return;
    const b = document.getElementById('vbtn');
    if (!b) return;
    if (busy) { b.disabled = true; b.setAttribute('aria-busy', 'true'); const s = b.querySelector('span'); if (s) s.textContent = 'Распознаю речь...'; }
    else { b.disabled = false; b.removeAttribute('aria-busy'); }
    const n = document.getElementById('vnote');
    if (n && note) { n.textContent = note; n.hidden = false; }
  }
  const ui = () => {
    try { if (typeof voiceUi === 'function') voiceUi(); else if (typeof render === 'function') render(); } catch (e) {}
    try { paint(); } catch (e) {}
  };

  function append(text) {
    const base = S.form.words.replace(/\s+$/, ''), sep = base ? ' ' : '';
    const v = (base + sep + text.trim()).slice(0, 1000);
    S.form.words = v;
    const el = document.getElementById('desc'); if (el) el.value = v;
    const c = document.getElementById('desc-n'); if (c) c.textContent = v.length + '/1000';
  }

  function send(blob) {
    busy = true; note = ''; ui();
    const fd = new FormData();
    const ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    fd.append('file', blob, 'speech.' + ext);
    let ctl = null; try { ctl = new AbortController(); } catch (e) {}
    const t = setTimeout(() => { if (ctl) ctl.abort(); }, WAIT_MS);
    fetch(API + 'transcribe', {method:'POST', body:fd, credentials:'same-origin', headers:{'Accept':'application/json'}, signal:ctl ? ctl.signal : undefined})
      .then(r => r.ok ? r.json() : null, () => null)
      .catch(() => null)
      .then(d => {
        clearTimeout(t); busy = false;
        if (S.view !== 'describe') return;
        const text = d && typeof d.text === 'string' ? d.text.trim() : '';
        if (text) { note = ''; append(text); } else note = FAIL;
        S.voice = 'idle'; ui();
      });
  }

  /* остановка записи: send false значит выбросить звук (ушли с экрана) */
  function stop(sendIt) {
    clearTimeout(timer); timer = null;
    cancelled = !sendIt;
    if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch (e) { rec = null; release(); } }
    else { rec = null; release(); }
    if (S.voice === 'rec') S.voice = 'idle';
  }

  async function start() {
    note = '';
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({audio:true}); }
    catch (e) {
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') { S.voice = 'denied'; note = 'Доступ к микрофону закрыт. Разрешите микрофон в настройках браузера или наберите текст в поле.'; }
      else { S.voice = 'idle'; note = 'Микрофон не найден. Наберите текст в поле.'; }
      if (S.view === 'describe') ui();
      return;
    }
    if (S.view !== 'describe') { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; chunks = []; cancelled = false;
    const type = pickType();
    let r;
    try { r = type ? new MediaRecorder(s, {mimeType:type}) : new MediaRecorder(s); }
    catch (e) { release(); S.voice = 'idle'; note = FAIL; return ui(); }
    r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      const parts = chunks; chunks = []; rec = null; release();
      if (cancelled) return;
      const blob = new Blob(parts, {type:(r.mimeType || type || 'audio/webm')});
      if (!blob.size) { S.voice = 'idle'; note = FAIL; if (S.view === 'describe') ui(); return; }
      send(blob);
    };
    try { r.start(); } catch (e) { release(); S.voice = 'idle'; note = FAIL; return ui(); }
    rec = r; S.voice = 'rec'; ui();
    timer = setTimeout(() => { if (rec) { stop(true); ui(); } }, MAX_MS);
  }

  function voice() {
    if (busy) return;
    if (S.voice === 'rec' && rec) { stop(true); return ui(); }
    if (S.voice === 'rec') { if (typeof voiceStop === 'function') voiceStop(); else S.voice = 'idle'; return ui(); } /* шла встроенная запись, начатая до ответа health */
    if (S.view !== 'describe') return;
    start();
  }

  /* уход с экрана описания во время записи: запись выбрасывается, микрофон освобождается */
  function hook() {
    if (typeof render !== 'function') return false;
    const orig = render;
    render = function () {
      try { if (S.view !== 'describe') { if (rec || stream) stop(false); note = ''; } } catch (e) {}
      const out = orig.apply(this, arguments);
      try { if (S.view === 'describe' && (busy || note)) paint(); } catch (e) {}
      return out;
    };
    return true;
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
      /* встроенный путь мог сказать, что голоса нет: на сервере он есть */
      if (S.voice === 'off') { S.voice = 'idle'; if (S.view === 'describe') ui(); }
    })
    .catch(e => { try { console.error('x-z-voice: голос через сервер не включён', e); } catch (x) {} });
  } catch (e) { try { console.error('x-z-voice: голос через сервер выключен', e); } catch (x) {} }
})();
