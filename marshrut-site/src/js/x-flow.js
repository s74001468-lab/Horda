/* ---------- путь заказчика, версия 11: два входа, пять задач под запрос, вопрос под задачу, бриф без пустот ---------- */

/* отрасли: короткие имена для чипов, предложный падеж для заголовков, пояснения для карточек */
const SEC_SHORT = {agro:'Сельское хозяйство', tourism:'Туризм и общепит', trade:'Торговля', industry:'Производство', medicine:'Медицина', construction:'Стройка и недвижимость', logistics:'Логистика и склады', it:'ИТ и услуги'};
const SEC_IN = {agro:'в сельском хозяйстве', tourism:'в туризме и общепите', trade:'в торговле', industry:'на производстве', medicine:'в медицине', construction:'в стройке и недвижимости', logistics:'в логистике', it:'в ИТ и услугах'};
const SEC_SUB = {agro:'Растениеводство, животноводство, хранение урожая', tourism:'Отели, санатории, рестораны и кафе', trade:'Опт, розница, маркетплейсы', industry:'Заводы, цеха, пищевая переработка', medicine:'Клиники, стоматологии, лаборатории', construction:'Застройщики, подрядчики, управляющие компании', logistics:'Перевозки, склады, доставка', it:'Агентства, сервисы, услуги для людей и бизнеса'};
const EXP = {
  know:{t:'Да, знаю, что хочу улучшить', s:'Сразу перейдём к описанию задачи', b:'уже автоматизировали, знаем, что улучшать'},
  some:{t:'Кое-что автоматизировали, но что дальше, не понимаем', s:'Покажем, с чего обычно продолжают в вашей отрасли', b:'кое-что автоматизировали, что дальше, пока не понимаем'},
  none:{t:'Нет, начинаем с нуля', s:'Покажем, что уже работает у других, и с чего начать', b:'начинаем с нуля'}
};
const ENG_PRICE = 15000, ENG_SHARE = 20;
const secOfInd = id => SECTORS.find(s => s.ind.includes(id)) || null;
const lowSmart = s => /^[А-ЯЁ][а-яё]/.test(s) ? low(s) : s;
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dat = n => ({1:'одному исполнителю', 2:'двум исполнителям', 3:'трём исполнителям', 4:'четырём исполнителям', 5:'пяти исполнителям'})[n] || n + ' исполнителям';
const gen = n => ({1:'одного', 2:'двух', 3:'трёх', 4:'четырёх', 5:'пяти'})[n] || String(n);
const nomP = n => ({1:'Один исполнитель', 2:'Двое исполнителей', 3:'Трое исполнителей', 4:'Четверо исполнителей', 5:'Пятеро исполнителей'})[n] || n + ' исполнителей';

/* второй вопрос под каждую из одиннадцати задач: варианты и программа, которую вариант добавляет в бриф */
const Q2 = {
  'requests-assistant':{h:'Откуда к вам <mark>приходят заявки</mark>?', lab:'Заявки приходят', sys:true, o:[['WhatsApp', 'WhatsApp'], ['Telegram', 'Telegram'], ['Форма на сайте', 'Сайт'], ['Звонки на телефон', 'Телефония'], ['Авито', 'Авито'], ['Маркетплейсы', 'Маркетплейсы']]},
  'orders-to-1c':{h:'Откуда приходят заказы, которые <mark>переносят в учёт</mark>?', lab:'Заказы приходят', sys:true, o:[['WhatsApp', 'WhatsApp'], ['Почта', 'Почта'], ['Telegram', 'Telegram'], ['Файлы Excel от клиентов', 'Excel'], ['Звонки менеджерам', null]]},
  'docs-recognition':{h:'Какие документы бухгалтерия <mark>вбивает вручную</mark>?', lab:'Вводят вручную', o:[['Товарные накладные'], ['Акты выполненных работ'], ['Счета-фактуры и УПД'], ['Счета на оплату'], ['Договоры']]},
  'receivables':{h:'Где видно, <mark>кто и сколько</mark> вам должен?', lab:'Долги покупателей видны', sys:true, o:[['В 1С', '1С'], ['В таблице Excel', 'Excel'], ['В Битрикс24', 'Битрикс24'], ['В МойСклад', 'МойСклад'], ['Только у бухгалтера', null]]},
  'call-analytics':{h:'Через что идут <mark>звонки отдела продаж</mark>?', lab:'Звонки идут', sys:true, o:[['Телефония с записью разговоров', 'Телефония'], ['Битрикс24', 'Битрикс24'], ['amoCRM', 'amoCRM'], ['Личные мобильные менеджеров', null], ['Записей пока нет', null]]},
  'knowledge-assistant':{h:'Где сейчас лежат <mark>регламенты и инструкции</mark>?', lab:'Регламенты лежат', sys:true, o:[['Папки на общем диске', null], ['Битрикс24', 'Битрикс24'], ['Документы Word и PDF', null], ['Внутренний сайт или вики', 'Сайт'], ['В головах старших сотрудников', null]]},
  'product-cards':{h:'На каких площадках <mark>продаёте товары</mark>?', lab:'Площадки', sys:true, o:[['Ozon', 'Маркетплейсы'], ['Wildberries', 'Маркетплейсы'], ['Яндекс Маркет', 'Маркетплейсы'], ['Мегамаркет', 'Маркетплейсы'], ['Свой интернет-магазин', 'Сайт']]},
  'demand-forecast':{h:'Где ведёте учёт <mark>продаж и остатков</mark>?', lab:'Учёт остатков', sys:true, o:[['1С', '1С'], ['МойСклад', 'МойСклад'], ['iiko', 'iiko'], ['Таблицы Excel', 'Excel'], ['На бумаге', null]]},
  'quality-vision':{h:'Что камера должна <mark>проверять на линии</mark>?', lab:'Что проверяем', o:[['Упаковку и маркировку'], ['Форму и размер'], ['Поверхность и цвет'], ['Комплектность'], ['Посторонние включения']]},
  'equipment-monitoring':{h:'Какое оборудование <mark>встаёт чаще всего</mark>?', lab:'Чаще всего встаёт', o:[['Линии и станки в цеху'], ['Холодильное оборудование'], ['Сельхозтехника'], ['Грузовики и спецтехника'], ['Котельные и насосы']]},
  'field-monitoring':{h:'Что важнее всего <mark>замечать на полях</mark>?', lab:'Замечать на полях', o:[['Болезни растений'], ['Сорняки'], ['Вредителей'], ['Всходы и густоту'], ['Переувлажнение и засуху']]}
};

const MIC = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4.5 9.5a5.5 5.5 0 0011 0M10 15v2.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
const IC = {
  cases:'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect x="3" y="3" width="9" height="12" rx="3" fill="currentColor"/><rect x="14" y="3" width="9" height="7" rx="3" fill="currentColor" opacity=".45"/><rect x="3" y="17" width="9" height="6" rx="3" fill="currentColor" opacity=".45"/><rect x="14" y="12" width="9" height="11" rx="3" fill="currentColor"/></svg>',
  list:'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 7h12M10 13h12M10 19h8"/></g><g fill="currentColor"><circle cx="5" cy="7" r="2"/><circle cx="5" cy="13" r="2"/><circle cx="5" cy="19" r="2"/></g></svg>',
  person:'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="9" r="4.5" fill="currentColor"/><path d="M4.5 22c.8-4.6 4.2-7 8.5-7s7.7 2.4 8.5 7" fill="currentColor" opacity=".45"/></svg>',
  sq:'<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.3l3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

/* состояние пути: ответы пути Не знаю (nk) живут дольше одного прохода */
Object.assign(S, {nk:{sector:null, own:'', ownInd:null, exp:null}, voice:'idle', p5pick:null, p5preset:null, p5src:null, p5text:'', p5note:'', q2:{}, q2own:{}, ask:null, askFor:null, eng:{name:'', contact:'', err:'', done:false}});
Object.assign(FOCUS, {describe:14, n1:12, n2:24, n3:36, engineer:60, scan:26, pick5:38, q2:56, loss:72, budget:88, ready:100});

resetPath = (orig => function () { orig(); Object.assign(S, {p5pick:null, p5preset:null, p5src:null, p5text:'', p5note:'', q2:{}, q2own:{}, ask:null, askFor:null}); })(resetPath);

/* ---------- отрасль ---------- */
function curSec() {
  const n = S.nk;
  if (n.sector && n.sector !== 'own') return n.sector;
  if (n.sector === 'own' && n.ownInd) { const s = secOfInd(n.ownInd); if (s) return s.id; }
  const ind = S.industry || S.brief.industry; if (ind) { const s = secOfInd(ind); if (s) return s.id; }
  return null;
}
const secIn = () => { const s = curSec(); return s ? SEC_IN[s] : 'в вашей отрасли'; };
/* выбор отрасли человеком сильнее догадки по тексту, но если текст уточняет её внутри той же сферы, берём уточнение */
function applySector() {
  const n = S.nk, b = S.brief;
  if (n.sector && n.sector !== 'own') { const s = SECTORS.find(x => x.id === n.sector); if (s && !(b.industry && s.ind.includes(b.industry))) { b.industry = s.ind.find(i => inds[i]) || null; S.auto.industry = false; } }
  else if (n.sector === 'own' && n.ownInd && !b.industry) { b.industry = n.ownInd; S.auto.industry = false; }
}

/* ---------- пять задач под запрос ---------- */
function textHits(text) {
  const src = String(text || ''), t = src.toLowerCase(); if (!t.trim()) return [];
  return D.solutions.map((s, i) => { const words = [];
    s.keywords.forEach(k => { const m = t.match(new RegExp('(^|[^a-zа-яё0-9])(' + escRe(k.trim()) + '[a-zа-яё0-9-]*)')); if (!m) return; const at = m.index + m[1].length, w = src.slice(at, at + m[2].length); if (!words.some(x => x.toLowerCase() === w.toLowerCase())) words.push(w); });
    return {id:s.id, n:words.length, words, i}; }).filter(x => x.n).sort((a, b) => b.n - a.n || a.i - b.i);
}
function secCount(sec, id) { const s = SECTORS.find(x => x.id === sec); if (!s) return 0;
  return D.cases.filter(c => c.solution === id && s.ind.includes(c.industry)).length + MARKET.filter(m => m.sector === sec && m.solution === id).length; }
function secTasks(sec) {
  const s = SECTORS.find(x => x.id === sec); if (!s) return [];
  return D.solutions.map((x, i) => ({id:x.id, i, sc:(x.industries.some(v => s.ind.includes(v)) ? 2 : x.industries.length ? -9 : 0) + secCount(sec, x.id) * 1.5}))
    .filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i).map(x => x.id);
}
function p5list() {
  const out = [], add = (id, why, kind) => { if (sols[id] && !out.some(o => o.id === id)) out.push({id, why, kind}); }, sec = curSec();
  if (S.p5preset) add(S.p5preset, S.p5src === 'case' ? 'Задача из кейса, который вы смотрели' : 'Вы выбрали эту задачу на главной', S.p5src);
  textHits(S.form.words).forEach(h => add(h.id, 'В описании: ' + h.words.slice(0, 3).join(', '), 'text'));
  if (sec) secTasks(sec).forEach(id => { const n = secCount(sec, id); add(id, n ? `${n} ${plural(n, 'проект', 'проекта', 'проектов')} ${SEC_IN[sec]} в базе` : 'Подходит ' + SEC_IN[sec], 'sector'); });
  [...PAIN_TOP, ...D.solutions.map(s => s.id)].forEach(id => { const n = casesOf(id).length; add(id, n ? `${n} ${plural(n, 'проект', 'проекта', 'проектов')} в базе прототипа` : 'Типовая задача', 'common'); });
  const list = out.slice(0, 5);
  if (S.task && sols[S.task] && !list.some(o => o.id === S.task)) list[4] = {id:S.task, why:'Ваш прошлый выбор', kind:'prev'};
  return list;
}
const BEST = {text:'Выбрал сервис по вашему описанию', case:'Из кейса, который вы смотрели', quick:'Вы выбрали на главной', prev:'Ваш выбор'};
const bestLabel = o => BEST[o.kind] || (o.kind === 'sector' ? 'Чаще всего внедряют ' + secIn() : 'Больше всего проектов в базе прототипа');

/* ---------- разбор: сканирование ---------- */
function photoOf(id, sector) { if (PHOTOS[id]) return PHOTOS[id]; const k = Object.keys(PHOTOS).find(x => x.indexOf(sector + '-') === 0); return k ? PHOTOS[k] : null; }
function scanItems() {
  const hit = textHits(S.form.words), task = S.task || (hit[0] && hit[0].id), sec = curSec(), s = SECTORS.find(x => x.id === sec), ind = S.brief.industry;
  const demo = wallCases().map(c => ({c, kind:'demo', rel:(c.solution === task ? 2 : 0) + ((s && s.ind.includes(c.industry)) || c.industry === ind ? 1 : 0)}));
  const mk = MARKET.map(m => ({c:m, kind:'mk', rel:(m.solution === task ? 2 : 0) + (m.sector === sec ? 1 : 0)}));
  const all = [], a = demo.slice(), b = mk.slice(); while (a.length || b.length) { if (a.length) all.push(a.shift()); if (b.length) all.push(b.shift()); }
  return all.map((x, i) => Object.assign(x, {i})).sort((x, y) => y.rel - x.rel || x.i - y.i);
}
function miniCard(x) {
  if (x.kind === 'demo') { const c = x.c; return `<div class="mini"><div class="h"><span class="sw ${COLORS[c.solution][0]}">${ART[c.solution]()}</span><span>${esc(c.client)}</span></div><div class="m">${esc(sols[c.solution].short)}</div><div class="f">${num(c.base)} → ${num(c.fact)} <small>${esc(c.unit)}</small></div><span class="src">проект исполнителя, демо</span></div>`; }
  const m = x.c, ph = photoOf(m.id, m.sector), art = m.solution && ART[m.solution];
  const sw = ph ? `<span class="sw ph" style="background-image:url(${ph})"></span>` : art ? `<span class="sw ${COLORS[m.solution][0]}">${ART[m.solution]()}</span>` : `<span class="sw c-ink sec-g">${esc((SEC_SHORT[m.sector] || '?').charAt(0))}</span>`;
  return `<div class="mini mk"><div class="h">${sw}<span>${esc(m.company)}</span></div><div class="m">${esc(m.task)}</div><div class="f">${m.metric ? `${esc(m.metric.value)} <small>${esc(m.metric.label)}</small>` : `${esc(m.year || '')} <small>год публикации</small>`}</div><span class="src">открытый кейс рынка</span></div>`;
}
V.scan = () => { const cs = scanItems(), k = Math.ceil(cs.length / 3), row = (list, cls) => `<div class="row-run ${cls}">${[...list, ...list].map(miniCard).join('')}</div>`;
  return `
  <div class="scan-head"><span class="spin" aria-hidden="true"></span><h1 id="scan-text" aria-live="polite">${S.task ? 'Смотрим, кто уже решал похожее' : 'Читаем ваше описание'}</h1></div>
  <p class="scan-sub" id="scan-sub">${S.form.words.trim() ? esc(S.form.words.trim().slice(0, 140)) + (S.form.words.trim().length > 140 ? '...' : '') : ''}</p>
  <div class="rows" aria-hidden="true"><span class="beam"></span>${row(cs.slice(0, k), '')}${row(cs.slice(k, 2 * k), 'rev')}${row(cs.slice(2 * k), 'slow')}</div>
  <p class="scan-note">Первыми идут кейсы вашей задачи и отрасли. Открытые кейсы рынка взяты из публикаций, проекты исполнителей демонстрационные. В настоящем сервисе описание разбирает языковая модель, в прототипе поиск идёт по ключевым словам.</p>`; };
function startScan() {
  go('scan');
  const hit = textHits(S.form.words);
  const steps = S.task && !S.form.words.trim() ? ['Смотрим, кто уже решал похожее', 'Сверяем результаты и цены']
    : ['Читаем ваше описание', hit.length ? 'Нашли в тексте: ' + hit.slice(0, 2).map(h => h.words[0]).join(', ') : 'Ищем задачу среди одиннадцати типовых', 'Подбираем пять задач под ваш запрос'];
  let i = 0; const total = calm ? 900 : 2800, tick = () => { i++; const el = document.getElementById('scan-text');
    if (i < steps.length) { if (el) el.textContent = steps[i]; S.scanT = setTimeout(tick, total / steps.length); } else afterScan(); };
  S.scanT = setTimeout(tick, total / steps.length);
}
function afterScan() {
  S.scanT = null; S.scanned = true; applySector();
  const list = p5list(); if (!S.p5pick || S.p5pick === 'own' || !list.some(o => o.id === S.p5pick)) S.p5pick = list[0].id;
  swap('pick5');
}

/* ---------- экран описания ---------- */
let REC = null;
function voiceStop() { if (REC) { try { REC.abort(); } catch (e) {} REC = null; } if (S.voice === 'rec') S.voice = 'idle'; }
function voiceUi() { const b = document.getElementById('vbtn'); if (!b) return render();
  b.setAttribute('aria-pressed', S.voice === 'rec'); b.classList.toggle('rec', S.voice === 'rec'); b.querySelector('span').textContent = S.voice === 'rec' ? 'Идёт запись. Остановить' : 'Надиктовать';
  const n = document.getElementById('vnote'); if (n) { n.textContent = voiceNote(); n.hidden = !voiceNote(); } }
const voiceNote = () => S.voice === 'off' ? 'Голосовой ввод работает в Chrome с доступом к микрофону. Здесь его нет: наберите текст в поле.'
  : S.voice === 'denied' ? 'Доступ к микрофону закрыт. Голос работает в Chrome с доступом к микрофону, а пока наберите текст в поле.'
  : S.voice === 'rec' ? 'Говорите: текст допишется в поле. Нажмите ещё раз, чтобы остановить.' : '';
A.voice = async () => {
  if (S.voice === 'rec') { if (REC) { try { REC.stop(); } catch (e) {} } S.voice = 'idle'; return voiceUi(); }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) { S.voice = 'off'; return voiceUi(); }
  /* без микрофона распознавание молчит, не сообщая об ошибке: проверяем устройство заранее */
  try { if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) { const ds = await navigator.mediaDevices.enumerateDevices(); if (!ds.some(d => d.kind === 'audioinput')) { S.voice = 'off'; return voiceUi(); } } } catch (e) {}
  if (S.view !== 'describe') return;
  let r; try { r = new R(); } catch (e) { S.voice = 'off'; return voiceUi(); }
  r.lang = 'ru-RU'; r.interimResults = true; r.continuous = true;
  const base = S.form.words.replace(/\s+$/, ''), sep = base ? ' ' : '';
  r.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; const v = (base + sep + t.trim()).slice(0, 1000);
    S.form.words = v; const el = document.getElementById('desc'); if (el) el.value = v; const c = document.getElementById('desc-n'); if (c) c.textContent = v.length + '/1000'; };
  r.onerror = e => { REC = null; S.voice = e && e.error === 'not-allowed' ? 'denied' : e && e.error === 'no-speech' || e && e.error === 'aborted' ? 'idle' : 'off'; if (S.view === 'describe') voiceUi(); };
  r.onend = () => { REC = null; if (S.voice === 'rec') { S.voice = 'idle'; if (S.view === 'describe') voiceUi(); } };
  try { r.start(); REC = r; S.voice = 'rec'; } catch (e) { S.voice = 'off'; }
  voiceUi();
};
render = (orig => function (top) { if (S.view !== 'describe' && REC) voiceStop(); orig(top); })(render);

V.describe = () => { const sec = S.nk.sector; return `
  <div class="q-grid"><div class="q-main">
    <h1>Опишите <mark>задачу</mark> своими словами</h1>
    <p class="lead">Две-три фразы о том, что сейчас делают вручную. Сервис сам найдёт похожие задачи и тех, кто их уже решал.</p>
    <form data-f="describe" novalidate>
      <div class="q-body big-area">
        <label class="sr" for="desc">Описание задачи</label>
        <div class="area-wrap">
          <textarea id="desc" data-bind="form.words" data-count="desc-n" maxlength="1000" placeholder="Например: заявки приходят в WhatsApp и на сайт, двое менеджеров не успевают отвечать вечером, часть клиентов уходит"${S.err ? ' aria-invalid="true" aria-describedby="desc-err"' : ''}>${esc(S.form.words)}</textarea>
          <div class="area-bar"><button type="button" class="vbtn${S.voice === 'rec' ? ' rec' : ''}" id="vbtn" data-a="voice" aria-pressed="${S.voice === 'rec'}">${MIC}<span>${S.voice === 'rec' ? 'Идёт запись. Остановить' : 'Надиктовать'}</span></button><span class="cnt" id="desc-n">${S.form.words.length}/1000</span></div>
        </div>
        <p class="vnote" id="vnote" role="status"${voiceNote() ? '' : ' hidden'}>${voiceNote()}</p>
        ${errLine('desc-err')}
      </div>
      <div class="sec-pick"><p class="sec-cap" id="sec-cap">Отрасль <span>необязательно, иначе возьмём из текста</span></p>
        <div class="chips" role="group" aria-labelledby="sec-cap">${SECTORS.map(s => `<button type="button" class="chip" data-a="dSec" data-id="${s.id}" aria-pressed="${sec === s.id}">${SEC_SHORT[s.id]}</button>`).join('')}</div></div>
      <div class="q-actions"><button class="link" type="button" data-a="p5direct">Выбрать из частых задач</button><span class="grow"></span><button class="btn primary" type="submit">Дальше</button></div>
    </form>
  </div>
  <aside class="tip"><p class="k">Подсказка</p><h2>Пишите как сотруднику</h2><p>Полезнее всего четыре вещи. Можно не все сразу: остальное спросим коротко.</p>
    <ul class="tip-list"><li><b>Что делают вручную</b><span>Отвечают на заявки, переносят заказы, вбивают накладные</span></li><li><b>Сколько людей занято</b><span>Двое менеджеров, бухгалтер, весь отдел</span></li><li><b>Что вы теряете</b><span>Клиентов, часы, деньги на штрафах</span></li><li><b>В каких программах работаете</b><span>1С, Битрикс24, WhatsApp, Excel</span></li></ul></aside></div>`; };
A.dSec = d => { S.nk.sector = S.nk.sector === d.id ? null : d.id; render(); };
A.p5direct = () => { S.p5preset = null; S.p5src = null; S.p5pick = null; applySector(); if (S.form.words.trim()) { S.brief.comment = S.form.words.trim(); extract(S.form.words); applySector(); } const l = p5list(); S.p5pick = l[0].id; go('pick5'); };
F.describe = () => { const t = S.form.words.trim();
  if (t.length < 10) { S.err = 'Напишите хотя бы пару слов: что сейчас делают вручную.'; render(); focusId('desc'); return; }
  voiceStop(); S.err = ''; S.task = S.seen ? S.task : null; S.p5preset = null; S.p5src = null; S.p5pick = null; S.brief.comment = t; extract(t); applySector(); startScan(); };
F.search = () => { const t = S.phrase.trim();
  if (!t) { S.err = 'Напишите пару слов о задаче или нажмите Не знаю, с чего начать.'; render(); focusId('find'); return; }
  resetPath(); S.via = 'K'; S.form.words = t; S.brief.comment = t; extract(t); applySector(); startScan(); };
A.quick = d => { resetPath(); S.via = 'Q'; S.task = d.id; S.p5preset = d.id; S.p5src = 'quick'; S.p5pick = d.id; startScan(); };

/* ---------- пять карточек ---------- */
const joinText = (a, t) => { a = a.trim(); t = t.trim(); if (!a) return t; return a.replace(/[.!?]?$/, '. ') + t.charAt(0).toUpperCase() + t.slice(1); };
function p5row(o, i, best) {
  const on = S.p5pick === o.id, s = sols[o.id];
  return `<label class="opt-row p5${i === 0 ? ' best' : ''}"><input type="radio" name="p5" value="${o.id}" data-c="p5" data-id="${o.id}"${on ? ' checked' : ''}>
    <span class="sw ${COLORS[o.id][0]}" aria-hidden="true">${ART[o.id]()}</span>
    <span class="t">${i === 0 ? `<em class="badge">${esc(best)}</em>` : ''}${esc(s.title)}<small>${esc(PAIN[o.id] || s.pain)}. <span class="why">${esc(o.why)}</span></small></span><i class="dot"></i></label>`;
}
V.pick5 = () => { const list = p5list(), own = S.p5pick === 'own', words = S.form.words.trim(), sec = curSec();
  const lead = list[0].kind === 'text' ? 'Подобрали пять задач по вашему описанию. Первую сервис отметил сам: поменяйте, если промахнулся.'
    : list[0].kind === 'case' ? 'Первая задача взята из кейса. Рядом четыре похожие: отметьте ту, что ближе.'
    : list[0].kind === 'quick' ? 'Задача, с которой вы пришли, уже отмечена. Рядом четыре соседние.'
    : sec ? 'Пять задач, которые чаще всего решают ' + SEC_IN[sec] + '. Отметьте ту, что ближе.' : 'Пять самых частых задач в базе. Отметьте ту, что ближе.';
  return `
  <div class="q-grid"><div class="q-main">
    <h1>Что из этого <mark>ближе всего</mark> к вашей задаче?</h1>
    <p class="lead">${lead}</p>
    ${S.p5note ? `<p class="okline" role="status">${esc(S.p5note)}</p>` : ''}
    <div class="q-body" role="radiogroup" aria-label="Задачи">
      ${list.map((o, i) => p5row(o, i, bestLabel(o))).join('')}
      <label class="opt-row own"><input type="radio" name="p5" value="own" data-c="p5" data-id="own"${own ? ' checked' : ''}><span class="t">Опишу точнее своими словами</span><span class="plus">${ICON.plus}</span></label>
      ${own ? `<div class="own-box"><label class="sr" for="p5-text">Уточнение задачи</label><textarea id="p5-text" data-bind="p5text" rows="3" placeholder="Например: заказы приходят в WhatsApp фотографиями, менеджер переписывает их в 1С"${S.err ? ' aria-invalid="true" aria-describedby="p5-err"' : ''}>${esc(S.p5text)}</textarea>
        <div class="own-acts"><button type="button" class="btn sm" data-a="p5recalc">Пересчитать варианты</button><span>Enter пересчитает, текст допишем к описанию</span></div>${errLine('p5-err')}</div>` : ''}
    </div>
    ${nextBtn('p5next', own ? 'Дальше с моим текстом' : 'Дальше', !S.p5pick)}
  </div>
  <aside class="tip">${words ? `<p class="k">Ваше описание</p><blockquote class="said">${hlText(words, textHits(words).flatMap(h => h.words), 'по этим словам искали задачу')}</blockquote><p>Подсвечены слова, по которым сервис искал задачу. В настоящем сервисе текст разбирает языковая модель, в прототипе поиск идёт по ключевым словам.</p>`
    : `<p class="k">Как подобрали</p><h2>${sec ? 'По вашей отрасли' : 'По базе проектов'}</h2><p>${sec ? 'Смотрим, какие задачи чаще всего решают ' + SEC_IN[sec] + ': в открытых кейсах рынка и в проектах исполнителей.' : 'Смотрим, какие задачи чаще всего встречаются в проектах исполнителей.'} Если ни одна не подходит, опишите свою: варианты пересчитаются.</p>`}</aside></div>`; };
C.p5 = el => { S.p5pick = el.value; S.err = ''; render(); if (el.value === 'own') focusId('p5-text'); };
A.p5recalc = () => { const t = S.p5text.trim();
  if (t.length < 3) { S.err = 'Напишите пару слов о задаче, и варианты пересчитаются.'; render(); focusId('p5-text'); return; }
  S.err = ''; S.form.words = joinText(S.form.words, t); S.brief.comment = S.form.words; S.p5text = ''; S.p5preset = null; extract(S.form.words); applySector();
  const l = p5list(); S.p5pick = l[0].id; S.p5note = l[0].kind === 'text' ? 'Пересчитали с вашими словами. Первую задачу сервис выбрал по обновлённому описанию.' : 'Пересчитали, но задачу в ваших словах не узнали. Выберите ближайшую или уточните ещё.'; render(); focusId('next'); };
A.p5next = () => { let v = S.p5pick; if (!v) return;
  if (v === 'own') { if (S.p5text.trim().length >= 3) { const t = S.p5text.trim(); S.form.words = joinText(S.form.words, t); S.brief.comment = S.form.words; S.p5text = ''; extract(S.form.words); applySector(); }
    else if (!S.form.words.trim()) { S.err = 'Напишите пару слов о задаче или выберите вариант выше.'; render(); focusId('p5-text'); return; }
    v = p5list()[0].id; }
  const l = p5list(), changed = S.task !== v; S.err = ''; S.p5note = '';
  S.guessed = l[0].id === v && l[0].kind === 'text'; S.task = v; S.p5pick = v;
  if (changed) { S.picks = null; if (S.caseId && D.cases.find(c => c.id === S.caseId).solution !== v) S.caseId = null; }
  if (S.seen) { if (changed) { fixPicks(); swap('q2'); } else backToReady(); return; }
  go('q2'); };
A.changeTask = () => { S.p5pick = S.task; S.err = ''; S.p5note = ''; go('pick5'); };

/* ---------- второй вопрос: под выбранную задачу ---------- */
function q2ask() { if (S.askFor !== S.task) { const b = S.brief; S.ask = {ind:!(S.industry || b.industry) && !(S.nk.sector === 'own' && S.nk.own.trim()), city:!b.city.trim(), sys:!Q2[S.task].sys && !b.systems.length}; S.askFor = S.task; } return S.ask; }
V.q2 = () => { const q = Q2[S.task], a = S.q2[S.task] || [], ownOn = S.q2own[S.task] != null, ask = q2ask(), b = S.brief, s = sols[S.task], sec = curSec();
  const proof = MARKET.filter(m => m.solution === S.task).sort((x, y) => (y.sector === sec) - (x.sector === sec))[0];
  return `
  <div class="q-grid"><div class="q-main">
    ${taskPre()}
    <h1>${q.h}</h1>
    <p class="lead">Можно отметить несколько. Ответ уйдёт в бриф, и исполнитель не станет переспрашивать.</p>
    <div class="q-body" role="group" aria-label="${esc(q.lab)}">
      ${q.o.map(o => `<label class="opt-row chk"><input type="checkbox" data-c="q2" data-id="${esc(o[0])}"${a.includes(o[0]) ? ' checked' : ''}><span class="t">${esc(o[0])}</span><i class="box">${IC.sq}</i></label>`).join('')}
      <label class="opt-row own"><input type="checkbox" data-c="q2own" data-id="own"${ownOn ? ' checked' : ''}><span class="t">Свой вариант</span><span class="plus">${ICON.plus}</span></label>
      ${ownOn ? `<div class="own-field"><label class="sr" for="own-input">Свой вариант</label><input id="own-input" type="text" data-bind="q2own.${S.task}" value="${esc(S.q2own[S.task])}" placeholder="Напишите коротко" autocomplete="off"></div>` : ''}
    </div>
    ${ask.sys ? `<div class="q-extra"><p class="sec-cap" id="sys-cap">В каких программах работаете <span>необязательно</span></p><div class="chips" role="group" aria-labelledby="sys-cap">${[...s.systems, 'Excel', '1С'].filter((x, i, l) => l.indexOf(x) === i).map(l => `<button type="button" class="chip" data-a="q2Sys" data-i="${esc(l)}" aria-pressed="${b.systems.includes(l)}">${esc(l)}</button>`).join('')}</div></div>` : ''}
    ${ask.ind ? `<div class="q-extra"><p class="sec-cap" id="ind-cap">Ваша отрасль <span>нужна исполнителю, чтобы понять специфику</span></p><div class="chips" role="group" aria-labelledby="ind-cap">${SECTORS.map(x => `<button type="button" class="chip" data-a="q2Sec" data-id="${x.id}" aria-pressed="${sec === x.id}">${SEC_SHORT[x.id]}</button>`).join('')}</div></div>` : ''}
    ${ask.city ? `<div class="q-extra"><label class="sec-cap" for="q2-city">Город или район <span>если пусто, укажем Краснодарский край</span></label><input id="q2-city" type="text" data-bind="brief.city" value="${esc(b.city)}" placeholder="Например: Краснодар" autocomplete="off"></div>` : ''}
    ${errLine('q2-err')}
    ${nextBtn('q2next', 'Дальше')}
  </div>
  <aside class="tip"><p class="k">Зачем спрашиваем</p><h2>Цена зависит от подробностей</h2><p>${esc(s.title)}: работа стоит ${range(s.price.min, s.price.max)}. Где окажется ваша цена, зависит от того, что подключать и сколько каналов охватить.</p>
    ${proof ? `<div class="proof-card"><p class="pk">Так уже сделали</p><b>${esc(proof.company)}${proof.place ? `, ${esc(proof.place)}` : ''}</b>${proof.metric ? `<p class="pv">${esc(proof.metric.value)} <small>${esc(proof.metric.label)}</small></p>` : ''}<p class="ps">${esc(proof.what)}</p><p class="pz">Открытый кейс рынка, источник: ${esc(proof.source_name)}${proof.year ? ', ' + proof.year : ''}</p></div>` : ''}</aside></div>`; };
C.q2 = el => { const t = S.task, a = S.q2[t] = S.q2[t] || [], v = el.dataset.id, i = a.indexOf(v); if (el.checked && i < 0) a.push(v); else if (!el.checked && i >= 0) a.splice(i, 1); S.err = ''; render(); };
C.q2own = el => { if (el.checked) S.q2own[S.task] = S.q2own[S.task] || ''; else delete S.q2own[S.task]; S.err = ''; render(); if (el.checked) focusId('own-input'); };
A.q2Sys = d => { const a = S.brief.systems, i = a.indexOf(d.i); if (i >= 0) a.splice(i, 1); else a.push(d.i); S.auto.systems = false; render(); };
A.q2Sec = d => { const s = SECTORS.find(x => x.id === d.id); S.nk.sector = d.id; S.brief.industry = s.ind.find(i => inds[i]); S.auto.industry = false; S.err = ''; render(); };
function detailsText(task) { task = task || S.task; const q = Q2[task], a = (S.q2[task] || []).map(lowSmart), own = (S.q2own[task] || '').trim(); if (own) a.push(own); return a.length ? q.lab + ': ' + a.join(', ') : null; }
function composeComment() { const parts = [];
  if (S.nk.exp) parts.push(EXP[S.nk.exp].b.charAt(0).toUpperCase() + EXP[S.nk.exp].b.slice(1) + '.');
  parts.push('Хотим начать с задачи: ' + low(sols[S.task].title) + '.');
  const d = detailsText(); if (d) parts.push(d + '.');
  return parts.join(' '); }
A.q2next = () => { const q = Q2[S.task], a = S.q2[S.task] || [], own = (S.q2own[S.task] || '').trim(), b = S.brief;
  if (!a.length && !own) { S.err = S.q2own[S.task] != null ? 'Впишите свой вариант или отметьте один из списка.' : 'Отметьте хотя бы один вариант или впишите свой.'; render(); focusId(S.q2own[S.task] != null ? 'own-input' : 'next'); return; }
  if (S.ask && S.ask.ind && !(S.industry || b.industry)) { S.err = 'Выберите отрасль: так исполнитель поймёт специфику.'; render(); const el = document.querySelector('[data-a="q2Sec"]'); if (el) el.focus(); return; }
  S.err = '';
  if (q.sys) { const add = a.map(l => (q.o.find(o => o[0] === l) || [])[1]).filter(Boolean); if (add.length) { add.forEach(x => { if (!b.systems.includes(x)) b.systems.push(x); }); S.auto.systems = false; } }
  if (!b.city.trim()) { b.city = 'Краснодарский край'; S.auto.city = 'def'; }
  if (!b.comment.trim() || S.auto.comment) { b.comment = composeComment(); S.auto.comment = true; }
  if (S.seen) return backToReady();
  go('loss'); };
document.addEventListener('input', e => { const id = e.target.id; if ((S.err && ['desc', 'p5-text', 'own-input'].includes(id)) || (S.eng.err && /^eng-/.test(id))) { S.err = ''; S.eng.err = ''; const el = document.querySelector('#app .err[role=alert]'); if (el) el.remove(); e.target.removeAttribute('aria-invalid'); } });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  if (e.target.id === 'p5-text') { e.preventDefault(); A.p5recalc(); }
  else if (e.target.id === 'q2-city') { e.preventDefault(); const b = document.getElementById('next'); if (b) b.click(); }
});

/* ---------- бюджет и срок запуска на одном экране ---------- */
V.budget = () => { const b = S.budget, s = sols[S.task], cs = casesOf(S.task).filter(c => c.outcome !== 'missed').slice(0, 3); if (S.brief.deadline == null) S.brief.deadline = 1; return `
  <div class="q-grid"><div class="q-main">
    ${taskPre()}
    <h1>Какой <mark>бюджет</mark> готовы обсуждать?</h1>
    <p class="lead">Сумма за всю работу целиком, разовый платёж.</p>
    <div class="q-body" role="radiogroup" aria-label="Бюджет">
      <div class="bud">
        ${optRow('bmode', 'range', b.mode, 'Есть сумма')}
        ${b.mode === 'range' ? `<div class="bud-in">
          <div class="bud-val"><b id="bud-out">${budgetText()}</b><span>за всю работу</span></div>
          <p class="bud-cap">Столбики показывают, сколько стоили проекты в базе</p>
          <div class="hist" id="hist" aria-hidden="true">${budgetBars()}</div>
          <div class="range"><div class="track"></div><div class="fill" id="bud-fill" style="left:${b.lo}%;width:${b.hi - b.lo}%"></div>
            <input type="range" min="0" max="100" step="1" value="${b.lo}" id="bud-lo" data-r="lo" aria-label="Бюджет от" aria-valuetext="${short(pos2rub(b.lo))}">
            <input type="range" min="0" max="100" step="1" value="${b.hi}" id="bud-hi" data-r="hi" aria-label="Бюджет до" aria-valuetext="${short(pos2rub(b.hi))}"></div>
          <div class="bud-scale"><span>${short(BMIN)}</span><span>${short(BMAX)}</span></div>
        </div>` : ''}
      </div>
      ${optRow('bmode', 'none', b.mode, 'Пока не знаю', 'Исполнители сами назовут цену')}
      ${ownRow('bmode', b.mode, 'Напишу своими словами')}
      ${b.mode === 'own' ? `<div class="own-field"><label class="sr" for="own-input">Бюджет своими словами</label><input id="own-input" type="text" data-bind="budget.own" value="${esc(b.own)}" placeholder="Например: до 300 тысяч, если окупится за полгода"></div>` : ''}
      ${errLine('own-err')}
    </div>
    <div class="q-extra"><p class="sec-cap" id="dl-cap">Когда запускать</p><div class="chips" role="radiogroup" aria-labelledby="dl-cap">${DEADLINE.map((l, i) => `<button type="button" class="chip" role="radio" data-a="setDl" data-i="${i}" aria-checked="${S.brief.deadline === i}" aria-pressed="${S.brief.deadline === i}">${l}</button>`).join('')}</div></div>
    ${nextBtn('budgetNext', 'Собрать бриф', b.mode === null)}
  </div>
  <aside class="tip"><p class="k">Для ориентира</p><h2>Во что обходятся такие работы</h2><p>${esc(s.title)}: по каталогу ${range(s.price.min, s.price.max)}, срок ${weeksRange(s)}.</p>
    ${cs.length ? `<ul class="tip-list">${cs.map(c => `<li><div class="sum"><b>${esc(c.client)}</b><b>${rub(c.sum)}</b></div><span>${c.days} ${plural(c.days, 'день', 'дня', 'дней')}, ${OUT[c.outcome]}</span></li>`).join('')}</ul>` : ''}
    <p>Окупаемость считаем по цене исполнителя, поэтому здесь можно ошибиться. Проекты в списке демонстрационные.</p></aside></div>`; };

/* ---------- бриф ---------- */
function hlText(text, words, title) {
  const t = String(text || ''), ranges = [];
  (words || []).forEach(w => { if (!w) return; const re = w instanceof RegExp ? new RegExp(w.source, 'gi') : new RegExp(escRe(w), 'gi'); let m;
    while ((m = re.exec(t))) { if (!m[0]) { re.lastIndex++; continue; } let e = m.index + m[0].length; while (e < t.length && /[a-zа-яё0-9-]/i.test(t[e])) e++; ranges.push([m.index, e, w.title || title]); } });
  ranges.sort((a, b) => a[0] - b[0]); let out = '', at = 0;
  ranges.forEach(r => { if (r[0] < at) return; out += esc(t.slice(at, r[0])) + `<mark class="hl" title="${esc(r[2])}">${esc(t.slice(r[0], r[1]))}</mark>`; at = r[1]; });
  return out + esc(t.slice(at));
}
function commentHl() { const b = S.brief, w = [];
  if (S.auto.industry === true && b.industry) { const x = IND_WORDS.find(i => i[0] === b.industry); if (x) w.push(Object.assign(new RegExp(x[1].source, 'i'), {title:'отсюда сервис взял отрасль'})); }
  if (S.auto.city === true) { const x = CITY_WORDS.find(i => i[0] === b.city); if (x) w.push(Object.assign(new RegExp(x[1].source, 'i'), {title:'отсюда сервис взял город'})); }
  SYS_WORDS.filter(x => b.systems.includes(x[0]) && x[1].test(b.comment)).forEach(x => w.push(Object.assign(new RegExp(x[1].source, 'i'), {title:'отсюда сервис взял программы'})));
  return w; }
const AUTO_T = {true:'сервис взял из вашего описания', case:'сервис взял из кейса', def:'по умолчанию, можно уточнить', ans:'сервис собрал из ваших ответов'};
function briefFields() {
  const s = sols[S.task], b = S.brief, ind = S.industry || b.industry, own = S.nk.sector === 'own' && S.nk.own.trim();
  return [
    {k:'task', l:'Задача', v:s.title, auto:S.guessed},
    {k:'details', l:'Подробности задачи', v:detailsText()},
    {k:'loss', l:'Потери в месяц', v:S.loss != null ? (LOSS[S.lossPick] ? low(LOSS[S.lossPick].l) + ', в расчёте берём ' + rub(S.loss) : rub(S.loss)) : S.loss === null ? 'не назвали, прогноз без рублей' : null},
    {k:'budget', l:'Бюджет', v:budgetText() || (S.budget.mode === 'none' ? 'пока не знаю, цену назовут исполнители' : null)},
    {k:'deadline', l:'Когда запускать', v:b.deadline != null ? DEADLINE[b.deadline] : null},
    {k:'industry', l:'Отрасль', v:ind ? inds[ind].name : own || null, auto:S.auto.industry},
    {k:'city', l:'Город или район', v:b.city.trim() || null, auto:S.auto.city},
    {k:'systems', l:'Программы в работе', v:b.systems.length ? b.systems.join(', ') : null, auto:S.auto.systems},
    S.nk.exp ? {k:'exp', l:'Опыт автоматизации', v:EXP[S.nk.exp].b.charAt(0).toUpperCase() + EXP[S.nk.exp].b.slice(1)} : null,
    {k:'comment', l:'Своими словами', v:(b.comment || '').trim() || null, auto:S.auto.comment ? 'ans' : false}
  ].filter(Boolean);
}
function editor2(k) {
  if (k === 'exp') return `<div class="ed"><div class="chips" role="group" aria-label="Опыт автоматизации">${Object.keys(EXP).map(x => `<button class="chip" data-a="setExp" data-id="${x}" aria-pressed="${S.nk.exp === x}">${esc(EXP[x].b.charAt(0).toUpperCase() + EXP[x].b.slice(1))}</button>`).join('')}</div></div>`;
  if (k === 'systems') { const s = sols[S.task]; return `<div class="ed"><div class="chips" role="group" aria-label="Программы в работе">${[...s.systems, ...S.brief.systems, 'Excel', 'Другое'].filter((x, i, a) => a.indexOf(x) === i).map(l => `<button class="chip" data-a="tglSys" data-i="${esc(l)}" aria-pressed="${S.brief.systems.includes(l)}">${esc(l)}</button>`).join('')}</div><button class="btn sm primary" data-a="editDone" style="align-self:flex-start">Готово</button></div>`; }
  return editor(k);
}
A.setExp = d => { S.nk.exp = d.id; S.edit = null; render(); };
A.edit = (orig => d => { S.err = ''; if (d.k === 'details') return go('q2'); if (d.k === 'loss') return go('loss'); if (d.k === 'comment') S.auto.comment = false; return orig(d); })(A.edit);
A.lossInline = () => { S.err = ''; S.lossDraft = ''; S.edit = 'lossF'; render(); focusId('ed-in'); };
A.setInd = (orig => d => { orig(d); const s = secOfInd(d.id); if (s && S.nk.sector !== 'own') S.nk.sector = s.id; })(A.setInd);
function forecast() { const s = sols[S.task], c = calc(S.task, S.loss), sh = s.share, pct = sh.min === sh.max ? sh.min + '%' : sh.min + '-' + sh.max + '%';
  const proj = `${sh.n} ${plural(sh.n, 'подтверждённому проекту', 'подтверждённым проектам', 'подтверждённым проектам')}`, few = sh.n === 1 ? '<p class="warn-line">Проект в базе пока один, поэтому точность оценки низкая.</p>' : '';
  const mo = v => v > 36 ? 'дольше 3 лет' : num(v) + ' мес.';
  return `<section class="pan" aria-label="Прогноз"><h2>Прогноз</h2>
    ${c.loss != null ? `
      <div><p class="k">Внедрение может вернуть</p><p class="v">${c.ret[0] === c.ret[1] ? 'около ' : ''}${range(c.ret[0], c.ret[1])} <small>в месяц</small></p></div>
      <details class="calc-how" open><summary>Как посчитано</summary>
        <ol><li><span>Потери</span><p>${LOSS[S.lossPick] ? `вы указали ${low(LOSS[S.lossPick].l)}, берём середину: <b>${rub(c.loss)}</b> в месяц` : `вы назвали <b>${rub(c.loss)}</b> в месяц`}.</p></li>
          <li><span>Доля</span><p>по ${proj} этого типа ${low(s.metric)} улучшался на ${pct}, в той же доле уходят потери: ${rub(c.loss)} × ${sh.min}% ≈ <b>${rub(c.ret[0])}</b>${sh.min !== sh.max ? `, × ${sh.max}% ≈ <b>${rub(c.ret[1])}</b>` : ''} в месяц.</p></li>
          <li><span>Окупаемость</span><p>цену работ делим на возврат: ${rub(s.price.min)} : ${rub(c.ret[1])} ≈ <b>${mo(c.pay[0])}</b>, ${rub(s.price.max)} : ${rub(c.ret[0])} ≈ <b>${mo(c.pay[1]).replace(/\.$/, '')}</b>.</p></li></ol>
        ${few}</details>
      <hr>
      <div class="two"><div><p class="k">Окупится за</p><b>${monthsText(c.pay[0], c.pay[1])}</b></div><div><p class="k">Срок работ</p><b>${weeksRange(s)}</b></div></div>
      <div class="two stack-m"><div><p class="k">Работа стоит</p><b>${rangeShort(s.price.min, s.price.max)}</b></div><div><p class="k">Потери в расчёте</p><b>${LOSS[S.lossPick] ? 'около ' : ''}${rub(c.loss)}</b></div></div>
      <hr>
      <p class="base">Это оценка сверху: считаем, что потери уходят в той же доле, что и показатель. Свою цену и цель назовёт исполнитель.</p>`
    : `
      <div><p class="k">Что обычно меняется</p><p class="v">на ${pct}</p><p class="base">${esc(s.metric)}</p></div>
      <details class="calc-how" open><summary>Как посчитано</summary>
        <ol><li><span>Доля</span><p>по ${proj} этого типа ${low(s.metric)} улучшался на <b>${pct}</b>.</p></li>
          <li><span>Рубли</span><p>не считаем: вы не назвали потери, а выдумывать цифру за вас мы не станем.</p></li></ol>${few}</details>
      <hr>
      <div class="two stack-m"><div><p class="k">Работа стоит</p><b>${rangeShort(s.price.min, s.price.max)}</b></div><div><p class="k">Срок работ</p><b>${weeksRange(s)}</b></div></div>
      ${S.edit === 'lossF' ? editor('loss') : `<button class="btn sm" data-a="lossInline" style="align-self:flex-start">Назвать потери и посчитать</button>`}`}
    <p class="base">Цены и доли взяты из демонстрационной базы прототипа.</p></section>`; }
const passLine = '<span class="pass">' + IC.sq + 'Прошёл отбор Маршрута (демонстрационные данные)</span>';
V.ready = () => { const fs = briefFields(), N = fs.length, n = fs.filter(f => f.v).length, all = market(), done = all.filter(p => casesOf(S.task, p.id).length), top = (done.length ? done : all).slice(0, MAXP), C0 = 138.23;
  const word = n === N ? 'Бриф заполнен целиком' : `Бриф заполнен на ${n} из ${N}`;
  const hint = n === N ? 'Исполнителю не придётся ничего переспрашивать.' : 'Чем полнее бриф, тем точнее цена в ответе.';
  const hl = commentHl();
  return `
  <div class="ready-head"><h1>Бриф готов. Осталось <mark>выбрать исполнителей</mark></h1>
    <ol class="stepper" aria-label="Шаги"><li class="done"><span class="c">${ICON.check}</span><div><b>Описали задачу</b><span>Ответы собраны в бриф</span></div></li><li class="now" aria-current="step"><span class="c">2</span><div><b>Проверьте бриф и прогноз</b><span>Любое поле можно поправить</span></div></li><li><span class="c">3</span><div><b>Выберите до ${gen(MAXP)} исполнителей</b><span>Бриф уйдёт только им</span></div></li></ol></div>
  <div class="ready-grid">
    <div>
      <section class="sheet" aria-label="Ваш бриф"><h2>Ваш бриф</h2>
        <div class="sheet-rows">${fs.map(f => { const val = f.k === 'comment' && f.v && hl.length ? hlText(f.v, hl) : esc(f.v);
          return `<div class="srow"><span class="k">${f.l}</span><span class="v${f.v ? '' : ' empty'}">${f.v ? val : 'не указано'}${f.v && f.auto ? `<small class="auto">${AUTO_T[f.auto]}</small>` : ''}${f.k === 'comment' && f.v && hl.length ? '<small class="hl-note">Подсвечены слова, из которых сервис взял отрасль, город и программы</small>' : ''}</span>${S.edit === f.k ? '' : `<button class="link" data-a="edit" data-k="${f.k}" aria-label="${f.v ? 'Изменить' : 'Добавить'}: ${low(f.l)}">${f.v ? 'Изменить' : 'Добавить'}</button>`}${S.edit === f.k ? editor2(f.k) : ''}</div>`; }).join('')}</div>
      </section>
      <section class="cast" aria-label="Исполнители под задачу"><h2>${done.length ? (top.length === 1 ? 'Уже делал такую задачу' : 'Уже делали такую задачу') : 'Берутся за такую задачу'}</h2>
        <ul class="cast-list">${top.map(p => { const cs = casesOf(S.task, p.id), c = cs.find(x => x.outcome === 'full') || cs[0];
          return `<li>${ava(p)}<div><b>${esc(p.name)}</b><span>${esc(p.city)}. ${c ? `${esc(c.client)}: ${esc(low(c.metric))} ${num(c.base)} → ${num(c.fact)} ${esc(c.unit)}` : 'Пока без проектов в этой задаче'}</span>${passLine}</div><span class="f">${c ? rub(c.sum) : 'от ' + rub(sols[S.task].price.min)}</span></li>`; }).join('')}</ul>
        <p class="small">На бирже под эту задачу ${all.length} ${plural(all.length, 'исполнитель', 'исполнителя', 'исполнителей')}, подтверждённый проект в ней есть у ${done.length}. Исполнители демонстрационные.</p>
      </section>
    </div>
    <div class="side">${forecast()}</div>
  </div>
  <div class="dock"><div class="dock-in">
    <div class="ring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="22"/><circle class="fg" cx="26" cy="26" r="22" stroke-dasharray="${C0}" stroke-dashoffset="${(C0 * (1 - n / N)).toFixed(1)}"/></svg>${n}/${N}</div>
    <div class="txt"><b>${word}</b><span>${hint}</span></div>
    <button class="btn primary" data-a="toMarket">Перейти на биржу</button>
  </div></div>`; };

/* ---------- биржа и контакт: число исполнителей из MAXP ---------- */
function defaultPicks() { const list = market().filter(p => p.id !== S.avoid), own = list.filter(p => casesOf(S.task, p.id).length); return (own.length ? own : list).slice(0, MAXP).map(p => p.id); }
C.pick = el => { const id = el.dataset.id, i = S.picks.indexOf(id); S.pickNote = '';
  if (el.checked && i < 0) { if (S.picks.length >= MAXP) S.pickNote = `Можно выбрать до ${gen(MAXP)}. Снимите одного, чтобы добавить другого.`; else S.picks.push(id); }
  else if (!el.checked && i >= 0) S.picks.splice(i, 1);
  render(); };
V.market = () => { const s = sols[S.task], list = market(), c0 = calc(S.task, S.loss), n = S.picks.length, C0 = 138.23;
  return `
  <div class="market-head"><h1>Биржа: исполнители под <mark>вашу задачу</mark></h1>
    <p class="lead">${esc(s.title)}. ${list.filter(p => casesOf(S.task, p.id).length).length === 1 ? 'Подтверждённый проект в этой задаче пока есть у одного исполнителя, он и отмечен.' : 'Отмечены те, у кого есть подтверждённый проект в этой задаче. Состав можно поменять.'} Бриф получат только отмеченные, не больше ${gen(MAXP)}.</p></div>
  <ul class="plist">${list.map(p => { const cs = casesOf(S.task, p.id), c = cs.find(x => x.outcome === 'full') || cs[0], sums = cs.map(x => x.sum), on = S.picks.includes(p.id);
    const lo = sums.length ? Math.min(...sums) : s.price.min, hi = sums.length ? Math.max(...sums) : s.price.max;
    const third = c0.ret ? `<b>${monthsText(months(lo / c0.ret[1]), months(hi / c0.ret[0]))}</b><span>окупится у вас по вашей цифре потерь</span>` : cs.length ? `<b>${Math.round(cs.reduce((a, x) => a + x.days, 0) / cs.length)} дн.</b><span>в среднем шёл такой проект</span>` : `<b>${s.weeks.min}-${s.weeks.max} нед.</b><span>срок по каталогу</span>`;
    return `<li class="pcard${on ? ' on' : ''}">
      <div class="id">${ava(p)}<div><h2>${esc(p.name)}</h2>${passLine}<p class="sub">${KIND[p.kind]}, ${esc(p.city)}. ${esc(p.about)}</p></div></div>
      <div class="figs"><div><b>${cs.length}</b><span>${plural(cs.length, 'проект', 'проекта', 'проектов')} в этой задаче</span></div>
        <div><b>${sums.length ? (lo === hi ? short(lo) : rangeShort(lo, hi)) : 'от ' + short(lo)}</b><span>${sums.length ? 'стоили такие проекты' : 'цена по каталогу'}</span></div><div>${third}</div></div>
      <label class="pick"><input type="checkbox" data-c="pick" data-id="${p.id}" aria-label="${on ? 'Выбран' : 'Выбрать'}: ${esc(p.name)}"${on ? ' checked' : ''}><span>${on ? ICON.check + 'Выбран' : 'Выбрать'}</span></label>
      <p class="proof">${c ? `<b>${esc(c.client)}:</b> ${esc(low(c.metric))} было ${num(c.base)}, цель ${num(c.target)}, стало ${num(c.fact)} ${esc(c.unit)}. ${OUT[c.outcome].charAt(0).toUpperCase() + OUT[c.outcome].slice(1)}. ` : 'Проектов в этой задаче пока нет. '}Проверка по реестрам: ${p.clean ? 'судов и долгов нет' : 'есть замечания'}, на рынке ${p.years} ${plural(p.years, 'год', 'года', 'лет')}.</p>
    </li>`; }).join('')}</ul>
  <p class="small" style="margin-top:20px;max-width:46em">Порядок по открытому правилу: опыт в задаче, подтверждённые результаты, отрасль. Звёзд и отзывов нет. Исполнители и цифры демонстрационные.</p>
  <div class="dock"><div class="dock-in">
    <div class="ring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="22"/><circle class="fg" cx="26" cy="26" r="22" stroke-dasharray="${C0}" stroke-dashoffset="${(C0 * (1 - n / MAXP)).toFixed(1)}"/></svg>${n}/${MAXP}</div>
    <div class="txt" role="status"><b>${S.pickNote ? esc(S.pickNote) : n ? 'Выбрано ' + n + ' из ' + MAXP : 'Отметьте хотя бы одного'}</b><span>Контакт спросим на следующем шаге. Его увидит только тот, с кем вы решите им обменяться.</span></div>
    <button class="btn primary" data-a="toContact"${n ? '' : ' disabled'}>${n ? 'Отправить бриф ' + dat(n) : 'Отправить бриф'}</button>
  </div></div>`; };
V.contact = (orig => () => orig().replace(/<h2>Уйдёт [^<]*<\/h2>/, `<h2>Уйдёт ${dat(S.picks.length)}</h2>`))(V.contact);
V.sent = (orig => () => orig().replace(/(<p class="k">Бриф получили<\/p><h2>)[^<]*(<\/h2>)/, `$1${nomP(S.request.to.length)}$2`))(V.sent);

/* ---------- путь Не знаю, с чего начать ---------- */
A.dontknow = () => { S.err = ''; if (S.view !== 'describe') S.form.words = ''; go('n1', 'customer'); };
V.n1 = () => { const n = S.nk, own = n.sector === 'own'; return `
  <div class="n-wrap">
    <p class="pre step-pre">Вопрос 1 из 2</p>
    <h1>Чем занимается ваше <mark>предприятие</mark>?</h1>
    <p class="lead">Покажем, что уже внедряют в вашей отрасли, и подскажем, с чего начать. Это не бриф: два коротких вопроса.</p>
    <div class="q-body opt-2col" role="radiogroup" aria-label="Отрасль">
      ${SECTORS.map(s => `<label class="opt-row sec"><input type="radio" name="nkSec" value="${s.id}" data-c="nkSec" data-id="${s.id}"${n.sector === s.id ? ' checked' : ''}><span class="t">${SEC_SHORT[s.id]}<small>${SEC_SUB[s.id]}</small></span><i class="dot"></i></label>`).join('')}
      <label class="opt-row own wide"><input type="radio" name="nkSec" value="own" data-c="nkSec" data-id="own"${own ? ' checked' : ''}><span class="t">Другое, впишу сам</span><span class="plus">${ICON.plus}</span></label>
      ${own ? `<div class="own-field wide"><label class="sr" for="own-input">Ваша отрасль</label><input id="own-input" type="text" data-bind="nk.own" value="${esc(n.own)}" placeholder="Например: автосервис, школа танцев, ветеринарная клиника" autocomplete="off"${S.err ? ' aria-invalid="true" aria-describedby="own-err"' : ''}></div>` : ''}
      ${S.err ? `<p class="err wide" id="own-err" role="alert">${esc(S.err)}</p>` : ''}
    </div>
    ${nextBtn('n1next', 'Дальше', !n.sector)}
  </div>`; };
C.nkSec = el => { S.nk.sector = el.value; S.err = ''; if (el.value === 'own') { render(); focusId('own-input'); } else { render(); } };
A.n1next = () => { const n = S.nk; if (!n.sector) return;
  if (n.sector === 'own') { if (n.own.trim().length < 2) { S.err = 'Впишите отрасль парой слов или выберите из списка.'; render(); focusId('own-input'); return; }
    const m = IND_WORDS.find(x => x[1].test(n.own)); n.ownInd = m && inds[m[0]] ? m[0] : null; }
  S.err = ''; go('n2'); };
V.n2 = () => { const n = S.nk, secName = n.sector === 'own' ? n.own.trim() : SEC_SHORT[n.sector] || ''; return `
  <div class="q-grid"><div class="q-main">
    <p class="pre step-pre">Вопрос 2 из 2${secName ? ` <span class="dotsep">${esc(secName)}</span><button class="link" data-a="back">Изменить</button>` : ''}</p>
    <h1>Вы уже <mark>автоматизировали</mark> что-нибудь?</h1>
    <p class="lead">И понимаете ли, что улучшать дальше. От ответа зависит, что покажем следующим.</p>
    <div class="q-body" role="radiogroup" aria-label="Опыт автоматизации">
      ${Object.keys(EXP).map(k => optRow('nkExp', k, n.exp, esc(EXP[k].t), esc(EXP[k].s))).join('')}
    </div>
    ${nextBtn('n2next', 'Дальше', !n.exp)}
  </div>
  <aside class="tip"><p class="k">Зачем спрашиваем</p><h2>Чтобы не начинать с брифа</h2><p>Тем, кто знает задачу, сразу дадим её описать. Остальным покажем, что уже внедрили другие ${esc(secIn())}, и предложим частые задачи.</p><p>Ответ попадёт в бриф одной строкой, если дойдёте до него. Исполнитель поймёт, с какого уровня начинать разговор.</p></aside></div>`; };
C.ans = (orig => el => { if (el.name === 'nkExp') { S.nk.exp = el.value; const b = document.getElementById('next'); if (b) b.disabled = false; return; } orig(el); })(C.ans);
A.n2next = () => { const e = S.nk.exp; if (!e) return;
  if (e === 'know') { const w = S.form.words; resetPath(); S.form.words = w; S.via = 'A'; applySector(); return go('describe'); }
  go('n3'); };
function n3cases() { const sec = curSec(); return {mk:MARKET.filter(m => m.sector === sec), demo:sec ? D.cases.filter(c => SECTORS.find(s => s.id === sec).ind.includes(c.industry)) : []}; }
V.n3 = () => { const sec = curSec(), n = S.nk, cs = n3cases(), total = cs.mk.length + cs.demo.length, show = cs.mk.filter(m => m.metric).slice(0, 2);
  return `
  <div class="q-grid"><div class="q-main">
    <p class="pre step-pre">${esc(n.sector === 'own' ? n.own.trim() : SEC_SHORT[n.sector] || '')}${n.exp ? ` <span class="dotsep">${esc(EXP[n.exp].b)}</span>` : ''}</p>
    <h1>С чего начать <mark>${esc(secIn())}</mark></h1>
    <p class="lead">Выберите, как удобнее. Ответы сохраним: к этому экрану можно вернуться стрелкой назад.</p>
    <div class="paths">
      <button class="path" data-a="n3cases"><span class="pi c-sky">${IC.cases}</span><span class="pt"><b>Посмотреть, что уже внедрили другие</b><span>${total ? `${total} ${plural(total, 'кейс', 'кейса', 'кейсов')} ${esc(secIn())}: открытые публикации компаний и проекты исполнителей` : 'Лента кейсов внедрения с фильтром по отрасли'}</span></span><span class="pa">${ICON.go}</span></button>
      <button class="path" data-a="n3tasks"><span class="pi c-sun">${IC.list}</span><span class="pt"><b>Выбрать из частых задач вашей отрасли</b><span>Пять задач, которые чаще всего решают ${esc(secIn())}. Дальше пара вопросов и бриф с прогнозом</span></span><span class="pa">${ICON.go}</span></button>
      <button class="path" data-a="n3eng"><span class="pi c-mint">${IC.person}</span><span class="pt"><b>Разобрать задачу с инженером за ${rub(ENG_PRICE)}</b><span>Внешний инженер за один созвон назовёт, что внедрять первым</span></span><span class="pa">${ICON.go}</span></button>
    </div>
  </div>
  <aside class="tip"><p class="k">Так уже сделали</p><h2>${show.length ? 'Открытые кейсы ' + esc(secIn()) : 'Кейсы появятся в ленте'}</h2>
    ${show.length ? `<ul class="tip-list mk-list">${show.map(m => `<li><b>${esc(m.company)}</b><span class="mv">${esc(m.metric.value)}</span><span>${esc(m.metric.label)}. ${esc(m.task)}</span><span class="src">Источник: ${esc(m.source_name)}${m.year ? ', ' + m.year : ''}</span></li>`).join('')}</ul><p>Цифры взяты из публикаций дословно. Остальные кейсы в ленте.</p>` : '<p>Для вашей отрасли открытых кейсов в базе пока мало. Посмотрите ленту целиком: там есть смежные отрасли.</p>'}</aside></div>`; };
A.n3cases = () => { const sec = curSec(); if (typeof A.casesFor === 'function') A.casesFor({id:sec || ''}); else go('home'); };
A.n3tasks = () => { const w = S.form.words; resetPath(); S.form.words = w; S.via = 'B'; if (w.trim()) { S.brief.comment = w.trim(); extract(w); } applySector(); S.p5pick = p5list()[0].id; go('pick5'); };
A.n3eng = () => { S.eng.err = ''; go('engineer'); };

V.engineer = () => { const e = S.eng, fee = ENG_PRICE * ENG_SHARE / 100; return `
  <div class="q-grid"><div class="q-main">
    <p class="pre step-pre">Разбор задачи ${esc(secIn())}</p>
    <h1>Разберём задачу <mark>с инженером</mark></h1>
    <p class="lead">Внешний инженер за один созвон смотрит, как устроена работа, называет, что внедрять первым, и отдаёт страницу выводов: что делать, сколько это стоит и кого звать.</p>
    <div class="price-box"><div><p class="pk">Фиксированная цена</p><p class="pv">${rub(ENG_PRICE)}</p></div><p class="ps">Созвон и страница выводов. Цена не меняется от размера компании.</p></div>
    ${e.done ? `<div class="done-box" role="status"><span class="done-ic" aria-hidden="true">${ICON.check}</span><div><b>Заявка сохранена в прототипе</b><p>В настоящем сервисе инженер напишет ${esc(e.contact)} и предложит время. Здесь оплата и запись не работают, заявка никуда не ушла.</p>
        <div class="acts"><button class="btn sm primary" data-a="n3tasks">Пока выбрать из частых задач</button><button class="btn sm" data-a="n3cases">Посмотреть кейсы</button></div></div></div>`
    : `<form data-f="eng" novalidate class="eng-form">
      <div class="fld"><label for="eng-name">Как к вам обращаться</label><input id="eng-name" type="text" data-bind="eng.name" value="${esc(e.name)}" placeholder="Имя" autocomplete="off"${e.err === 'name' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      <div class="fld"><label for="eng-contact">Телефон или почта</label><input id="eng-contact" type="text" data-bind="eng.contact" value="${esc(e.contact)}" placeholder="+7 900 000-00-00" autocomplete="off"${e.err === 'contact' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      ${e.err ? `<p class="err" id="eng-err" role="alert">${e.err === 'name' ? 'Напишите, как к вам обращаться.' : 'Напишите телефон с кодом или адрес почты.'}</p>` : ''}
      <p class="honest">Цена ${rub(ENG_PRICE)} и доля площадки ${ENG_SHARE}% пока гипотеза команды. Оплата и запись в прототипе не работают.</p>
      <div class="q-actions"><button class="btn primary" type="submit">Записаться на разбор за ${rub(ENG_PRICE)}</button></div>
    </form>`}
  </div>
  <aside class="tip"><p class="k">Как это устроено</p><h2>Один созвон вместо месяца поисков</h2>
    <ul class="tip-list"><li><b>Созвон с инженером</b><span>Вы рассказываете, как идёт работа и где теряете деньги</span></li><li><b>Страница выводов</b><span>Что внедрять первым, примерная цена и срок, какие данные понадобятся</span></li><li><b>Бриф на биржу</b><span>Из выводов соберём бриф, его получат до ${gen(MAXP)} исполнителей</span></li></ul>
    <p>Из ${rub(ENG_PRICE)} площадка по замыслу оставляет ${ENG_SHARE}%, то есть ${rub(fee)}. Остальное получает инженер.</p></aside></div>`; };
F.eng = () => { const e = S.eng, c = e.contact.trim();
  if (!e.name.trim()) { e.err = 'name'; render(); focusId('eng-name'); return; }
  if (!(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c) || c.replace(/\D/g, '').length >= 10)) { e.err = 'contact'; render(); focusId('eng-contact'); return; }
  e.err = ''; e.done = true; render(); };

/* ---------- договор с главной: начать путь от кейса ---------- */
function startFromCase(c) {
  if (!c) return; const demo = c.kind === 'demo' ? D.cases.find(x => x.id === c.id) : null;
  resetPath(); S.via = 'C';
  let task = c.solution && c.solution !== 'other' && sols[c.solution] ? c.solution : null, what = c.task || '';
  if (demo) { S.caseId = demo.id; S.industry = demo.industry; S.brief.industry = demo.industry; S.auto.industry = 'case'; task = task || demo.solution; what = what || sols[demo.solution].short; const s = secOfInd(demo.industry); if (s) S.nk.sector = s.id; }
  else if (c.sector && SECTORS.some(s => s.id === c.sector)) { S.nk.sector = c.sector; const s = SECTORS.find(x => x.id === c.sector); S.brief.industry = s.ind.find(i => inds[i]); S.auto.industry = 'case'; }
  if (!what && task) what = sols[task].short;
  S.form.words = 'Хочу похожее решение: ' + lowSmart(what || 'как в кейсе') + (/[.!?]$/.test(what) ? '' : '.');
  const company = c.company || (demo && demo.client) || '';
  S.brief.comment = S.form.words + (company ? ` Образец: кейс ${company}${c.place ? ', ' + c.place : ''}.` : '');
  const ind = S.brief.industry, au = S.auto.industry; extract(S.form.words); S.auto.systems = S.brief.systems.length ? 'case' : false;
  if (ind) { S.brief.industry = ind; S.auto.industry = au; }
  S.scanned = true;
  if (task) { S.task = task; S.p5preset = task; S.p5src = 'case'; S.p5pick = task; go('pick5', 'customer'); }
  else go('describe', 'customer');
}
A.same = d => startFromCase({kind:'demo', id:d.id});
