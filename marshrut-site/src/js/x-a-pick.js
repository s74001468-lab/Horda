/* Общий выбор из списка с поиском (версия 12). Видно четыре строки, остальное прокручивается внутри.
   Вызов: pickSearch({id, items:[{v, t, sub}], value, ph, act, own}) возвращает разметку.
   Выбор строки вызывает A[act]({v, id}); своя строка (own) вызывает A[act]({v:'__own', text, id}).
   Список фильтруется на месте, без перерисовки экрана: поле не теряет фокус. */
const PKS = {};
const PKS_ICON = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M13.4 13.4L17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
function pksRows(o) {
  const q = (o.q || '').trim().toLowerCase();
  /* ищем по началу слова: cto не должен находить director */
  const hit = i => { const text = (i.t + ' ' + (i.sub || '')).toLowerCase(), words = text.split(/[^a-zа-яё0-9]+/); return q.split(/\s+/).every(w => words.some(x => x.startsWith(w))) || text.startsWith(q); };
  let list = o.items.filter(i => !q || hit(i));
  if (!q && o.top && o.value != null && o.value !== '') list = [...list.filter(i => String(i.v) === String(o.value)), ...list.filter(i => String(i.v) !== String(o.value))];
  const exact = list.some(i => i.t.toLowerCase() === q || (i.sub || '').toLowerCase() === q);
  let rows = list.map((i, k) => `<button type="button" class="pks-o${String(i.v) === String(o.value) ? ' sel' : ''}${k === (o.hi || 0) ? ' on' : ''}" role="option" aria-selected="${String(i.v) === String(o.value)}" data-pks-v="${esc(String(i.v))}" tabindex="-1"><span>${esc(i.t)}</span>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</button>`).join('');
  if (o.own && q && !exact) rows += `<button type="button" class="pks-o pks-own${!list.length ? ' on' : ''}" role="option" aria-selected="false" data-pks-v="__own" tabindex="-1"><span>${esc(o.own)}: ${esc((o.q || '').trim())}</span></button>`;
  if (!rows) rows = `<p class="pks-e">${esc(o.empty || 'Ничего не нашлось')}</p>`;
  return rows;
}
function pickSearch(o) {
  const prev = PKS[o.id] || {}; o.q = o.q != null ? o.q : prev.q || ''; o.hi = 0; PKS[o.id] = o;
  return `<div class="pks" data-pks="${esc(o.id)}"><label class="sr" for="pks-${esc(o.id)}">${esc(o.ph || 'Найти')}</label>
    <div class="pks-f">${PKS_ICON}<input id="pks-${esc(o.id)}" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(o.ph || 'Найти')}" value="${esc(o.q)}" data-pks-in="${esc(o.id)}" role="combobox" aria-expanded="true" aria-controls="pks-l-${esc(o.id)}"></div>
    <div class="pks-l" id="pks-l-${esc(o.id)}" role="listbox" aria-label="${esc(o.label || o.ph || 'Список')}">${pksRows(o)}</div></div>`;
}
function pksReset(id) { if (PKS[id]) { PKS[id].q = ''; PKS[id].hi = 0; } }
function pksRedraw(id) { const o = PKS[id], l = document.getElementById('pks-l-' + id); if (!o || !l) return; l.innerHTML = pksRows(o); const on = l.querySelector('.pks-o.on'); if (on && on.scrollIntoView) on.scrollIntoView({block:'nearest'}); }
function pksPick(id, v) { const o = PKS[id]; if (!o || typeof A[o.act] !== 'function') return; if (v === '__own') A[o.act]({v:'__own', text:(o.q || '').trim(), id}); else A[o.act]({v, id}); }
document.addEventListener('input', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (!id || !PKS[id]) return; PKS[id].q = e.target.value; PKS[id].hi = 0; pksRedraw(id); });
document.addEventListener('keydown', e => { const id = e.target.dataset && e.target.dataset.pksIn; if (!id || !PKS[id]) return; const l = document.getElementById('pks-l-' + id); if (!l) return; const rows = [...l.querySelectorAll('.pks-o')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!rows.length) return; const k = Math.max(0, rows.findIndex(r => r.classList.contains('on'))), n = e.key === 'ArrowDown' ? (k + 1) % rows.length : (k - 1 + rows.length) % rows.length; rows.forEach((r, i) => r.classList.toggle('on', i === n)); PKS[id].hi = n; rows[n].scrollIntoView({block:'nearest'}); }
  else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const r = rows.find(x => x.classList.contains('on')) || rows[0]; if (r) pksPick(id, r.dataset.pksV); } }, true);
document.addEventListener('click', e => { const r = e.target.closest && e.target.closest('.pks-o'); if (!r) return; const box = r.closest('[data-pks]'); if (box) pksPick(box.dataset.pks, r.dataset.pksV); });
