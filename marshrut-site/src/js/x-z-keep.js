/* ---------- память пути: перезагрузка страницы не теряет путь ----------
   Пока человек идёт по шагам до отправки брифа, состояние пути лежит в памяти вкладки (sessionStorage, ключ horda.path).
   Перезагрузил страницу: открывается тот же шаг со всем введённым. После отправки брифа перезагрузка открывает Мой запрос.
   Человек сам ушёл на главную, в кейсы или к исполнителям: память пути стирается. Адрес с ?reset тоже её стирает.
   Закрыл вкладку: память пропадает сама. Сбой здесь оставляет прежнее поведение. */
(function () {
  'use strict';
  try {
    const KEY = 'horda.path', TTL = 6 * 3600 * 1000;
    const PATH = ['describe', 'pick5', 'fq1', 'fq2', 'fq3', 'budget', 'fwhen', 'fcomp', 'frole', 'fpos', 'ready', 'contact', 'fcode'];
    const AFTER = ['fproj', 'fseen'];
    /* экраны ожидания не возвращаем: человек попадёт на шаг перед ними */
    const MAP = {scan: 'describe', fgen: 'fpos'};
    const store = (() => { try { const t = '__xz'; sessionStorage.setItem(t, '1'); sessionStorage.removeItem(t); return sessionStorage; } catch (e) { return null; } })();
    if (!store) return;
    let resetAt = false;
    try { const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]; resetAt = /[?&]reset\b/.test(location.search) || !!(nav && nav.name && /[?&]reset\b/.test(new URL(nav.name).search)); } catch (e) {}
    if (resetAt) { try { store.removeItem(KEY); } catch (e) {} }

    let restored = false;
    function save() {
      if (!restored) return; /* до попытки возврата ничего не пишем, иначе главная при загрузке сотрёт память */
      try {
        if (typeof S === 'undefined' || !S) return;
        const v = MAP[S.view] || S.view;
        if (PATH.includes(v) && !S.request) {
          store.setItem(KEY, JSON.stringify({at:Date.now(), view:v, task:S.task || null, industry:S.industry || null, brief:S.brief, budget:S.budget, loss:S.loss === undefined ? null : S.loss,
            nk:S.nk, words:S.form ? S.form.words : '', auto:S.auto, guessed:!!S.guessed, caseId:S.caseId || null, p5text:S.p5text || '', seen:!!S.seen, scanned:!!S.scanned,
            stack:Array.isArray(S.stack) ? S.stack.slice(-20) : [], fx:S.fx}));
        } else if (AFTER.includes(v) && S.request) store.setItem(KEY, JSON.stringify({at:Date.now(), view:v}));
        else store.removeItem(KEY);
      } catch (e) {}
    }
    function restore() {
      restored = true;
      let d = null; try { d = JSON.parse(store.getItem(KEY) || 'null'); } catch (e) { d = null; }
      if (!d || typeof d !== 'object' || typeof d.at !== 'number' || Date.now() - d.at > TTL) { try { store.removeItem(KEY); } catch (e) {} return; }
      if (S.view !== 'home' || S.role !== 'customer') return;
      try {
        if (AFTER.includes(d.view)) {
          if (typeof fxLoad === 'function' && fxLoad() && A && typeof A.myRequest === 'function') { A.myRequest(); if (d.view === 'fseen' && S.request) go('fseen', 'customer'); }
          return;
        }
        if (d.view === 'fpos' && typeof fxRoleSelf === 'function' && fxRoleSelf()) d.view = 'frole'; /* шаг должности пропускается, когда человек решает сам */
        if (!PATH.includes(d.view) || S.request) return;
        if (d.task && !(typeof sols !== 'undefined' && sols[d.task])) return;
        const f = Object.assign(fxNew(), d.fx && typeof d.fx === 'object' ? d.fx : {});
        f.code = Object.assign(fxNew().code, (d.fx && d.fx.code) || {});
        f.modal = null; f.edit = null; f.skel = null;
        Object.assign(S, {task:d.task || null, industry:d.industry || null, brief:Object.assign(newBrief(), d.brief || {}), budget:Object.assign({mode:null, lo:0, hi:0, own:''}, d.budget || {}),
          loss:d.loss == null ? undefined : d.loss, nk:Object.assign(fxNk(), d.nk || {}), auto:d.auto || {}, guessed:!!d.guessed, caseId:d.caseId || null, p5text:d.p5text || '',
          seen:!!d.seen, scanned:!!d.scanned, fx:f, via:'A', role:'customer', err:''});
        if (S.form) S.form.words = typeof d.words === 'string' ? d.words : '';
        S.stack = Array.isArray(d.stack) ? d.stack.filter(x => Array.isArray(x) && typeof x[0] === 'string') : [];
        /* возврат с экрана ожидания: наверху стека тот же шаг, иначе первое Назад ничего не сделает */
        if (S.stack.length && S.stack[S.stack.length - 1][0] === d.view) S.stack.pop();
        if (!S.stack.length) S.stack = [['home', 'customer']];
        /* записи истории браузера до перезагрузки несут номера 1..k: свой счёт начинаем выше, чтобы первое Назад браузера сработало */
        S.hpos = S.hseq = 1e6;
        if (['ready', 'contact', 'fcode'].includes(d.view) && typeof fixPicks === 'function') { S.picks = null; fixPicks(); }
        try { if (typeof window.__xzRevive === 'function') window.__xzRevive(); } catch (e) {}
        S.view = d.view;
        /* текущая запись истории и память кнопок назад и вперёд из data.js знают этот шаг */
        try { history.replaceState({n:S.hpos}, ''); } catch (e) {}
        try { if (typeof navKeep === 'function') navKeep(); } catch (e) {}
        render(true);
      } catch (e) {
        try { console.error('[x-z-keep] путь не вернулся', e); store.removeItem(KEY); } catch (x) {}
      }
    }
    /* пишем после каждой отрисовки, после ввода (поле описания меняется без перерисовки) и при уходе со страницы */
    if (typeof render === 'function') {
      const origRender = render;
      render = function () { const r = origRender.apply(this, arguments); save(); return r; };
    }
    let t = null;
    document.addEventListener('input', () => { if (t) clearTimeout(t); t = setTimeout(save, 400); }, true);
    window.addEventListener('pagehide', save);
    /* возвращаем после запуска сайта: zz-boot.js уже нарисовал главную */
    setTimeout(restore, 0);
  } catch (e) { try { console.error('[x-z-keep] память пути выключена', e); } catch (x) {} }
})();
