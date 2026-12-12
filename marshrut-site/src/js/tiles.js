/* ---------- стена кейсов: рисунки плашек собраны из SVG, фотографий нет ---------- */
const svg = body => `<svg class="art" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
const ART = {
  /* переписка: вопрос клиента и ответ, который печатается */
  'requests-assistant': () => svg(`<rect x="14" y="56" width="128" height="32" rx="16" fill="var(--fg)" opacity=".14"/><text x="28" y="76.5" font-size="12.5" font-weight="500" fill="var(--fg)">Можно на завтра?</text>
    <rect x="76" y="98" width="110" height="38" rx="19" fill="var(--fg)"/><text x="92" y="121.5" font-size="12.5" font-weight="500" fill="var(--bg)">Да, есть</text><g class="dots" fill="var(--bg)"><circle cx="152" cy="117" r="3.5"/><circle cx="162" cy="117" r="3.5"/><circle cx="172" cy="117" r="3.5"/></g>`),
  /* заказы: строки, которые сами встают в учёт */
  'orders-to-1c': () => svg([['WhatsApp: 36 коробок', 0], ['Почта: заказ на среду', 1], ['Проведено в 1С', 2]].map(([txt, i]) => `<rect x="${14 + i * 8}" y="${54 + i * 31}" width="${172 - i * 8}" height="26" rx="9" fill="var(--fg)" opacity="${i === 2 ? 1 : .14}"/><text x="${26 + i * 8}" y="${71.5 + i * 31}" font-size="11.5" font-weight="500" fill="${i === 2 ? 'var(--bg)' : 'var(--fg)'}">${txt}</text>`).join('') + `<path class="draw" d="M158 129l6 6 11-12" fill="none" stroke="var(--a)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  /* накладная под сканером */
  'docs-recognition': () => svg(`<g transform="rotate(-7 100 100)"><rect x="52" y="44" width="100" height="112" rx="8" fill="#fff"/><g fill="#0E1326" opacity=".28"><rect x="64" y="60" width="52" height="6" rx="3"/><rect x="64" y="76" width="76" height="5" rx="2.5"/><rect x="64" y="89" width="76" height="5" rx="2.5"/><rect x="64" y="102" width="60" height="5" rx="2.5"/><rect x="64" y="124" width="34" height="14" rx="4"/></g>
    <rect class="scan" x="44" y="62" width="116" height="5" rx="2.5" fill="var(--a)"/></g>`),
  /* дебиторка: просрочка идёт вниз */
  'receivables': () => svg([92, 78, 66, 50, 34].map((h, i) => `<rect x="${18 + i * 34}" y="${150 - h}" width="26" height="${h}" rx="6" fill="${i === 4 ? 'var(--a)' : 'var(--fg)'}" opacity="${i === 4 ? 1 : .22 + i * .12}"/>`).join('')),
  /* звонки: дорожка записи */
  'call-analytics': () => svg(`<g class="eq" fill="var(--a)">${[18, 42, 70, 30, 86, 54, 96, 38, 64, 24, 78, 46, 90, 32, 58, 20].map((h, i) => `<rect x="${14 + i * 11}" y="${102 - h / 2}" width="6" height="${h}" rx="3" style="animation-delay:${(i * 137) % 900}ms"/>`).join('')}</g>`),
  /* регламенты: строка поиска и найденный ответ */
  'knowledge-assistant': () => svg(`<rect x="16" y="56" width="168" height="34" rx="17" fill="#fff"/><circle cx="36" cy="73" r="7" fill="none" stroke="#0E1326" stroke-width="3"/><path d="M41 78l6 6" stroke="#0E1326" stroke-width="3" stroke-linecap="round"/><text x="52" y="77" font-size="11.5" font-weight="500" fill="#0E1326" opacity=".75">Как оформить возврат?</text>
    <rect x="28" y="102" width="144" height="8" rx="4" fill="var(--fg)" opacity=".2"/><rect x="28" y="118" width="144" height="12" rx="6" fill="var(--a)"/><rect x="28" y="138" width="96" height="8" rx="4" fill="var(--fg)" opacity=".2"/>`),
  /* карточки товаров */
  'product-cards': () => svg([0, 1, 2, 3].map(i => { const x = 34 + (i % 2) * 70, y = 48 + (i > 1) * 62, on = i === 1; return `<rect x="${x}" y="${y}" width="62" height="54" rx="10" fill="${on ? 'var(--a)' : 'var(--fg)'}" opacity="${on ? 1 : .18}"/><rect x="${x + 9}" y="${y + 34}" width="${on ? 38 : 28}" height="5" rx="2.5" fill="var(--fg)" opacity="${on ? .9 : .5}"/><rect x="${x + 9}" y="${y + 43}" width="20" height="4" rx="2" fill="var(--fg)" opacity=".4"/>`; }).join('')),
  /* прогноз спроса: факт и пунктир вперёд */
  'demand-forecast': () => svg(`<path class="draw" d="M14 132l26-18 24 10 26-34 22 14" fill="none" stroke="var(--fg)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M112 104l24-26 22 8 28-30" fill="none" stroke="var(--a)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 11"/><circle cx="112" cy="104" r="8" fill="var(--a)"/><circle class="ping" cx="112" cy="104" r="8" fill="var(--a)"/>`),
  /* камера на линии: один предмет помечен */
  'quality-vision': () => svg(`<path d="M22 70V52h18M178 70V52h-18M22 132v18h18M178 132v18h-18" fill="none" stroke="var(--fg)" stroke-width="4" stroke-linecap="round" opacity=".6"/>${[0, 1, 2, 3].map(i => `<rect x="${40 + i * 32}" y="${i === 2 ? 80 : 84}" width="22" height="${i === 2 ? 44 : 40}" rx="8" fill="${i === 2 ? 'var(--a)' : 'var(--fg)'}" opacity="${i === 2 ? 1 : .28}"/>`).join('')}<circle class="ping" cx="115" cy="102" r="18" fill="none" stroke="var(--a)" stroke-width="3"/>`),
  /* оборудование: пульс станка */
  'equipment-monitoring': () => svg(`<path d="M-60 104h320" stroke="var(--fg)" stroke-width="2" opacity=".18"/><path class="pulse" d="M-60 104h104l10-30 14 62 12-48 8 16h34l10-22 12 44 10-22h106" fill="none" stroke="var(--a)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
  /* поле с высоты: ряды, пролёт дрона, найденный участок */
  'field-monitoring': () => svg(`<g stroke="var(--fg)" stroke-width="7" opacity=".2">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => `<path d="M${-190 + i * 34} 340L${170 + i * 34} -130"/>`).join('')}</g><path d="M18 138c40-50 76 8 106-34s40-36 60-40" fill="none" stroke="var(--fg)" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/><circle cx="124" cy="104" r="9" fill="var(--a)"/><circle class="ping" cx="124" cy="104" r="9" fill="var(--a)"/>`)
};
const COLORS = {
  'requests-assistant':['c-sun', 'c-blue', 'c-pink', 'c-ink', 'c-mint', 'c-sky'], 'orders-to-1c':['c-sky', 'c-ink', 'c-cream'], 'docs-recognition':['c-tomato', 'c-pine', 'c-blue', 'c-sun'],
  'receivables':['c-mint', 'c-pink', 'c-cream'], 'call-analytics':['c-ink', 'c-blue'], 'knowledge-assistant':['c-pink', 'c-sky'], 'product-cards':['c-tomato', 'c-sun'],
  'demand-forecast':['c-cream'], 'quality-vision':['c-pine', 'c-ink', 'c-sky', 'c-tomato', 'c-mint', 'c-blue'], 'equipment-monitoring':['c-ink', 'c-pine'], 'field-monitoring':['c-mint', 'c-sun', 'c-pine']
};
const TAG = {'requests-assistant':'Заявки в мессенджерах', 'orders-to-1c':'Заказы в 1С', 'docs-recognition':'Накладные и акты', 'receivables':'Дебиторка', 'call-analytics':'Звонки продаж', 'knowledge-assistant':'Ответы по регламентам',
  'product-cards':'Карточки товаров', 'demand-forecast':'Прогноз закупок', 'quality-vision':'Брак на линии', 'equipment-monitoring':'Поломки оборудования', 'field-monitoring':'Поля с дронов'};
const ARROW = '<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8h19M13 1.5L20 8l-7 6.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const figure = c => `${num(c.base)}${ARROW}${num(c.fact)} <small>${esc(c.unit)}</small>`;
/* порядок стены: задачи чередуются, чтобы рядом не стояли одинаковые рисунки */
function wallCases() {
  const groups = {}, seen = new Set(); D.cases.filter(c => c.outcome !== 'missed').forEach(c => { const k = c.client + c.solution; if (seen.has(k)) return; seen.add(k); (groups[c.solution] = groups[c.solution] || []).push(c); });
  const keys = Object.keys(groups), out = []; let left = true;
  while (left) { left = false; for (const k of keys) { const c = groups[k].shift(); if (c) { out.push(c); left = true; } } }
  return out;
}
const TILE_H = {'':290, 'h-s':230, 'h-l':360}, COL_TOP = [0, -140, -60, -190, -90, -30];
function tile(c, i, seen, h, deep) {
  const n = seen[c.solution] = (seen[c.solution] || 0) + 1, cols = COLORS[c.solution];
  return `<button class="tile ${cols[(n - 1) % cols.length]} ${h}" style="--i:${i}" data-a="same" data-id="${c.id}"${deep ? ' tabindex="-1" data-deep="1"' : ''} aria-label="${esc(c.client)}: ${esc(low(c.metric))} было ${num(c.base)}, стало ${num(c.fact)} ${esc(c.unit)}. Хочу так же">
    ${ART[c.solution]()}<span class="who">${esc(c.client)}<small>${TAG[c.solution]}</small></span><span class="num">${figure(c)}</span>
    <span class="cap"><b>${esc(sols[c.solution].short)}</b><span>${esc(c.metric)}: было ${num(c.base)}, стало ${num(c.fact)} ${esc(c.unit)}</span><span>${c.days} ${plural(c.days, 'день', 'дня', 'дней')}, ${rub(c.sum)}, ${OUT[c.outcome]}</span><span class="go">Хочу так же</span></span>
  </button>`;
}
/* плашки раскладываются в самую короткую колонку, чтобы низ стены был ровным */
function wall(cols) {
  const list = wallCases(), seen = {}, out = Array.from({length:cols}, () => []), hs = COL_TOP.slice(0, cols);
  list.forEach((c, i) => { const h = ['', 'h-l', 'h-s', '', 'h-s', 'h-l', ''][i % 7]; let k = i < cols ? i : hs.indexOf(Math.min(...hs));
    out[k].push(tile(c, i, seen, h, hs[k] > 1240)); hs[k] += TILE_H[h] + 12; });
  return out.map(col => `<div class="wall-col">${col.join('')}</div>`).join('');
}
