/* Общий выбор из списка с поиском (версия 12). Видно четыре строки, остальное прокручивается внутри, полоса прокрутки видна всегда.
   Вызов: pickSearch({id, items:[{v, t, sub}], value, ph, act, own, ...}) возвращает разметку.
   Выбор строки вызывает A[act]({v, id, typed}); своя строка (own) вызывает A[act]({v:'__own', text, id}).
   Необязательное:
     drop:true        поле со скрытым списком: список раскрывается по нажатию и закрывается после выбора
     shown            что показать в закрытом поле (если выбрано своё значение, которого нет в items)
     near:fn(text)    если прямых совпадений нет, вернуть v ближайшей строки: покажем её как Ближе всего
     top:true         выбранная строка стоит первой, пока поле пустое
     empty            текст, когда ничего не нашлось; emptyAct и emptyDo: подпись и действие A[emptyDo] кнопки под ним
   Список фильтруется на месте, без перерисовки экрана: поле не теряет фокус. */
const PKS = {};
const PKS_ICON = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M13.4 13.4L17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const PKS_CARET = '<svg class="pks-car" width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const pksNorm = s => String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е');
function pksRows(o) {
  const raw = (o.q || '').trim(), q = pksNorm(raw);
  /* ищем по началу слова: cto не должен находить director */
  const hit = i => { const text = pksNorm(i.t + ' ' + (i.sub || '')), words = text.split(/[^a-zа-я0-9]+/); return q.split(/\s+/).every(w => words.some(x => x.startsWith(w))) || text.startsWith(q); };
  let list = o.items.filter(i => !q || hit(i));
  if (!q && o.top && o.value != null && o.value !== '') list = [...list.filter(i => String(i.v) === String(o.value)), ...list.filter(i => String(i.v) !== String(o.value))];
  const exact = list.some(i => pksNorm(i.t) === q || pksNorm(i.sub) === q);
  let near = null;
  if (q && !list.length && typeof o.near === 'function') { let v = null; try { v = o.near(raw); } catch (e) {} near = v != null ? o.items.find(i => String(i.v) === String(v)) || null : null; }
  const selAt = list.findIndex(i => String(i.v) === String(o.value)), hi = o.hi != null ? o.hi : (!q && selAt >= 0 ? selAt : 0);
  const row = (i, on, extra) => `<button type="button" class="pks-o${String(i.v) === String(o.value) ? ' sel' : ''}${on ? ' on' : ''}${extra ? ' ' + extra : ''}" role="option" aria-selected="${String(i.v) === String(o.value)}" data-pks-v="${esc(String(i.v))}"${extra === 'pks-near' ? ' data-pks-near="1"' : ''} tabindex="-1"><span>${esc(i.t)}</span>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</button>`;
  let rows = list.map((i, k) => row(i, k === hi)).join('');
  if (near) rows += `<p class="pks-n">Точного совпадения нет. Ближе всего:</p>${row(near, true, 'pks-near')}`;
  if (o.own && q && !exact) rows += `<button type="button" class="pks-o pks-own${!list.length && !near ? ' on' : ''}" role="option" aria-selected="false" data-pks-v="__own" tabindex="-1"><span>${esc(o.own)}: ${esc(raw)}</span></button>`;
  if (!list.length && !near) rows = `<p class="pks-e">${esc(o.empty || 'Ничего не нашлось')}</p>` + (o.own && q ? rows : '') + (o.emptyAct && o.emptyDo ? `<button type="button" class="pks-o pks-act${o.own && q ? '' : ' on'}" role="option" aria-selected="false" data-pks-v="__act" tabindex="-1"><span>${esc(o.emptyAct)}</span></button>` : '');
  return rows;
}
function pickSearch(o) {
  const prev = PKS[o.id] || {}; o.q = o.q != null ? o.q : prev.q || ''; o.hi = null; o.open = !!(o.drop && prev.open); PKS[o.id] = o;
  const sel = o.items.find(i => String(i.v) === String(o.value)), shown = o.shown || (sel ? sel.t : '');
  o.shownText = shown;
  return `<div class="pks${o.drop ? ' pks-drop' : ''}${o.open ? ' open' : ''}" data-pks="${esc(o.id)}"><label class="sr" for="pks-${esc(o.id)}">${esc(o.ph || 'Найти')}</label>
    <div class="pks-f">${o.drop ? '' : PKS_ICON}<input id="pks-${esc(o.id)}" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(o.ph || 'Найти')}" value="${esc(o.drop && !o.open ? shown : o.q)}" data-pks-in="${esc(o.id)}" role="combobox" aria-expanded="${o.drop ? o.open : true}" aria-controls="pks-l-${esc(o.id)}">${o.drop ? PKS_CARET : ''}</div>
    <div class="pks-l" id="pks-l-${esc(o.id)}" role="listbox" aria-label="${esc(o.label || o.ph || 'Список')}">${pksRows(o)}</div></div>`;
}
function pksReset(id) { if (PKS[id]) { PKS[id].q = ''; PKS[id].hi = null; } }
function pksRedraw(id) { const o = PKS[id], l = document.getElementById('pks-l-' + id); if (!o || !l) return; l.innerHTML = pksRows(o); const on = l.querySelector('.pks-o.on'); if (on) l.scrollTop = Math.max(0, on.offsetTop - l.clientHeight / 2 + on.offsetHeight / 2); }
function pksOpen(id, on) { const o = PKS[id]; if (!o || !o.drop || o.open === on) return; o.open = on; const box = document.querySelector(`[data-pks="${CSS.escape(id)}"]`), inp = document.getElementById('pks-' + id); if (!box || !inp) return;
  box.classList.toggle('open', on); inp.setAttribute('aria-expanded', on);
  if (on) { o.q = ''; o.hi = null; inp.value = ''; pksRedraw(id); } else { o.q = ''; inp.value = o.shownText || ''; } }
function pksPick(id, v, near) { const o = PKS[id]; if (!o) return; const text = (o.q || '').trim();
  if (v === '__act') { if (typeof A[o.emptyDo] === 'function') { if (o.drop) o.open = false; A[o.emptyDo]({id, text}); } return; }
  if (typeof A[o.act] !== 'function') return; if (o.drop) o.open = false;
  if (v === '__own') A[o.act]({v:'__own', text, id}); else A[o.act]({v, id, typed:near ? text : ''}); }
document.addEventListener('input', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (!id || !PKS[id]) return; if (PKS[id].drop && !PKS[id].open) { PKS[id].open = true; const box = e.target.closest('[data-pks]'); if (box) box.classList.add('open'); e.target.setAttribute('aria-expanded', 'true'); }
  PKS[id].q = e.target.value; PKS[id].hi = 0; pksRedraw(id); });
document.addEventListener('focusin', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (id && PKS[id] && PKS[id].drop) pksOpen(id, true); });
document.addEventListener('mousedown', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (id && PKS[id] && PKS[id].drop && document.activeElement === e.target) pksOpen(id, true); });
document.addEventListener('focusout', e => { const box = e.target.closest && e.target.closest('.pks-drop'); if (!box) return; const id = box.dataset.pks;
  setTimeout(() => { const cur = document.querySelector(`[data-pks="${CSS.escape(id)}"]`); if (cur && !cur.contains(document.activeElement)) pksOpen(id, false); }, 120); });
document.addEventListener('keydown', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (!id || !PKS[id]) return; const l = document.getElementById('pks-l-' + id); if (!l) return; const rows = [...l.querySelectorAll('.pks-o')];
  if (e.key === 'Escape' && PKS[id].drop && PKS[id].open) { e.preventDefault(); e.stopPropagation(); pksOpen(id, false); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (PKS[id].drop && !PKS[id].open) { pksOpen(id, true); return; } if (!rows.length) return; const k = Math.max(0, rows.findIndex(r => r.classList.contains('on'))), n = e.key === 'ArrowDown' ? (k + 1) % rows.length : (k - 1 + rows.length) % rows.length; rows.forEach((r, i) => r.classList.toggle('on', i === n)); PKS[id].hi = n; const r = rows[n]; if (r.offsetTop < l.scrollTop) l.scrollTop = r.offsetTop; else if (r.offsetTop + r.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = r.offsetTop + r.offsetHeight - l.clientHeight; }
  else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (PKS[id].drop && !PKS[id].open) { pksOpen(id, true); return; } const r = rows.find(x => x.classList.contains('on')) || rows[0]; if (r) pksPick(id, r.dataset.pksV, r.dataset.pksNear === '1'); } }, true);
document.addEventListener('click', e => { const r = e.target.closest && e.target.closest('.pks-o'); if (!r) return; const box = r.closest('[data-pks]'); if (box) pksPick(box.dataset.pks, r.dataset.pksV, r.dataset.pksNear === '1'); });
