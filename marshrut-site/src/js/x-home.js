/* ---------- Хорда, версия 12, FE1: главная, стена обложек, раскрытый кейс, лента, избранное ----------
   Окно главной с вырезом под пилюлю Описать задачу (форма окна считается в JS и ставится через clip-path).
   Вокруг окна плашки растворяются в белое (белый слой с маской из canvas), при прокрутке растворение уходит.
   Обложка кейса (версия 13): картина из x-b-scenes.js (sceneSvg) или фото, поверх имя компании знаком; цифра и что внедрили проявляются при наведении.
   На стене и в ленте только открытые кейсы рынка (MARKET). Демонстрационный проект раскрывается из других экранов через A.xopen. */

/* ---------- отрасли: подписи и слова для поиска (copy.md, таблица А4) ---------- */
const XSEC = Object.fromEntries(SECTORS.map(s => [s.id, s]));
const XLBL = {agro:'Сельское хозяйство', tourism:'Гостиницы и рестораны', trade:'Торговля', industry:'Производство', medicine:'Медицина и клиники',
  construction:'Строительство и недвижимость', logistics:'Перевозки и склад', it:'Услуги и ИТ'};
const XFIND = {agro:'агро агрохолдинг ферма фермер зерно зерновое пшеница теплица животноводство птицефабрика виноградник сад урожай поле хозяйство',
  tourism:'гостиница отель хостел ресторан кафе кофейня бар столовая общепит санаторий турбаза курорт туризм база отдыха доставка еды',
  trade:'магазин розница опт оптовый маркетплейс дистрибуция дистрибьютор автосалон салон торговля сеть магазинов интернет-магазин',
  industry:'завод цех фабрика производство пищевое металл выпуск станки комбинат молочный хлебозавод',
  medicine:'клиника стоматология лаборатория больница медцентр медицина поликлиника аптека врач',
  construction:'стройка строительство застройщик девелопер жк ук управляющая ремонт недвижимость риелтор стройматериалы',
  logistics:'склад доставка транспорт перевозки логистика терминал экспедиция грузоперевозки такси автопарк порт',
  it:'ит it айти банк финансы страхование консалтинг агентство энергосбыт разработка связь телеком услуги'};
const xLbl = id => XLBL[id] || (XSEC[id] ? XSEC[id].name : '');
const xSecOf = ind => (SECTORS.find(s => s.ind.includes(ind)) || SECTORS[SECTORS.length - 1]).id;
const xn = s => String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е');
const xHash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const XKUB = /Краснодар|Сочи|Новороссийск|Кубан/;
const XNUM = {2:'два', 3:'три', 4:'четыре', 5:'пять', 6:'шесть'};
const XNUMA = {2:'две', 3:'три', 4:'четыре', 5:'пять', 6:'шесть'};
const xCount = (n, a, b, c) => n + ' ' + plural(n, a, b, c);

/* ---------- кейсы ---------- */
function xMarket(m) {
  const t = CTEXT[m.id] || {}, sector = XSEC[m.sector] ? m.sector : 'it', company = m.company || '';
  const pts = Array.isArray(t.points) && t.points.length ? t.points
    : [{label:'Задача', text:m.task}, {label:'Что сделали', text:m.what}, {label:'Что это дало', text:m.result}, {label:'Кто делал', text:m.implementer}].filter(p => p.text);
  return {kind:'market', id:m.id, sector, solution:m.solution || 'other', company, place:m.place || '', task:m.task || '', what:m.what || '', result:m.result || '',
    year:m.year || '', tech:(m.tech || []).slice(0, 3), implementer:m.implementer || '', source_name:m.source_name || '', source_title:m.source_title || '', source_url:m.source_url || '',
    brand:t.brand || company || xLbl(sector), headline:t.headline || m.task || company, short:t.what_short || m.task || '', hover:t.hover || m.task || m.what || '',
    points:pts, caveat:t.caveat || m.note || null, kub:XKUB.test(m.place || '')};
}
function xDemo(c) {
  const t = CTEXT[c.id] || {}, parts = c.client.split(', '), s = sols[c.solution] || {}, p = perf[c.performer];
  return {kind:'demo', id:c.id, sector:xSecOf(c.industry), industry:c.industry, solution:c.solution, company:parts[0], place:parts.slice(1).join(', '), task:c.title, what:c.title,
    result:`${c.metric}: было ${num(c.base)} ${c.unit}, стало ${num(c.fact)} ${c.unit}`, year:'', tech:(s.systems || []).slice(0, 3), implementer:p ? p.name : '', source_name:'', source_title:'', source_url:'',
    brand:t.brand || parts[0], headline:t.headline || c.title, short:t.what_short || s.short || c.title, hover:t.hover || c.title,
    points:Array.isArray(t.points) && t.points.length ? t.points : [{label:'Задача', text:c.title}, {label:'Что это дало', text:`${c.metric}: было ${num(c.base)} ${c.unit}, стало ${num(c.fact)} ${c.unit}`}],
    caveat:t.caveat || null, kub:false, demo:{base:c.base, fact:c.fact, unit:c.unit, metric:c.metric}};
}
let XM = null;
const xAll = () => XM || (XM = MARKET.map(xMarket));
const xById = id => xAll().find(x => x.id === id) || ((D.cases || []).find(c => c.id === id) ? xDemo(D.cases.find(c => c.id === id)) : null);
/* частые типы задач по всей подборке: четыре кейса и больше */
const XFREQ = (() => { const n = {}; MARKET.forEach(m => { if (m.solution && m.solution !== 'other') n[m.solution] = (n[m.solution] || 0) + 1; }); return new Set(Object.keys(n).filter(k => n[k] >= 4)); })();
const XFREQ_TIP = 'Похожих проектов в нашей подборке больше других. Статистику рынка мы не ведём.';
const xSrcName = x => String(x.source_name || '').split(',')[0].replace(/\s*\([^)]*\)/g, '').trim();
const xSrc = x => x.kind === 'demo' ? 'Демонстрационный проект' : [xSrcName(x), x.year].filter(Boolean).join(', ');
const xIni = s => (String(s).replace(/^[^A-Za-zА-Яа-яЁё0-9]+/, '').charAt(0) || '·').toUpperCase();
/* фото: своё по id кейса; иначе снимки отрасли (ключ agro-что-угодно) раздаются кейсам отрасли по хэшу id */
const xPhoto = x => { if (PHOTOS[x.id]) return PHOTOS[x.id]; const ks = Object.keys(PHOTOS).filter(k => k.indexOf(x.sector + '-') === 0 && !xById(k)).sort(); return ks.length ? PHOTOS[ks[xHash(x.id) % ks.length]] : null; };

/* цифра обложки: из VIZ; у демонстрационного проекта было и стало из базы */
function xViz(x) {
  const v = typeof VIZ === 'object' && VIZ ? VIZ[x.id] : null;
  if (v) return v;
  if (x.demo) return {kind:'beforeafter', big:num(x.demo.fact) + ' ' + x.demo.unit, from:num(x.demo.base) + ' ' + x.demo.unit, cap:low(x.demo.metric), dir:x.demo.fact < x.demo.base ? 'down' : 'up', soft:false, motif:'data'};
  return {kind:'none', big:null, from:null, cap:'', dir:'flat', soft:false, motif:'other'};
}
const xVs = v => v.kind === 'beforeafter' && /против/.test(v.cap || '');
/* ширина строки в долях кегля: на неё делится ширина плашки */
const xEm = t => [...String(t)].reduce((a, ch) => a + (ch === ' ' || ch === ' ' ? .26 : /[0-9]/.test(ch) ? .58 : /[%]/.test(ch) ? .8 : /[×+−\-–]/.test(ch) ? .56 : /[,.]/.test(ch) ? .26 : /[A-ZА-ЯЁ]/.test(ch) ? .7 : .55), 0);
function xFigSize(v) {
  if (v.kind === 'beforeafter') return xEm(v.big) + .36 * xEm(v.from || '') + .8;
  return xEm(v.big) + (v.dir === 'up' || v.dir === 'down' ? .45 : 0);
}
const XAR = {
  up:'<svg class="xt-ar" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 30V3M3 12l9-9 9 9" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down:'<svg class="xt-ar" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 2v27M3 20l9 9 9-9" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right:'<svg class="xt-arr" viewBox="0 0 40 20" aria-hidden="true"><path d="M1 10h37M30 3l8 7-8 7" fill="none" stroke="currentColor" stroke-width="1.4" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>'};

/* ---------- избранное: S.fav, localStorage marshrut.fav ---------- */
S.fav = (() => { try { const v = JSON.parse(localStorage.getItem('marshrut.fav') || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch (e) { return []; } })();
function favHas(id) { return S.fav.indexOf(id) >= 0; }
function favCount() { return S.fav.length; }
function favToggle(id) {
  if (!id) return false; const i = S.fav.indexOf(id); if (i >= 0) S.fav.splice(i, 1); else S.fav.push(id);
  try { localStorage.setItem('marshrut.fav', JSON.stringify(S.fav)); } catch (e) {}
  xFavSync(id); return favHas(id);
}
const XHEART = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20s-7.2-4.4-9.1-9C1.6 7.7 3.7 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.3 0 5.4 3.2 4.1 6.5C19.2 15.6 12 20 12 20z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const XARR = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3.5 10h12.5M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const XBACK = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M16.5 10H4M9 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const XOUT = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M3 9l6-6M4 3h5v5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const XLENS = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const XDOWN = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function xSay(t) { let r = document.getElementById('xlive'); if (!r) { r = document.createElement('div'); r.id = 'xlive'; r.className = 'sr'; r.setAttribute('aria-live', 'polite'); document.body.appendChild(r); } r.textContent = ''; setTimeout(() => { r.textContent = t; }, 30); }
function xFavSync(id) {
  const on = favHas(id), x = xById(id), nm = x ? x.brand : '';
  document.querySelectorAll(`[data-a="xfav"][data-id="${CSS.escape(id)}"]`).forEach(b => {
    b.setAttribute('aria-pressed', on); const big = b.classList.contains('xc-save');
    if (big) b.querySelector('span').textContent = on ? 'Сохранено' : 'В избранное';
    else b.setAttribute('aria-label', (on ? 'Убрать из избранного: ' : 'В избранное: ') + nm);
    const t = b.closest('.xt'); if (t) t.classList.toggle('faved', on); });
  renderNav(); xSay(on ? 'Добавлено в избранное' : 'Убрано из избранного');
  if (S.view === 'cases') { const r = document.getElementById('xcase'); if (r && !r.hidden) XC.dirty = true; else if (S.xfav) render(); else { const t = document.querySelector('.xf-tab[data-a="xfavT"] em'); if (t) t.textContent = favCount() ? ' · ' + favCount() : ''; } }
}
A.xfav = d => favToggle(d.id);

/* ---------- плашка-обложка ---------- */
const XLC = ['16% 12%', '86% 10%', '14% 88%', '88% 90%'];
function xFig(x, v) {
  if (v.kind === 'none' || !v.big) return `<span class="xt-fig none"><span class="xt-hl">${esc(x.headline)}</span></span>`;
  const soft = v.soft ? '<em class="xt-soft">оценка компании</em>' : '';
  const cap = v.cap ? `<span class="xt-cap">${esc(v.cap)}${soft}</span>` : (soft ? `<span class="xt-cap">${soft}</span>` : '');
  const em = xFigSize(v);
  if (v.kind === 'beforeafter') return `<span class="xt-fig ba" style="--em:${em.toFixed(2)}"><span class="xt-row"><span class="xt-from">${esc(v.from)}</span>${xVs(v) ? '<span class="xt-vs">против</span>' : XAR.right}<span class="xt-num">${esc(v.big)}</span></span>${cap}</span>`;
  return `<span class="xt-fig" style="--em:${em.toFixed(2)}"><span class="xt-row"><span class="xt-num">${esc(v.big)}</span>${XAR[v.dir] || ''}</span>${cap}</span>`;
}
/* имя компании как знак: одна или две строки, кегль от самой длинной строки (ширина в долях кегля) */
function xNameLines(t) {
  const w = String(t).split(/\s+/).filter(Boolean), one = xEm(t) * 1.04;
  if (w.length < 2 || one < 6.2) return [[t], one];
  let best = null;
  for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(xEm(a), xEm(b)) * 1.04; if (!best || m < best[1]) best = [[a, b], m]; }
  return best[1] < one ? best : [[t], one];
}
const XLBL_S = {agro:'Сельское хозяйство', tourism:'Гостиницы и рестораны', trade:'Торговля', industry:'Производство', medicine:'Медицина', construction:'Строительство', logistics:'Перевозки и склад', it:'ИТ и услуги'};
const xPlace = x => x.kind === 'demo' ? 'Демонстрационный проект' : [x.place ? x.place.split(', ')[0].replace(/\s*\(.*$/, '') : '', x.year].filter(Boolean).join(', ');
function xCover(x, o) {
  const ph = xPhoto(x), v = xViz(x);
  const top = `<span class="xt-top">${o.nosec ? '' : `<span class="xt-sec">${esc(XLBL_S[x.sector] || xLbl(x.sector))}</span>`}${x.kub ? '<span class="xt-kub">Кубань</span>' : ''}${o.freq ? `<span class="xt-freq" data-tip="${XFREQ_TIP}">Частая задача</span>` : ''}</span>`;
  const bg = ph ? `<span class="xt-bg ph" style="background-image:url('${ph}')"></span>` : `<span class="xt-bg">${sceneSvg(x)}</span>`;
  if (o.big) {
    const brand = `<span class="xt-brand"><i>${esc(xIni(x.brand))}</i><span>${esc(x.brand)}</span></span>`;
    return `${bg}<span class="xt-dim"></span><span class="xt-in">${top}<span class="xt-main">${xFig(x, v)}</span><span class="xt-foot">${brand}<span class="xt-src">${esc(xSrc(x))}</span></span></span>`;
  }
  const [ln, em] = xNameLines(x.brand);
  const fig = v.big ? `<span class="xt-rf">${v.from ? `<span class="xt-rfrom">${esc(v.from)}${xVs(v) ? ' против' : ' и стало'}</span>` : ''}<span class="xt-rn">${esc(v.big)}</span>${v.cap ? `<span class="xt-rc">${esc(v.cap)}${v.soft ? ', оценка компании' : ''}</span>` : ''}</span>`
    : `<span class="xt-rf"><span class="xt-rh">${esc(x.headline)}</span></span>`;
  const rv = `<span class="xt-rv"><span class="xt-rvi">${fig}<span class="xt-rw">${esc(x.hover)}</span><span class="xt-go">Открыть кейс${XARR}</span></span></span>`;
  const mob = `<span class="xt-mob"><span class="xt-ms">${esc(x.short || x.hover)}</span>${v.big ? `<span class="xt-mn">${esc(v.big)}</span>` : ''}</span>`;
  return `${bg}<span class="xt-dim"></span><span class="xt-in">${top}<span class="xt-low">${rv}<span class="xt-name" style="--nem:${em.toFixed(2)}">${ln.map(l => `<span>${esc(l)}</span>`).join('')}</span><span class="xt-pl">${esc(xPlace(x))}</span>${mob}</span></span>`;
}
function xAria(x, o) { const v = xViz(x); return `${x.company}${x.place ? ', ' + x.place : ''}. ${v.big ? (v.from ? v.from + (xVs(v) ? ' против ' : ' и стало ') : '') + v.big + ' ' + (v.cap || '') : x.headline}.${v.soft ? ' Оценка компании.' : ''}${o.freq ? ' Частая задача.' : ''} ${xSrc(x)}. Открыть кейс`; }
function xTile(x, o) {
  const on = favHas(x.id), tone = xPhoto(x) ? 'dark photo' : 'dark';
  return `<article class="xt s-${x.sector} ${tone} lay-${o.lay}${o.capr ? ' xt-capr' : ''}${on ? ' faved' : ''}" style="--r:${o.r};--lc:${XLC[xHash(x.id) % 4]}" data-id="${esc(x.id)}">
    <button class="xt-open" type="button" data-a="xopen" data-id="${esc(x.id)}" aria-label="${esc(xAria(x, o))}">${xCover(x, o)}</button>
    <button class="xt-fav" type="button" data-a="xfav" data-id="${esc(x.id)}" aria-pressed="${on}" aria-label="${on ? 'Убрать из избранного' : 'В избранное'}: ${esc(x.brand)}">${XHEART}</button>
  </article>`;
}
const XR = [1.06, 1.3, .9, 1.18, .96, 1.36, 1.02];
/* перемешать по отраслям: соседние кейсы из разных отраслей */
function xMix(list) {
  const q = {}; list.forEach(x => (q[x.sector] = q[x.sector] || []).push(x)); const keys = SECTORS.map(s => s.id).filter(k => q[k]), out = []; let left = true;
  while (left) { left = false; keys.forEach(k => { const x = q[k].shift(); if (x) { out.push(x); left = true; } }); }
  return out;
}
/* стена компьютера: шесть колонок, две средние под окном; кубанские кейсы в местах, которые видны первыми */
function xWallDesk() {
  const all = xAll(), kub = all.filter(x => x.kub), rest = xMix(all.filter(x => !x.kub)), n = all.length;
  const lens = [0, 0, 0, 0, 0, 0], order = [1, 4, 2, 3, 0, 5]; for (let i = 0; i < n; i++) lens[order[i % 6]]++;
  const grid = lens.map(l => new Array(l).fill(null)), prime = [[1, 0], [4, 0], [1, 1], [4, 1], [2, 2], [3, 2], [1, 2], [4, 2], [2, 3], [3, 3]];
  prime.forEach(([c, r]) => { if (kub.length && r < lens[c]) grid[c][r] = kub.shift(); });
  rest.unshift(...kub);
  const rows = Math.max(...lens);
  for (let r = 0; r < rows; r++) for (let c = 0; c < 6; c++) { if (r >= lens[c] || grid[c][r]) continue;
    const up = r ? grid[c][r - 1] : null, lf = c ? grid[c - 1][r] : null; let i = rest.findIndex(x => (!up || x.sector !== up.sector) && (!lf || x.sector !== lf.sector)); if (i < 0) i = 0;
    grid[c][r] = rest.splice(i, 1)[0]; }
  XLIST = []; grid.forEach(col => col.forEach(x => x && XLIST.push(x.id)));
  return grid.map((col, c) => `<div class="xh-col">${col.filter(Boolean).map((x, r) => xTile(x, {lay:r && (c + r) % 2 ? 'b' : 'a', tone:(c * 2 + r) % 3 === 0 ? 'light' : 'dark', r:XR[(r * 3 + c * 2) % 7], capr:c === 4})).join('')}</div>`).join('');
}
/* раскладка в n колонок: плашка уходит в самую короткую */
function xMasonry(list, n, o) {
  o = o || {}; const out = Array.from({length:n}, () => []), hs = new Array(n).fill(0).map((_, i) => (o.stagger && n > 1 && i % 2 ? .18 : 0));
  list.forEach((x, i) => { const r0 = XR[(i * 5 + 2) % 7], r = n === 2 && window.innerWidth <= 760 ? Math.max(r0, 1.18) : r0, k = hs.indexOf(Math.min(...hs)); out[k].push(xTile(x, {lay:i % 2 ? 'b' : 'a', tone:i % 3 === 1 ? 'light' : 'dark', r, freq:o.freq && XFREQ.has(x.solution), nosec:o.nosec})); hs[k] += r + .04; });
  return out.map(c => `<div class="xm-col">${c.join('')}</div>`).join('');
}
let XLIST = [];
const xMobile = () => window.innerWidth <= 760;
const xFeedCols = () => { const w = window.innerWidth; return w >= 1280 ? 4 : w >= 900 ? 3 : w >= 360 ? 2 : 1; };

/* ---------- главная: окно ---------- */
S.xq = ''; S.xq2 = '';
const XH1 = 'Узнайте, где ИИ сэкономит деньги вашему бизнесу';
const XEX = ['гостиница в Анапе', 'зерновое хозяйство', 'оптовый склад стройматериалов'];
const xLetters = t => t.split(' ').map(w => `<span class="xw">${[...w].map(ch => `<span class="xl">${esc(ch)}</span>`).join('')}</span>`).join(' ');
const XBG = '<i class="b1"></i><i class="b2"></i><i class="b3"></i><i class="b4"></i><span class="xh-shade"></span><i class="b6"></i><span class="xh-grain"></span>';
function xSaved() { let r = null; try { r = typeof savedRequest === 'function' ? savedRequest() : null; } catch (e) {} if (!r && S.request) r = {title:(sols[S.request.task] || {}).title || 'бриф отправлен'}; return r; }
/* строка поиска: одна разметка для окна и для финала главной */
function xField(k, o) {
  const id = k === 2 ? 'xfind2' : 'xfind', list = k === 2 ? 'xlist2' : 'xlist', val = k === 2 ? S.xq2 : S.xq;
  return `<form class="xq${o.cls ? ' ' + o.cls : ''}" id="${k === 2 ? 'xform2' : 'xform'}" role="search" autocomplete="off" data-xq="${k}">
    <label class="sr" for="${id}">Чем занимается ваша компания</label>
    <span class="xq-lens">${XLENS}</span>
    <input id="${id}" type="text" value="${esc(val)}" placeholder="${esc(o.ph)}" role="combobox" aria-expanded="true" aria-controls="${list}" aria-autocomplete="list" spellcheck="false" data-xq="${k}">
    ${o.btn ? `<button type="submit" class="xq-btn">${esc(o.btn)}${XARR}</button>` : `<button type="submit" class="xq-go" aria-label="Показать внедрения">${XARR}</button>`}
  </form>`;
}
const xHints = k => `<div class="xq-hints" id="${k === 2 ? 'xlist2' : 'xlist'}" role="listbox" aria-label="Подсказки">${xHintRows(k)}</div>`;
V.home = () => {
  const mob = xMobile(), all = xAll(), n = all.length, sv = xSaved();
  let wall;
  if (mob) { const kub = all.filter(x => x.kub), rest = xMix(all.filter(x => !x.kub)), list = []; while (kub.length || rest.length) { if (kub.length) list.push(kub.shift()); if (rest.length) list.push(rest.shift()); if (rest.length) list.push(rest.shift()); }
    XLIST = list.map(x => x.id); wall = `<div class="xm-cols c${xFeedCols()}">${xMasonry(list, xFeedCols(), {stagger:true})}</div>`; }
  else wall = `<div class="xh-cols">${xWallDesk()}</div>`;
  /* под окном ничего нет, пока человек ничего не прошёл; после сборки запроса появляется тонкая полоса с продолжением */
  const under = sv ? `<div class="xh-under"><div class="xh-saved"><button type="button" class="xh-sv-a" data-a="myRequest">Вернуться к исполнителям ${XARR}</button>${typeof A.resetRequest === 'function' ? '<button type="button" class="xh-sv-q" data-a="resetRequest">Начать заново</button>' : ''}</div></div>` : '';
  return `<section class="xh${S.xtopScrolled ? ' is-s' : ''}" id="xh" aria-label="Подбор решения и открытые кейсы рынка">
    <div class="xh-fog" id="xfog" aria-hidden="true"></div>
    <div class="xh-rail" id="xrail"><div class="xh-win" id="xwin">
      <svg class="xh-shd" aria-hidden="true"><path id="xshd"/></svg><svg class="xh-rim" aria-hidden="true"><path id="xrim"/><path id="xrimj"/></svg><div class="xh-shape" aria-hidden="true"><div class="xh-bg" id="xbg">${XBG}<span class="xh-glare"></span></div></div>
      <div class="xh-top"><div class="xh-clip"><div class="xh-topin">
        <h1 class="xh-h"><span class="sr">${XH1}</span><span class="xh-ht" aria-hidden="true">${xLetters(XH1)}</span></h1>
        <p class="xh-sub">Назовите отрасль: покажем, что уже работает. Опишите задачу: подберём проверенную команду и посчитаем окупаемость.</p>
      </div></div></div>
      <div class="xh-bar">
        <span class="xh-short" aria-hidden="true">Внедрения в вашей отрасли</span>
        ${xField(1, {ph:'Чем занимается ваша компания'})}
        <button class="xh-cknow" type="button" data-a="xknow" tabindex="-1">Описать задачу</button>
      </div>
      <div class="xh-foot"><div class="xh-clip"><div class="xh-footin">${xHints(1)}</div></div></div>
      <button class="xh-pill" type="button" data-a="xknow" id="xpill"><b>Описать задачу ${XARR}</b><span>Бриф, цена и команды за 5 минут</span></button>
      ${under}
    </div></div>
    <div class="xh-wall" id="xwall">${wall}</div>
    <div class="xh-more"><button class="xbtn dark" type="button" data-a="casesFor">Листать дальше ${XARR}<span class="sr">: все открытые кейсы с фильтром по отраслям</span></button></div>
    <button class="xh-mini" type="button" data-a="xtop" tabindex="-1" aria-hidden="true"><span>Внедрения в вашей отрасли</span>${XLENS}</button>
  </section>${xBelow()}`;
};

/* ---------- подсказки под полем: пустое поле, совпадения, своя отрасль ---------- */
const XTOK = Object.fromEntries(SECTORS.map(s => [s.id, [...new Set((xn(xLbl(s.id)) + ' ' + (XFIND[s.id] || '')).split(/[^a-zа-я0-9-]+/).filter(w => w.length > 1 && w !== 'для'))]]));
const xStem = w => w.length > 6 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w;
function xMatch(q) {
  const words = xn(q).split(/[^a-zа-я0-9-]+/).filter(Boolean), many = words.length > 1, use = words.filter(w => !many || w.length > 2);
  if (!use.length) return [];
  return SECTORS.map(s => { let sc = 0; use.forEach(w => { const st = xStem(w);
      XTOK[s.id].forEach(t => { if (t === w) sc += 3; else if (t.startsWith(w) && w.length >= 2) sc += 2; else if (st.length >= 3 && t.startsWith(st)) sc += 2; else if (t.length >= 4 && w.startsWith(xStem(t))) sc += 1; }); });
    return [s.id, sc]; }).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]).map(a => a[0]);
}
const xWords = t => t.split(/\s+/).filter(w => w.length > 2).length;
function xTaskLike(t) { if (xWords(t) >= 4) return true; try { const r = xSec(t); return xWords(t) < 3 && !r.none && !r.list.length && !r.near && typeof textHits === 'function' && textHits(t).length > 0; } catch (e) { return false; } }
/* единый разбор отрасли: словарь пути (fxGuessSector, FX_SEC_NONE) сильнее совпадения по буквам.
   none: такой отрасли честно нет; near: ближайшая отрасль по словарю; list: отрасли, которые подходят напрямую */
function xSec(t) {
  if (typeof FX_SEC_NONE !== 'undefined' && FX_SEC_NONE.test(t)) return {none:true, list:[], near:null};
  const g = typeof fxGuessSector === 'function' ? fxGuessSector(t) : null, m = xMatch(t);
  if (g) return m.includes(g) ? {list:[g, ...m.filter(x => x !== g)], near:null} : {list:[], near:g};
  return {list:m, near:null};
}
function xOpts(k) {
  const t = (k === 2 ? S.xq2 : S.xq).trim();
  if (t.length < 2) return XEX.map(e => ({k:'ex', text:e}));
  const r = xSec(t), m = r.list.slice(0, 3).map(id => ({k:'sec', id, typed:t}));
  if (xTaskLike(t)) return [{k:'task', text:t}, ...m].slice(0, 3);
  return m.length ? m : [{k:'other', text:t, near:r.near}];
}
const XQ = {1:{i:-1, opts:[]}, 2:{i:-1, opts:[]}};
function xHintRows(k) {
  const st = XQ[k]; st.opts = xOpts(k); if (st.i >= st.opts.length) st.i = -1; const empty = (k === 2 ? S.xq2 : S.xq).trim().length < 2;
  return (empty ? '<p class="xq-k" aria-hidden="true">например</p>' : '') + st.opts.map((o, i) => {
    const a = `role="option" id="xo${k}-${i}" data-xo="${k}:${i}" aria-selected="${i === st.i}" class="xq-o${i === st.i ? ' on' : ''}"`;
    if (o.k === 'ex') return `<div ${a}>${esc(o.text)}</div>`;
    if (o.k === 'sec') return `<div ${a}>${esc(xLbl(o.id))}</div>`;
    if (o.k === 'task') return `<div ${a}>Описать задачу: ${esc(o.text.length > 48 ? o.text.slice(0, 46) + '...' : o.text)}</div>`;
    if (o.near) return `<div ${a}>Ближе всего: ${esc(xLbl(o.near))}</div>`;
    return `<div ${a}>Кейсов по этой отрасли пока нет. Продолжить</div>`;
  }).join('');
}
function xHintDraw(k) {
  const el = document.getElementById(k === 2 ? 'xlist2' : 'xlist'), inp = document.getElementById(k === 2 ? 'xfind2' : 'xfind'); if (!el || !inp) return;
  el.innerHTML = xHintRows(k); const st = XQ[k];
  if (st.i >= 0) inp.setAttribute('aria-activedescendant', `xo${k}-${st.i}`); else inp.removeAttribute('aria-activedescendant');
}
/* куда ведёт строка */
function xGoSector(id, name, typed) {
  if (typeof startFromSector === 'function') return startFromSector({id:id || null, name, typed:typed || ''});
  A.casesFor({id:id || ''}); /* запасной путь, пока нет экрана владельца пути */
}
function xGoTask(text) {
  if (typeof startKnow === 'function') return startKnow(text || '');
  resetPath(); S.via = 'A'; S.form.words = text || ''; S.brief.comment = text || ''; go('describe', 'customer');
}
function xResolve(t) {
  t = String(t || '').trim(); if (!t) return null;
  const exact = SECTORS.find(s => xn(xLbl(s.id)) === xn(t)); if (exact) return {k:'sec', id:exact.id};
  if (xWords(t) >= 4) return {k:'task', text:t};
  const r = xSec(t); if (r.list.length) return {k:'sec', id:r.list[0], typed:t};
  if (xTaskLike(t)) return {k:'task', text:t};
  return {k:'other', text:t, near:r.near};
}
function xPick(o) {
  if (!o) return;
  if (o.k === 'ex') return xPick(xResolve(o.text));
  if (o.k === 'sec') { /* слово человека не теряем: если оно не из названия отрасли, путь покажет строку Ближе всего */
    const lbl = xLbl(o.id), ty = String(o.typed || '').trim(), n = xn(ty), st = n.slice(0, Math.min(6, Math.max(3, n.length - 1)));
    const direct = !ty || xn(lbl) === n || (st.length >= 3 && xn(lbl).includes(st));
    S.xq = lbl; return xGoSector(o.id, lbl, direct ? '' : ty); }
  if (o.k === 'other') return xGoSector(null, o.text);
  return xGoTask(o.text);
}
function xSubmit(k) {
  const inp = document.getElementById(k === 2 ? 'xfind2' : 'xfind'); if (!inp) return; const t = inp.value.trim(), st = XQ[k];
  if (st.i >= 0 && st.opts[st.i]) return xPick(st.opts[st.i]);
  if (t.length < 2) { inp.focus(); st.i = 0; xHintDraw(k); return; }
  xPick(xResolve(t));
}
A.xknow = () => xGoTask('');
/* ссылка из блока отбора ведёт к разделу отбора на странице исполнителям, а не просто на её верх */
A.xToSel = () => { if (typeof setRole === 'function') setRole('performer'); setTimeout(() => { if (typeof A.pfToSel === 'function') A.pfToSel(); }, 120); };
A.xtop = () => { const go2 = () => { window.scrollTo({top:0, behavior:calm ? 'auto' : 'smooth'}); setTimeout(() => { const i = document.getElementById('xfind'); if (i) i.focus({preventScroll:true}); }, calm ? 0 : 420); };
  if (S.view !== 'home') { go('home', 'customer'); setTimeout(go2, 0); } else go2(); };
A.xeng = () => { if (typeof A.n3eng === 'function') return A.n3eng(); if (V.engineer) return go('engineer', 'customer'); if (typeof A.dontknow === 'function') A.dontknow(); };
A.xbriefEx = () => { const goTo = () => { const el = document.getElementById('xbrief'); if (el) el.scrollIntoView({behavior:calm ? 'auto' : 'smooth', block:'start'}); };
  if (S.view !== 'home' || S.role !== 'customer') { if (S.role !== 'customer' && typeof setRole === 'function') setRole('customer'); if (S.view !== 'home') go('home', 'customer'); setTimeout(goTo, 60); } else goTo(); };
document.addEventListener('submit', e => { const k = e.target.dataset && e.target.dataset.xq; if (k) { e.preventDefault(); xSubmit(+k); } });
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.xq; if (!k || e.target.tagName !== 'INPUT') return; if (k === '2') S.xq2 = e.target.value; else S.xq = e.target.value; XQ[k].i = -1; xHintDraw(+k); });
document.addEventListener('focusin', e => { if (e.target.id === 'xfind') { const w = document.getElementById('xwin'); if (w) w.classList.add('is-q'); } });
document.addEventListener('focusout', e => { if (e.target.id === 'xfind') setTimeout(() => { const w = document.getElementById('xwin'); if (w && document.activeElement && document.activeElement.id !== 'xfind') w.classList.remove('is-q'); }, 120); });
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.xq-o')) e.preventDefault(); });
document.addEventListener('click', e => { const o = e.target.closest && e.target.closest('.xq-o'); if (!o) return; const [k, i] = o.dataset.xo.split(':').map(Number); const st = XQ[k]; if (st && st.opts[i]) xPick(st.opts[i]); });
document.addEventListener('keydown', e => {
  const k = e.target.dataset && e.target.tagName === 'INPUT' && e.target.dataset.xq; if (!k) return; const st = XQ[k], n = st.opts.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!n) return; st.i = e.key === 'ArrowDown' ? (st.i + 1) % n : (st.i <= 0 ? n - 1 : st.i - 1); xHintDraw(+k); }
  else if (e.key === 'Escape') { if (st.i >= 0) { e.preventDefault(); st.i = -1; xHintDraw(+k); } else if (e.target.value) { e.preventDefault(); e.target.value = ''; if (k === '2') S.xq2 = ''; else S.xq = ''; xHintDraw(+k); } }
});

/* ---------- форма окна: вырез под пилюлю ---------- */
const XCUT = {t:1, raf:0, ro:null, ok:(() => { try { return CSS.supports('clip-path', 'path("M0 0H1V1Z")'); } catch (e) { return false; } })()};
function xShapePath(W, H, pw, ph, t, R) {
  const f = n => Math.round(n * 10) / 10;
  const rect = `M${R} 0H${f(W - R)}A${R} ${R} 0 0 1 ${W} ${R}V${f(H - R)}A${R} ${R} 0 0 1 ${f(W - R)} ${H}H${R}A${R} ${R} 0 0 1 0 ${f(H - R)}V${R}A${R} ${R} 0 0 1 ${R} 0Z`;
  if (t < .03 || !pw || !ph) return rect;
  const g = 11 * t, P = pw * t, Q = ph * t, nx = W - P - g, ny = H - Q - g, rc = Q / 2 + g, rf = Math.min(18, (Q + g - rc) * .95) * Math.max(t, .3);
  if (ny < R + 8 || nx < R + 8 || rf < 1) return rect;
  const body = `M${R} 0H${f(W - R)}A${R} ${R} 0 0 1 ${W} ${R}V${f(ny - rf)}A${f(rf)} ${f(rf)} 0 0 1 ${f(W - rf)} ${f(ny)}H${f(nx + rc)}A${f(rc)} ${f(rc)} 0 0 0 ${f(nx)} ${f(ny + rc)}V${f(H - rf)}A${f(rf)} ${f(rf)} 0 0 1 ${f(nx - rf)} ${H}H${R}A${R} ${R} 0 0 1 0 ${f(H - R)}V${R}A${R} ${R} 0 0 1 ${R} 0Z`;
  const r = Q / 2, x0 = W - P, y0 = H - Q;
  const pill = `M${f(x0 + r)} ${f(y0)}H${f(W - r)}A${f(r)} ${f(r)} 0 0 1 ${f(W - r)} ${H}H${f(x0 + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x0 + r)} ${f(y0)}Z`;
  return body + pill;
}
function xShape() {
  const w = document.getElementById('xwin'), sh = w && w.querySelector('.xh-shape'), p = document.getElementById('xpill'); if (!w || !sh) return;
  if (!XCUT.ok) { w.classList.add('no-cut'); return; }
  const W = w.offsetWidth, H = w.offsetHeight, R = xMobile() ? 22 : 26;
  const d = xShapePath(W, H, p ? p.offsetWidth : 0, p ? p.offsetHeight : 0, XCUT.t, R), sd = document.getElementById('xshd');
  sh.style.clipPath = `path("${d}")`; if (sd) sd.setAttribute('d', d);
  /* белое поле вокруг окна: одна сплошная фигура по габариту окна вместе с кнопкой, без выемок между ними */
  const rm = document.getElementById('xrim'), rj = document.getElementById('xrimj'), ph = p ? p.offsetHeight : 0;
  if (rm) rm.setAttribute('d', xRimPath(W, H, ph, XCUT.t, R));
  /* полоска возврата под окном: её поле сливается с полем окна, угол между ними скруглён */
  if (rj) { const sv = w.querySelector('.xh-saved'); rj.setAttribute('d', sv && !xMobile() ? xRimStrip(H, sv.offsetWidth, sv.offsetHeight, R) : ''); }
}
function xRimPath(W, H, ph, t, R) {
  const g = 12, f = n => Math.round(n * 10) / 10, a = R + g, b = (t > .03 && ph ? R + (ph / 2 - R) * t : R) + g;
  return `M${f(a - g)} ${-g}H${f(W + g - a)}A${a} ${a} 0 0 1 ${W + g} ${f(a - g)}V${f(H + g - b)}A${f(b)} ${f(b)} 0 0 1 ${f(W + g - b)} ${H + g}H${f(a - g)}A${a} ${a} 0 0 1 ${-g} ${f(H + g - a)}V${f(a - g)}A${a} ${a} 0 0 1 ${f(a - g)} ${-g}Z`;
}
function xRimStrip(H, sw, sh, R) {
  const g = 12, c = 28, j = 14, y1 = H + g - (R + g), yb = H + g + sh + g, xr = sw + g;
  return `M${-g} ${y1}V${yb - c}A${c} ${c} 0 0 0 ${c - g} ${yb}H${xr - c}A${c} ${c} 0 0 0 ${xr} ${yb - c}V${H + g + j}Q${xr} ${H + g} ${xr + j} ${H + g}V${y1}Z`;
}
function xCutTo(target) {
  if (XCUT.raf) cancelAnimationFrame(XCUT.raf);
  if (calm) { XCUT.t = target; return xShape(); }
  const from = XCUT.t, t0 = performance.now(), dur = 240;
  const step = now => { const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; XCUT.t = from + (target - from) * e; xShape(); XCUT.raf = k < 1 ? requestAnimationFrame(step) : 0; };
  XCUT.raf = requestAnimationFrame(step);
}
function xShapeWatch() {
  const w = document.getElementById('xwin'); if (!w) return; xShape();
  if (window.ResizeObserver) { if (XCUT.ro) XCUT.ro.disconnect(); XCUT.ro = new ResizeObserver(() => xShape()); XCUT.ro.observe(w); const p = document.getElementById('xpill'); if (p) XCUT.ro.observe(p); }
}

/* ---------- растворение стены вокруг окна: белый слой с маской из canvas ---------- */
function xFog() {
  const h = document.getElementById('xh'), w = document.getElementById('xwin'), f = document.getElementById('xfog'); if (!h || !w || !f) return;
  if (!xMobile() && (w.classList.contains('is-c') || window.scrollY > 2)) { XFOG.dirty = true; return; }
  const hb = h.getBoundingClientRect(), wb = w.getBoundingClientRect(), u = w.querySelector('.xh-under');
  let bottom = wb.bottom; if (u && u.offsetHeight) bottom = Math.max(bottom, u.getBoundingClientRect().bottom);
  if (!xMobile()) { f.style.display = 'none'; f.style.webkitMaskImage = 'none'; f.style.maskImage = 'none'; XFOG.box = {l:wb.left - hb.left, t:wb.top - hb.top, r:wb.right - hb.left, b:bottom - hb.top}; XFOG.pad = 16; XFOG.rr = 26; XFOG.dirty = false; xFogTiles(); return; }
  f.style.display = '';
  const vw = window.innerWidth, side = (vw - wb.width) / 2, clear = xMobile() ? 22 : 16, ramp = xMobile() ? 40 : 30;
  const s = .25, Hc = Math.min(h.offsetHeight, bottom - hb.top + clear + ramp + 30), W = Math.ceil(hb.width * s), Hh = Math.ceil(Hc * s);
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'); if (!x) return;
  /* непрозрачность по расстоянию до скруглённого контура окна: полностью белое поле на clear px, дальше плавный спад шириной ramp */
  const cx = (wb.left + wb.right) / 2 - hb.left, cy = (wb.top + bottom) / 2 - hb.top, hx = wb.width / 2, hy = (bottom - wb.top) / 2, rr = 26, img = x.createImageData(W, Hh), d8 = img.data;
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const qx = Math.abs((i + .5) / s - cx) - (hx - rr), qy = Math.abs((j + .5) / s - cy) - (hy - rr);
    const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
    let a = d <= clear ? 1 : d >= clear + ramp ? 0 : 1 - (d - clear) / ramp; a = a * a * (3 - 2 * a);
    d8[(j * W + i) * 4 + 3] = Math.round(a * 255); }
  x.putImageData(img, 0, 0);
  const url = `url(${c.toDataURL('image/png')})`;
  f.style.height = Hc + 'px'; f.style.webkitMaskImage = url; f.style.maskImage = url;
  XFOG.box = {l:wb.left - hb.left, t:wb.top - hb.top, r:wb.right - hb.left, b:bottom - hb.top}; XFOG.pad = clear + ramp * .6; XFOG.rr = rr; XFOG.dirty = false; xFogTiles();
}
const XFOG = {box:null, dirty:true, on:true};
/* плашки в белом поле не нажимаются и не получают фокус, пока поле видно */
function xFogTiles() {
  const h = document.getElementById('xh'); if (!h || !XFOG.box) return; const hb = h.getBoundingClientRect(), b = XFOG.box, m = 0, on = XFOG.on;
  h.querySelectorAll('#xwall .xt').forEach(t => { const a = t.getBoundingClientRect(), cx = (a.left + a.right) / 2 - hb.left, cy = (a.top + a.bottom) / 2 - hb.top;
    const hid = on && cx > b.l - m && cx < b.r + m && cy > b.t - m && cy < b.b + m; t.classList.toggle('x-fogged', hid); if (hid) t.setAttribute('inert', ''); else if (!t.dataset.deep) t.removeAttribute('inert');
    /* подпись, задетая растворением, прячется целиком: без обрубков слов у края белого поля */
    const hit = sel => { let f = false; if (on) t.querySelectorAll(sel).forEach(e => { const q = e.getBoundingClientRect(); if (!q.width || !q.height) return; const qx = Math.max(b.l - (q.right - hb.left), (q.left - hb.left) - b.r, 0), qy = Math.max(b.t - (q.bottom - hb.top), (q.top - hb.top) - b.b, 0);
      if (Math.hypot(qx, qy) < (XFOG.pad || 240)) f = true; }); return f; };
    t.classList.toggle('x-topoff', hit('.xt-top > *')); t.classList.toggle('x-capoff', hit('.xt-name > span,.xt-pl,.xt-ms,.xt-mn')); });
}

/* ---------- окно: буквы под курсором, блик, сжатие при прокрутке ---------- */
const XLZ = {x:0, y:0, on:false, raf:0, el:null, pos:null, cur:null};
const xLensOk = () => !calm && !xMobile() && window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
function xLensCache() {
  const ht = document.querySelector('.xh-ht'); if (!ht) return false; XLZ.el = [...ht.querySelectorAll('.xl')];
  XLZ.pos = XLZ.el.map(l => [l.offsetLeft + l.offsetWidth / 2, l.offsetTop + l.offsetHeight / 2]); XLZ.cur = XLZ.el.map(() => 1);
  XLZ.fs = parseFloat(getComputedStyle(ht).fontSize) || 48; XLZ.ht = ht; return true;
}
/* линза: буква под курсором до 1,4, к соседним плавный спад; соседи чуть расходятся, чтобы не налезать */
function xLensTick() {
  XLZ.raf = 0; const w = document.getElementById('xwin'); if (!w || !XLZ.el || !XLZ.ht.isConnected) return;
  const b = XLZ.ht.getBoundingClientRect(), live = XLZ.on && !w.classList.contains('is-c'), R = XLZ.fs * 1.55; let moving = false;
  XLZ.el.forEach((l, i) => { const dx = XLZ.pos[i][0] - (XLZ.x - b.left), dy = (XLZ.pos[i][1] - (XLZ.y - b.top)) * 1.25, d = Math.hypot(dx, dy);
    let t = live ? Math.max(0, 1 - d / R) : 0; t = t * t * (3 - 2 * t); const target = 1 + .4 * t, c = XLZ.cur[i] + (target - XLZ.cur[i]) * .18; XLZ.cur[i] = c;
    if (Math.abs(target - c) > .0008) moving = true; const p = c - 1;
    l.style.transform = p < .0005 ? '' : `translate(${(Math.sign(dx) * Math.min(1, Math.abs(dx) / (XLZ.fs * .5)) * p * XLZ.fs * .42).toFixed(2)}px,${(-p * XLZ.fs * .1).toFixed(2)}px) scale(${c.toFixed(4)})`; });
  if (moving || live) XLZ.raf = requestAnimationFrame(xLensTick);
}
document.addEventListener('pointermove', e => {
  const w = e.target.closest ? e.target.closest('#xwin') : null;
  if (w) { const r = w.getBoundingClientRect(); w.style.setProperty('--gx', (e.clientX - r.left).toFixed(0) + 'px'); w.style.setProperty('--gy', (e.clientY - r.top).toFixed(0) + 'px'); w.classList.add('is-hov');
    if (xLensOk()) { if (!XLZ.el || !XLZ.el[0] || !XLZ.el[0].isConnected) xLensCache(); XLZ.x = e.clientX; XLZ.y = e.clientY; XLZ.on = true; if (!XLZ.raf) XLZ.raf = requestAnimationFrame(xLensTick); } }
  else { const w0 = document.getElementById('xwin'); if (w0) w0.classList.remove('is-hov'); if (XLZ.on) { XLZ.on = false; if (!XLZ.raf) XLZ.raf = requestAnimationFrame(xLensTick); } }
  const f = e.target.closest ? e.target.closest('.xs-fin') : null;
  if (f) { const r = f.getBoundingClientRect(); f.style.setProperty('--gx', (e.clientX - r.left).toFixed(0) + 'px'); f.style.setProperty('--gy', (e.clientY - r.top).toFixed(0) + 'px'); }
  const t = e.target.closest ? e.target.closest('.xt') : null;
  if (t && e.pointerType === 'mouse') { const r = t.getBoundingClientRect(); t.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); t.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); }
}, {passive:true});
document.addEventListener('pointerleave', () => { XLZ.on = false; const w = document.getElementById('xwin'); if (w) w.classList.remove('is-hov'); }, {passive:true});

const XTOPH = () => xMobile() ? 60 : 72;
S.xtopScrolled = false;
function xScroll() {
  const w = document.getElementById('xwin'), r = document.getElementById('xrail'), h = document.getElementById('xh'); if (!w || !r || !h) return;
  const away = window.scrollY >= 40; if (away !== h.classList.contains('is-s')) { h.classList.toggle('is-s', away); XFOG.on = !away; xFogTiles(); if (!away && XFOG.dirty) setTimeout(xFog, 0); }
  if (xMobile()) { w.classList.remove('is-c'); h.classList.toggle('is-mini', w.getBoundingClientRect().bottom < XTOPH() + 8 && h.getBoundingClientRect().bottom > XTOPH() + 160); return; }
  h.classList.remove('is-mini');
  const stuck = window.scrollY > 2 && r.getBoundingClientRect().top < XTOPH() + 12 - .5;
  if (stuck !== w.classList.contains('is-c')) { w.classList.toggle('is-c', stuck); xCutTo(stuck ? 0 : 1);
    const inp = document.getElementById('xfind'); if (inp) inp.placeholder = stuck ? 'Ваша отрасль' : 'Чем занимается ваша компания';
    const ck = w.querySelector('.xh-cknow'), pl = document.getElementById('xpill'); if (ck) { if (stuck) ck.removeAttribute('tabindex'); else ck.setAttribute('tabindex', '-1'); } if (pl) { if (stuck) pl.setAttribute('tabindex', '-1'); else pl.removeAttribute('tabindex'); } }
}
/* верх окна от шапки: окно целиком в первом экране */
function xMeasure() {
  const w = document.getElementById('xwin'), h = document.getElementById('xh'); if (!w || !h || xMobile() || w.classList.contains('is-c')) return;
  const wh = w.offsetHeight + 40, top = Math.round(Math.max(20, Math.min(132, (window.innerHeight - XTOPH() - wh) * .44)));
  h.style.setProperty('--wt', top + 'px');
}
/* плашки за краем стены или за краем экрана уходят из обхода клавиатурой */
function xDeep() {
  const wall = document.getElementById('xwall'); if (!wall) return; const wb = wall.getBoundingClientRect(), vw = window.innerWidth;
  wall.querySelectorAll('.xt').forEach(t => { const a = t.getBoundingClientRect(), edge = !xMobile() && /^(1|6)$/.test(String([...t.parentNode.parentNode.children].indexOf(t.parentNode) + 1)), hid = edge || a.top - wb.top > wb.height - 160 || a.right < 8 || a.left > vw - 8;
    t.querySelectorAll('button').forEach(b => { if (hid) b.setAttribute('tabindex', '-1'); else b.removeAttribute('tabindex'); }); if (hid) { t.dataset.deep = '1'; t.setAttribute('inert', ''); } else { delete t.dataset.deep; if (!t.classList.contains('x-fogged')) t.removeAttribute('inert'); }
    const cut = Math.max(0, Math.round(wb.top - a.top)); t.style.setProperty('--cut', cut + 'px'); });
}
/* плашка с фокусом под окном выезжает из-под него */
document.addEventListener('focusin', e => {
  const t = e.target.closest && e.target.closest('#xwall .xt'), w = document.getElementById('xwin'); if (!t || !w) return;
  const a = t.getBoundingClientRect(), b = w.getBoundingClientRect(); if (!(a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top)) return;
  window.scrollBy({top:a.top - (XTOPH() + 120), behavior:calm ? 'auto' : 'smooth'});
});
let XBP = null, XRT = 0;
function xResize() {
  const bp = (xMobile() ? 'm' : 'd') + xFeedCols();
  if (XBP !== null && bp !== XBP && (S.view === 'home' || S.view === 'cases')) { XBP = bp; render(); return; }
  XBP = bp; xMeasure(); xDeep(); xScroll(); xShape(); XLZ.el = null; clearTimeout(XRT); XRT = setTimeout(() => { if (S.view === 'home') xFog(); }, 120);
}
window.addEventListener('scroll', xScroll, {passive:true});
window.addEventListener('resize', xResize, {passive:true});

/* ---------- главная ниже стены: пять блоков и финал (copy.md, раздел Б) ---------- */
function xPay() {
  const id = 'requests-assistant', s = typeof sols === 'object' ? sols[id] : null;
  if (!s) return {title:'Ассистент заявок в мессенджерах и на сайте', price:450000, pmin:120000, loss:134000, share:50, ret:67000, ret2:125000, pay:6.7, pay1:1};
  const loss = 134000, c = calc(id, loss);
  return {title:s.title, price:s.price.max, pmin:s.price.min, loss, share:s.share.min, ret:c.ret[0], ret2:c.ret[1], pay:c.pay[1], pay1:c.pay[0]};
}
const xRub = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function xBelow() {
  const p = xPay(), mp = MAXP, mpw = XNUMA[mp] || mp, steps = ['Реестры', 'Слово заказчиков', 'Проба', 'Разговор'];
  const faq = [['Сколько это стоит бизнесу?', 'Бриф, предложения и выбор исполнителя бесплатны. Платный только разбор с инженером, стоимость назовёт менеджер.'],
    ['Я пока не знаю, какая задача нужна.', 'Назовите отрасль и посмотрите, что сделали компании вашего профиля. Или закажите разбор, и инженер найдёт задачу вместе с вами.'],
    ['Кто увидит данные компании?', `Бриф получают не больше ${mp === 4 ? 'четырёх' : mp} команд, прошедших отбор. Ваш контакт получит только та, у которой вы запросите цену.`],
    ['Не утекут ли данные компании?', 'Каждая команда при отборе принимает соглашение о конфиденциальности: бриф и данные заказчика только для оценки задачи, без передачи третьим лицам и без загрузки в сторонние нейросети без вашего письменного согласия. За нарушение команду исключаем из реестра, а вы вправе требовать возмещения убытков. Телефоны, почту и номера документов площадка скрывает до отправки языковой модели. Текст соглашения открывается в брифе.'],
    ['Я обязан кого-то выбрать?', 'Нет. Можно сравнить предложения и отложить внедрение. Бриф сохранится, к нему легко вернуться.'],
    ['Чем это удобнее поиска в интернете?', `Исполнители уже прошли отбор и получили вашу задачу. Вы сравниваете до ${mp === 4 ? 'четырёх' : mp} предложений в одном формате и никого не обзваниваете.`],
    ['Откуда цифры в кейсах?', 'Из открытых публикаций компаний и деловых СМИ, у каждого кейса ссылка и год. Эти компании не клиенты Хорды.']];
  /* выноски у образца брифа: что снимается с владельца. Стоят по обе стороны карточки */
  const XB_N = {pay:['Срок окупаемости виден до старта', 'Расчёт открыт, любую цифру можно поправить'], ctx:['Задачу формулируем вместе', 'Вы рассказываете своими словами, постановку собирает сервис'], ask:['Уточняем то, что спросит исполнитель', 'Вы отвечаете один раз, без созвонов'], bud:['Бюджет и срок названы заранее', 'Команда приходит с ценой под ваши рамки']};
  const xbNote = (key, side) => `<p class="xb-note ${side}"><i aria-hidden="true"></i><span class="xb-nt"><b>${XB_N[key][0]}</b><span>${XB_N[key][1]}</span></span></p>`;
  const row = (k, v, note, cls, side) => `<div class="xb-r${cls ? ' ' + cls : ''}">${note && side === 'l' ? xbNote(note, 'l') : '<span class="xb-sp l"></span>'}<div class="xb-c">${k}${v}</div>${note && side !== 'l' ? xbNote(note, 'r') : '<span class="xb-sp r"></span>'}</div>`;
  return `
  <section class="xs xs-how xr" id="how" aria-labelledby="xs1"><div class="xs-in">
    <p class="xs-k"><b>01</b>Как это работает</p>
    <h2 id="xs1">Задачу вы описываете один раз. Дальше работаем мы</h2>
    <ol class="xs-steps">
      <li><span class="xs-n" aria-hidden="true">01</span><h3>Расскажите, что мешает работать</h3><p>Своими словами, текстом или голосом. Хватит пары предложений.</p></li>
      <li><span class="xs-n" aria-hidden="true">02</span><h3>Узнайте, с чего начать</h3><p>Бриф с ориентиром цены и окупаемости по похожим проектам, ещё до разговора с исполнителем.</p></li>
      <li><span class="xs-n" aria-hidden="true">03</span><h3>Выберите команду</h3><p>Бриф получают до четырёх команд, все прошли отбор. Договор вы подписываете с командой напрямую.</p></li>
    </ol>
    <div class="xs-act"><button class="xbtn dark" type="button" data-a="xknow">Описать задачу ${XARR}</button><p>Бесплатно для бизнеса и ни к чему не обязывает.</p></div>
  </div></section>

  <section class="xs xs-brief xr" id="xbrief" aria-labelledby="xs2"><div class="xs-in">
    <div class="xs-bt">
      <p class="xs-k"><b>02</b>Что вы получите</p>
      <h2 id="xs2">Задачу сделает команда, прошедшая отбор</h2>
      <p class="xs-p">Цену и срок вы знаете до старта. Ваши ответы мы собираем в бриф, исполнители читают его целиком и приходят сразу с ценой и сроком. Договор вы подписываете с командой напрямую.</p>
      <button class="xbtn light" type="button" data-a="xknow">Получить цену и срок ${XARR}</button>
    </div>
    <div class="xb" aria-label="Пример брифа, данные демонстрационные">
      ${row('<div class="xb-hd"><b>Бриф проекта</b><span>Заполнен: 13 из 13</span></div>', '', '', 'top')}
      ${row(`<div class="xb-pay"><span class="xb-pk">Прогноз окупаемости</span><b>${num(p.pay1)}-${num(p.pay)} мес.</b><span class="xb-pf">Работы ${xRub(p.pmin)}-${xRub(p.price)} ₽ · возврат ${xRub(p.ret)}-${xRub(p.ret2)} ₽ в месяц</span></div>`, '', 'pay', '', 'r')}
      ${row('<span class="xb-l">Контекст</span>', '<p class="xb-q">Заявки приходят в WhatsApp и на сайт. Вечером отвечать некому, часть клиентов уходит к соседям.</p>', 'ctx', '', 'l')}
      ${row('<span class="xb-l">Задача</span>', `<span class="xb-v">${esc(p.title)}</span>`)}
      ${row('<span class="xb-l">Заявки приходят</span>', '<span class="xb-v"><i>WhatsApp</i><i>Форма на сайте</i><em>10-30 в день</em></span>', 'ask', '', 'r')}
      ${row('<span class="xb-l">Бюджет и старт</span>', `<span class="xb-v">${xRub(p.pmin)}-${xRub(p.price)} ₽ · в течение месяца</span>`, 'bud', '', 'l')}
      ${row('<span class="xb-l">Решение</span>', '<span class="xb-v">Принимаю сам · CEO, генеральный директор</span>', '', 'last')}
      <p class="xb-cap">Из такого брифа исполнитель считает цену и срок. Данные демонстрационные.</p>
      <ul class="xb-ml">${Object.values(XB_N).map(n => `<li><b>${n[0]}</b><span>${n[1]}</span></li>`).join('')}</ul>
    </div>
  </div></section>

  <section class="xs xs-pay xr" aria-labelledby="xs3"><div class="xs-in">
    <div class="xs-head2"><div><p class="xs-k"><b>03</b>Как считаем</p><h2 id="xs3">Вы заранее видите, когда вложения вернутся</h2></div>
      <p class="xs-p">Считаем просто: цену работ делим на деньги, которые внедрение возвращает каждый месяц. Возврат берём из ваших цифр: сколько вы теряете сейчас и какую долю таких потерь закрыли похожие проекты из опубликованных кейсов.</p></div>
    <div class="xp" role="group" aria-label="Пример расчёта: работы ${xRub(p.price)} рублей, возврат ${xRub(p.ret)} рублей в месяц, окупится за ${num(p.pay)} месяца">
      <div class="xp-t"><b>${xRub(p.price)} ₽</b><span>цена работ</span></div><span class="xp-op" aria-hidden="true">÷</span>
      <div class="xp-t"><b>${xRub(p.ret)} ₽</b><span>возврат в месяц</span></div><span class="xp-op" aria-hidden="true">=</span>
      <div class="xp-t xp-res"><b>${num(p.pay)} мес.</b><span>срок окупаемости</span></div>
    </div>
    <p class="xp-sub" aria-hidden="true">возврат ${xRub(p.ret)} ₽ = потери ${xRub(p.loss)} ₽ × ${p.share}% улучшения у похожих проектов</p>
    <div class="xs-foot"><p>Прогноз в брифе остаётся расчётом. Точный срок назовёт исполнитель.</p><button class="xs-link" type="button" data-a="casesFor">Посмотреть кейсы ${XARR}</button></div>
  </div></section>

  <section class="xs xs-sel xr" aria-labelledby="xs4"><div class="xs-in">
    <div class="xs-head2"><div><p class="xs-k"><b>04</b>Отбор</p><h2 id="xs4">Бриф увидят ${mpw} команды, прошедшие отбор</h2></div>
      <p class="xs-p">Каждый исполнитель проходит четыре этапа. Без подтверждённых внедрений отбор не пройти. Откликнуться на один бриф могут не больше ${mp === 4 ? 'четырёх' : mp} команд, остальные его не видят.</p></div>
    <ol class="xsl">${steps.map((s, i) => `<li><span class="xsl-d" aria-hidden="true">${i + 1}</span><b>${s}</b></li>`).join('')}<li class="xsl-end"><span class="xsl-d" aria-hidden="true">${XARR}</span><b>Ваш бриф</b></li></ol>
    <button class="xs-link" type="button" data-a="xToSel">Как мы отбираем исполнителей ${XARR}</button>
  </div></section>

  <section class="xs-band" aria-label="Исполнителям"><div class="xs-in">
    <p>Внедряете ИИ в компаниях? <span>Получайте брифы, где бюджет и срок уже названы.</span></p>
    <button class="xbtn line" type="button" data-a="role" data-r="performer">Страница для исполнителей ${XARR}</button>
  </div></section>

  <section class="xs xs-faq xr" aria-labelledby="xs5"><div class="xs-in">
    <div class="xs-fq"><p class="xs-k"><b>05</b>Вопросы</p><h2 id="xs5">Что спрашивают до первого шага</h2>
      <button class="xs-link" type="button" data-a="casesFor">Смотреть кейсы своей отрасли ${XARR}</button></div>
    <div class="xfq">${faq.map(([q, a]) => `<details><summary><span>${q}</span><i aria-hidden="true"></i></summary><p>${a}</p></details>`).join('')}</div>
  </div></section>

  <section class="xs-fin xr" aria-labelledby="xs6"><div class="xs-fbg" aria-hidden="true">${XBG}<span class="xh-glare"></span></div><div class="xs-in">
    <h2 id="xs6">Начните со своей отрасли</h2>
    <p class="xs-fsub">Одна строка, и вы увидите, что уже внедрили компании вашего профиля.</p>
    <div class="xs-ff">${xField(2, {ph:'Чем занимается ваша компания', btn:'Показать внедрения', cls:'xq-fin'})}${xHints(2)}</div>
    <p class="xs-free">Бесплатно для бизнеса.</p>
    <p class="xs-alt"><span>Не знаете, с чего начать?</span><button class="xs-link light" type="button" data-a="xeng">Разберите компанию с инженером ${XARR}</button></p>
  </div></section>`;
}
/* блоки появляются при прокрутке один раз */
let XIO = null;
function xReveal() {
  const els = document.querySelectorAll('.xr:not(.in)'); if (!els.length) return;
  if (calm || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  if (XIO) XIO.disconnect();
  XIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); XIO.unobserve(e.target); } }), {rootMargin:'0px 0px -8% 0px', threshold:0});
  els.forEach(e => XIO.observe(e));
}

/* ---------- шапка: Кейсы, Как это работает, Исполнителям, Избранное, Мой запрос ---------- */
const xNav0 = renderNav;
renderNav = function () {
  xNav0(); xFoot(); if (S.role !== 'customer' || isFocus()) return;
  const top = document.getElementById('top'), n = favCount(), sv = xSaved(), r = S.request, rn = r && r.offers ? Object.keys(r.offers).length : 0, cur = S.view === 'cases';
  top.classList.add('xtop'); top.innerHTML = `<div class="top-in xnav"><button class="brand" data-a="home" aria-label="Хорда, на главную">${LOGO}Хорда</button><span class="sp"></span>
    <button class="tlink${cur && !S.xfav ? ' on' : ''}" data-a="casesFor"${cur && !S.xfav ? ' aria-current="page"' : ''}>Кейсы</button><button class="tlink hide-m" data-a="sec" data-id="how">Как это работает</button><button class="tlink xnav-p${sv ? ' hide-m' : ''}" data-a="role" data-r="performer">Исполнителям</button>
    ${n ? `<button class="xnav-fav${cur && S.xfav ? ' on' : ''}" data-a="xfavs" aria-label="Избранное, сохранено: ${n}">${XHEART}<span class="hide-s">Избранное ·</span> ${n}</button>` : ''}
    ${sv ? `<button class="btn sm primary xnav-req" data-a="myRequest" aria-label="Мой запрос${rn ? ', ответов: ' + rn : ''}">Мой запрос${rn ? `<span class="count">${rn}</span>` : ''}</button>` : ''}</div>`;
};
/* подвал: copy.md, раздел Л */
function xFoot() {
  const f = document.getElementById('foot'); if (!f || f.dataset.x === '12') return; f.dataset.x = '12';
  f.innerHTML = `<div class="xft">
    <div class="xft-b"><p class="xft-brand">${LOGO}<b>Хорда</b></p><p>Напрямую от задачи к исполнителю.</p></div>
    <nav class="xft-c" aria-label="Бизнесу"><h2>Бизнесу</h2><button type="button" data-a="casesFor">Кейсы</button><button type="button" data-a="xknow">Описать задачу</button><button type="button" data-a="xeng">Разбор с инженером</button></nav>
    <nav class="xft-c" aria-label="Исполнителям"><h2>Исполнителям</h2><button type="button" data-a="role" data-r="performer">Пройти отбор</button><button type="button" data-a="xbriefEx">Пример брифа</button></nav>
    <p class="xft-n">Хорда, декабрь 2026. Кейсы взяты из открытых публикаций, исполнители демонстрационные.</p>
  </div>`;
}

/* ---------- раскрытый кейс ---------- */
const XC = {id:null, list:[], back:null};
/* полоса чисел под обложкой: было и стало или итог из VIZ; вложения и срок из пунктов, если они названы числом */
function xStrip(x) {
  const v = xViz(x), out = [];
  if (v.kind === 'beforeafter' && v.from) { out.push([xVs(v) ? 'Без системы' : 'Было', v.from, '']); out.push([xVs(v) ? 'С системой' : 'Стало', v.big, v.cap]); }
  else if (v.big) out.push(['Итог', v.big, v.cap + (v.soft ? ', оценка компании' : '')]);
  const pt = l => (x.points.find(p => p.label === l) || {}).text || '';
  const m = pt('Сколько стоило').match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(тысяч|тыс\.?|млн|миллион[а-яё]*|млрд)/i);
  if (m) out.push(['Вложения', m[1].trim() + ' ' + (/тыс/i.test(m[2]) ? 'тыс.' : /млрд/i.test(m[2]) ? 'млрд' : 'млн') + ' ₽', '']);
  const d = (pt('Срок') || x.points.map(p => p.text).join(' ')).match(/(?:занял[аи]?|за)\s+(\d+)\s+(дн[а-яё]*|недел[а-яё]*|месяц[а-яё]*)/i);
  if (d && out.length < 3) out.push(['Срок', d[1] + ' ' + d[2], '']);
  if (out.length < 2 && x.year) out.push(['Год публикации', String(x.year), xSrcName(x)]);
  return out.slice(0, 3);
}
function xCaseHtml(x) {
  const k = XC.list.indexOf(x.id), on = favHas(x.id), many = XC.list.length > 1, market = x.kind === 'market';
  const nav = `<button class="xc-r" type="button" data-a="xprev" aria-label="Предыдущий кейс"${!many || k <= 0 ? ' disabled' : ''}>${ICON.left}</button><button class="xc-r flip" type="button" data-a="xnext" aria-label="Следующий кейс"${!many || k >= XC.list.length - 1 ? ' disabled' : ''}>${ICON.left}</button>`;
  const fav = `<button class="xc-r${on ? ' on' : ''}" type="button" data-a="xfav" data-id="${esc(x.id)}" aria-pressed="${on}" aria-label="${on ? 'Убрать из избранного' : 'В избранное'}: ${esc(x.brand)}">${XHEART}</button>`;
  const back = `<button class="xc-back" type="button" data-a="xclose">${XBACK}<span>${S.xfrom === 'path' && S.view === 'cases' ? 'Назад' : 'К кейсам'}</span></button>`;
  const meta = [x.place, x.year].filter(Boolean).join(', '), strip = xStrip(x), pts = x.points.filter(p => p && p.text);
  return `<div class="xc-scrim" data-a="xclose"></div>
  <div class="xc-box" role="dialog" aria-modal="true" aria-labelledby="xc-h">
    <div class="xc-mbar">${back}<span class="sp"></span>${nav}${fav}</div>
    <div class="xc-main">
      <div class="xc-top">${back}</div>
      <div class="xt xt-big s-${x.sector} dark lay-a" style="--lc:${XLC[xHash(x.id) % 4]}" aria-hidden="true">${xCover(x, {lay:'a', big:true})}</div>
      <div class="xc-mact"><button class="xbtn dark" type="button" data-a="xwant">Хочу себе такое же</button><p>Соберём бриф с этой задачей</p></div>
      ${strip.length ? `<dl class="xc-strip c${strip.length}">${strip.map(([l, v, c]) => `<div><dt>${esc(l)}</dt><dd><b>${esc(v)}</b>${c ? `<span>${esc(c)}</span>` : ''}</dd></div>`).join('')}</dl>` : ''}
      ${pts.length ? `<ol class="xc-pts">${pts.map((p, i) => `<li><span class="xc-pn" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3>${esc(p.label)}</h3><p>${esc(p.text)}</p></li>`).join('')}</ol>` : ''}
      <div class="xc-end">
        ${market && x.source_name ? `<p class="xc-srcl">${x.source_url ? `<a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">Источник: ${esc(xSrcName(x))}${x.year ? ', ' + esc(x.year) : ''} ${XOUT}<span class="sr"> (откроется в новой вкладке)</span></a>` : `Источник: ${esc(xSrcName(x))}${x.year ? ', ' + esc(x.year) : ''}`}${x.source_title ? `<small>${esc(x.source_title)}</small>` : ''}</p>` : ''}
        ${x.caveat ? `<p class="xc-cav"><b>Оговорка</b>${esc(x.caveat)}</p>` : ''}
        <p class="xc-honest">${market ? `${esc(x.company || x.brand)} не клиент Хорды. Кейс пересказан по открытой публикации, цифры взяты из неё.` : 'Демонстрационный проект: компания, исполнитель и цифры выдуманы для показа.'}</p>
      </div>
    </div>
    <aside class="xc-side">
      <div class="xc-nav"><span class="xc-cnt">${many && k >= 0 ? `${k + 1} из ${XC.list.length}` : ''}</span><span class="sp"></span>${nav}${fav}</div>
      <p class="xc-k">${esc(xLbl(x.sector))}${x.kub ? '<span class="xt-kub">Кубань</span>' : ''}</p>
      <h2 id="xc-h">${esc(x.company)}</h2>
      ${meta ? `<p class="xc-meta">${esc(meta)}</p>` : ''}
      <p class="xc-lead">${esc(x.hover)}</p>
      <div class="xc-act"><button class="xbtn dark" type="button" data-a="xwant">Хочу себе такое же</button><p class="xc-actn">Соберём бриф с этой задачей</p><button class="xbtn line xc-save" type="button" data-a="xfav" data-id="${esc(x.id)}" aria-pressed="${on}">${XHEART}<span>${on ? 'Сохранено' : 'В избранное'}</span></button></div>
      ${x.tech.length ? `<ul class="xc-tags" aria-label="Технологии">${x.tech.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${x.implementer && !x.points.some(p => /Кто делал/.test(p.label)) ? `<p class="xc-impl"><span>Кто внедрял</span>${esc(x.implementer)}</p>` : ''}
    </aside>
  </div>`;
}
function xRoot() { let r = document.getElementById('xcase'); if (!r) { r = document.createElement('div'); r.id = 'xcase'; r.className = 'xc'; r.hidden = true; document.body.appendChild(r); } return r; }
function xDraw(sel) { const x = xById(XC.id), r = xRoot(); if (!x) return; r.innerHTML = xCaseHtml(x); r.hidden = false; r.scrollTop = 0; const m = r.querySelector('.xc-side'); if (m) m.scrollTop = 0;
  const el = sel && [...r.querySelectorAll(sel)].find(e => e.offsetParent !== null && !e.disabled); (el || [...r.querySelectorAll('.xc-back')].find(e => e.offsetParent !== null) || r.querySelector('.xc-r')).focus({preventScroll:true}); }
function xOpen(id, list, fromPop) {
  XC.id = id; XC.list = list && list.includes(id) ? list : [id]; XC.back = id; XC.y = window.scrollY;
  document.documentElement.classList.add('xc-lock'); xDraw(); const r = xRoot(); r.classList.remove('in'); void r.offsetWidth; r.classList.add('in');
  if (!fromPop) { try { history.pushState({n:S.hpos, xc:id}, ''); } catch (e) {} }
}
function xClose(keep) {
  const r0 = document.getElementById('xcase'); if (!r0 || r0.hidden) return;
  if (!keep) { try { if (history.state && history.state.xc) { history.back(); return; } } catch (e) {} }
  xShut(keep);
}
window.addEventListener('popstate', e => {
  const st = e.state || {}, r = document.getElementById('xcase'), open = !!r && !r.hidden;
  if (open && !st.xc) return xShut(false);
  if (!open && st.xc && (S.view === 'home' || S.view === 'cases') && xById(st.xc)) { const list = S.view === 'cases' ? xFeedList().map(x => x.id) : XLIST; xOpen(st.xc, list.includes(st.xc) ? list : [st.xc], true); }
});
function xShut(keep) {
  const r = document.getElementById('xcase'); if (!r || r.hidden) return; r.hidden = true; r.innerHTML = ''; r.classList.remove('in'); document.documentElement.classList.remove('xc-lock');
  if (XC.dirty) { XC.dirty = false; if (!keep) { const y = window.scrollY; render(); window.scrollTo(0, y); } }
  if (keep) return; const t = [XC.id, XC.back].map(id => document.querySelector(`.xt[data-id="${CSS.escape(id)}"] .xt-open`)).find(b => b && !b.closest('[inert]') && b.offsetParent !== null);
  if (t) { t.focus({preventScroll:true}); const rr = t.getBoundingClientRect(); if (rr.bottom < 0 || rr.top > window.innerHeight) t.scrollIntoView({block:'center'}); }
}
A.xopen = d => { const list = S.view === 'cases' ? xFeedList().map(x => x.id) : XLIST; xOpen(d.id, list.includes(d.id) ? list : [d.id]); };
A.xclose = () => xClose();
const xcState = () => { try { if (history.state && history.state.xc) history.replaceState({n:S.hpos, xc:XC.id}, ''); } catch (e) {} };
A.xprev = () => { const k = XC.list.indexOf(XC.id); if (k > 0) { XC.id = XC.list[k - 1]; xDraw('[data-a="xprev"]'); xcState(); } };
A.xnext = () => { const k = XC.list.indexOf(XC.id); if (k < XC.list.length - 1) { XC.id = XC.list[k + 1]; xDraw('[data-a="xnext"]'); xcState(); } };
A.xwant = () => {
  const x = xById(XC.id); if (!x) return; xClose(true);
  const c = {kind:x.kind, id:x.id, sector:x.sector, solution:x.solution, company:x.company, place:x.place, task:x.task, what:x.what};
  if (typeof startFromCase === 'function') return startFromCase(c);
  /* запасной путь, если владелец пути не дал startFromCase */
  resetPath(); S.role = 'customer';
  if (x.kind === 'demo') { S.via = 'C'; S.caseId = x.id; S.task = x.solution; S.industry = x.industry; S.brief.industry = x.industry; return startScan(); }
  const ind = (XSEC[x.sector] || {ind:[]}).ind.find(i => inds[i]); if (ind) { S.industry = ind; S.brief.industry = ind; S.auto.industry = true; }
  S.brief.comment = x.task;
  if (sols[x.solution]) { S.via = 'C'; S.task = x.solution; return startScan(); }
  S.via = 'A'; S.form.words = x.task; go('describe', 'customer');
};
document.addEventListener('keydown', e => {
  const r = document.getElementById('xcase'); if (!r || r.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); xClose(); return; }
  if (e.key === 'Tab') { const f = [...r.querySelectorAll('button:not([disabled]),a[href]')].filter(el => el.offsetParent !== null); if (!f.length) return;
    const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.key === 'ArrowLeft' ? A.xprev() : A.xnext(); }
});

/* ---------- лента кейсов ---------- */
S.xsec = ''; S.xmenu = false; S.xfav = false; S.xfrom = '';
WIDTH.cases = 'xcases';
A.casesFor = d => { d = d || {}; S.xsec = d.id && XSEC[d.id] ? d.id : ''; S.xfrom = d.from === 'path' ? 'path' : ''; S.xfav = false; S.xmenu = false;
  if (S.view !== 'cases') go('cases', 'customer'); else render(true); };
A.xfavs = () => { S.xsec = ''; S.xfav = true; S.xmenu = false; if (S.view !== 'cases') { S.xfrom = ''; go('cases', 'customer'); } else render(true); };
A.xback = () => uiBack();
const xMenuFocus = () => { const b = document.querySelector('[data-a="xmenu"]'); if (b) b.focus(); };
A.xmenu = () => { S.xmenu = !S.xmenu; if (S.xmenu && typeof pksReset === 'function') pksReset('xsec'); render(); if (S.xmenu) { const el = document.getElementById('pks-xsec'); if (el) el.focus(); } };
A.xsecPick = d => { if (!d || d.v === '__own') return; S.xsec = XSEC[d.v] ? d.v : ''; S.xmenu = false; render(); xMenuFocus(); window.scrollTo(0, 0); };
A.xfavT = () => { S.xfav = true; S.xmenu = false; render(); };
A.xallT = () => { S.xfav = false; S.xmenu = false; render(); };
A.xreset = () => { S.xsec = ''; S.xfav = false; S.xmenu = false; render(); xMenuFocus(); };
function xFeedList() {
  let l = xMix(xAll()); if (S.xsec) l = l.filter(x => x.sector === S.xsec);
  if (S.xfav) l = l.filter(x => favHas(x.id)); return l;
}
function xSecMenu(sel) {
  const items = [{v:'', t:'Все отрасли'}, ...SECTORS.map(s => ({v:s.id, t:xLbl(s.id)}))];
  if (typeof pickSearch === 'function') return pickSearch({id:'xsec', items, value:sel, ph:'Найти отрасль', act:'xsecPick', label:'Отрасль', near:t => { const r = xSec(t); return r.near || r.list[0] || null; }, empty:'Кейсов в этой нише мы пока не нашли', emptyAct:'Посмотреть другие кейсы', emptyDo:'xreset'});
  return `<div class="pks"><div class="pks-l" role="listbox">${items.map(i => `<button type="button" class="pks-o${i.v === sel ? ' sel' : ''}" data-a="xsecPick" data-v="${i.v}">${esc(i.t)}</button>`).join('')}</div></div>`;
}
V.cases = () => {
  const all = xAll(), list = xFeedList(), sel = S.xsec, n = favCount(), cols = xFeedCols(), kubN = all.filter(x => x.kub).length;
  const title = S.xfav ? 'Избранное' : sel ? `${xLbl(sel)}: что уже внедрили` : 'Что уже внедрили российские компании';
  const sub = S.xfav ? 'Кейсы, которые вы отметили сердцем. Список хранится только в этом браузере.'
    : sel ? 'Кейсы компаний вашего профиля. Источник указан у каждого.'
    : `${xCount(all.length, 'открытый кейс', 'открытых кейса', 'открытых кейсов')} с итогом в цифрах и ссылкой на публикацию${kubN ? `, ${kubN} из них на Кубани` : ''}.`;
  XLIST = list.map(x => x.id);
  const backBtn = S.xfrom === 'path' ? `<button class="xf-back" type="button" data-a="xback">${ICON.left}<span>К выбору</span></button>` : `<button class="xf-back" type="button" data-a="xback" aria-label="Назад">${ICON.left}<span class="hide-m">Назад</span></button>`;
  return `<div class="xf" role="group" aria-label="Фильтры ленты"><div class="xf-in">
      ${backBtn}
      <div class="xf-dd">
        <button class="xf-b${sel ? ' set' : ''}" type="button" data-a="xmenu" aria-expanded="${S.xmenu}" aria-controls="xf-pop"><span class="xf-k">Отрасль</span><b>${sel ? esc(xLbl(sel)) : 'Все отрасли'}</b>${XDOWN}</button>
        ${S.xmenu ? `<div class="xf-pop" id="xf-pop">${xSecMenu(sel)}</div>` : ''}
      </div>
      <div class="xf-tabs" role="group" aria-label="Что показать"><button class="xf-tab${!S.xfav ? ' on' : ''}" type="button" data-a="xallT" aria-pressed="${!S.xfav}">Все кейсы</button><button class="xf-tab${S.xfav ? ' on' : ''}" type="button" data-a="xfavT" aria-pressed="${S.xfav}">${XHEART}Избранное<em>${n ? ' · ' + n : ''}</em></button></div>
      ${sel ? `<button class="xf-x" type="button" data-a="xreset">Сбросить</button>` : ''}
    </div></div>
    <header class="xl-head"><h1>${esc(title)}</h1><p>${esc(sub)}</p></header>
    ${list.length ? `<div class="xm-cols c${cols}">${xMasonry(list, cols, {freq:true, nosec:!!sel})}</div>`
      : S.xfav && !n ? `<div class="xl-empty"><h2>Здесь соберутся кейсы, которые вам подошли</h2><p>Отмечайте то, что хотели бы повторить у себя. С подборкой проще говорить с исполнителем или инженером.</p><button class="xbtn dark" type="button" data-a="xreset">Смотреть кейсы</button></div>`
      : `<div class="xl-empty"><h2>Под эти условия кейсов нет</h2><p>Попробуйте другую отрасль или опишите задачу своими словами.</p><button class="xbtn dark" type="button" data-a="xreset">Сбросить фильтр</button></div>`}
    <div class="xl-end"><div><h2>Не нашли свой случай?</h2><p>Опишите задачу своими словами: соберём бриф с прогнозом и пришлём до ${MAXP === 4 ? 'четырёх' : MAXP} предложений от исполнителей, прошедших отбор.</p></div><button class="xbtn light" type="button" data-a="know">Описать задачу ${XARR}</button></div>`;
};
document.addEventListener('click', e => { if (!S.xmenu || S.view !== 'cases') return; if (e.target.closest && (e.target.closest('.xf-dd') || !e.target.isConnected)) return; S.xmenu = false; render(); });
document.addEventListener('keydown', e => {
  if (S.view !== 'cases' || !S.xmenu) return; const r = document.getElementById('xcase'); if (r && !r.hidden) return;
  if (e.key === 'Escape') { S.xmenu = false; render(); xMenuFocus(); }
});

/* ---------- после каждой отрисовки ---------- */
const xRender0 = render;
render = function (top) {
  const r = document.getElementById('xcase'); if (r && !r.hidden) xClose(true);
  xRender0(top); XLZ.el = null; XBP = (xMobile() ? 'm' : 'd') + xFeedCols();
  if (S.view === 'home') { const w = document.getElementById('xwin'); if (w && (window.scrollY > 2 || xMobile())) { /* класс сжатия ставит xScroll */ }
    XCUT.t = 1; xMeasure(); xShapeWatch(); xDeep(); xScroll(); if (document.getElementById('xwin').classList.contains('is-c')) { XCUT.t = 0; xShape(); }
    xFog(); xReveal(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.view === 'home') { xMeasure(); xShape(); xFog(); } }); }
  else xScroll();
};
