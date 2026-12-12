/* ---------- главная, стена кейсов, раскрытый кейс, лента с фильтром ----------
   Обложки плашек собраны из HTML и CSS: тональная подложка отрасли и фрагмент интерфейса решения с цифрами кейса.
   Если в PHOTOS есть снимок для кейса или его отрасли, плашка показывает снимок. */

/* ---------- данные стены: открытые кейсы рынка и демонстрационные в одном виде ---------- */
const XSEC = Object.fromEntries(SECTORS.map(s => [s.id, s]));
const xSecOf = ind => (SECTORS.find(s => s.ind.includes(ind)) || SECTORS[SECTORS.length - 1]).id;
const XSHORT = {agro:'АПК', tourism:'Туризм и гостеприимство', trade:'Торговля', industry:'Производство', medicine:'Медицина', construction:'Стройка и недвижимость', logistics:'Логистика', it:'ИТ и услуги'};
/* ближайшие отрасли: что показать, если в выбранной кейсов нет */
const XNEAR = {agro:['industry', 'logistics'], tourism:['trade', 'it'], trade:['logistics', 'tourism'], industry:['agro', 'logistics'], medicine:['it', 'tourism'], construction:['industry', 'logistics'], logistics:['trade', 'industry'], it:['trade', 'medicine']};
const xHash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

function xMarket(m) {
  return {kind:'market', id:m.id, sector:XSEC[m.sector] ? m.sector : 'it', solution:m.solution || 'other', company:m.company || '', place:m.place || '', task:m.task || '', what:m.what || '', result:m.result || '',
    metric:m.metric && m.metric.value ? {value:String(m.metric.value), label:m.metric.label || ''} : null, tech:(m.tech || []).slice(0, 3), year:m.year || '', implementer:m.implementer || '',
    source_name:m.source_name || '', source_title:m.source_title || '', source_url:m.source_url || '', note:m.note || ''};
}
function xDemo(c) {
  const parts = c.client.split(', '), s = sols[c.solution];
  return {kind:'demo', id:c.id, sector:xSecOf(c.industry), industry:c.industry, solution:c.solution, company:parts[0], place:parts.slice(1).join(', '), task:TAG[c.solution] || s.short,
    what:`${s.title}. ${c.title}.`, result:`${c.metric}: было ${num(c.base)} ${c.unit}, стало ${num(c.fact)} ${c.unit}, ${OUT[c.outcome]}.`,
    metric:{value:`${num(c.base)} → ${num(c.fact)}`, label:`${c.unit}, ${low(c.metric)}`, from:num(c.base), to:num(c.fact), unit:c.unit}, tech:s.systems.slice(0, 3),
    performer:c.performer, days:c.days, sum:c.sum, base:c.base, fact:c.fact, unit:c.unit, metricName:c.metric, outcome:c.outcome};
}
/* порядок: отрасли чередуются, внутри отрасли кейс рынка сменяется демонстрационным */
let XALL = null;
function xAll() {
  if (XALL) return XALL;
  const seen = new Set(), q = {};
  SECTORS.forEach(s => { q[s.id] = {m:[], d:[]}; });
  MARKET.map(xMarket).forEach(x => q[x.sector].m.push(x));
  D.cases.filter(c => c.outcome !== 'missed').forEach(c => { const k = c.client + c.solution; if (seen.has(k)) return; seen.add(k); const x = xDemo(c); q[x.sector].d.push(x); });
  const out = []; let left = true, r = 0;
  while (left) { left = false;
    SECTORS.forEach((s, i) => { const g = q[s.id], first = (r + i) % 2 ? g.d : g.m, second = first === g.m ? g.d : g.m, x = first.shift() || second.shift(); if (x) { out.push(x); left = true; } });
    r++; }
  return XALL = out;
}
const xById = id => xAll().find(x => x.id === id);
const xPhoto = x => { if (PHOTOS[x.id]) return PHOTOS[x.id]; const k = Object.keys(PHOTOS).find(k => k.indexOf(x.sector + '-') === 0); return k ? PHOTOS[k] : null; };
const xWho = x => esc(x.company) + (x.place ? ', ' + esc(x.place) : '');
const XARR = '<svg class="xarr" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8h19M13 1.5L20 8l-7 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/* крупная цифра результата: у демо было и стало, у кейса рынка значение из источника */
const xBig = x => !x.metric ? '' : x.kind === 'demo' ? `${x.metric.from}${XARR}${x.metric.to}<small>${esc(x.metric.unit)}</small>` : esc(x.metric.value);
const xChip = x => !x.metric ? esc(x.tech[0] || '') : x.kind === 'demo' ? `${x.metric.to} ${esc(x.unit)} вместо ${x.metric.from}` : `${esc(x.metric.value)} <i>${esc(x.metric.label)}</i>`;

/* ---------- вид фрагмента по решению, для other по технологиям и задаче ---------- */
const XKIND = {'requests-assistant':'chat', 'orders-to-1c':'orders', 'docs-recognition':'doc', 'receivables':'dash', 'call-analytics':'call', 'knowledge-assistant':'kb',
  'product-cards':'card', 'demand-forecast':'chart', 'quality-vision':'cam', 'equipment-monitoring':'dash', 'field-monitoring':'field'};
function xKind(x) {
  const t = (x.task + ' ' + x.tech.join(' ') + ' ' + x.company).toLowerCase(), has = r => r.test(t);
  if (x.kind === 'demo' && XKIND[x.solution]) return XKIND[x.solution]; /* у демо-кейса обложка строго по типу задачи */
  if (has(/экг|сигнал/)) return 'signal';
  if (has(/навигац|автопилот/)) return 'field';
  if (has(/маршрут|стиль вожд|телематик/)) return 'map';
  if (has(/витрин|цифровой двойник|3d/)) return 'plan';
  if (has(/медкарт/)) return 'doc';
  if (has(/отзыв/)) return 'kb';
  if (has(/голос|робот на|обзвон|напоминан/)) return 'call';
  if (x.solution !== 'other' && XKIND[x.solution]) return XKIND[x.solution];
  if (has(/видео|зрени|камер|маммо|флюоро/)) return 'cam';
  if (has(/склад|wms|rpa|роботы обрабатывают/)) return 'orders';
  if (has(/навигац|автопилот|пол[еяю]/)) return 'field';
  if (has(/прогноз|ценообраз|цены/)) return 'chart';
  if (has(/речь|звонк/)) return 'call';
  return 'dash';
}

/* ---------- фрагменты интерфейса ---------- */
const xRows = (n, cls) => Array.from({length:n}, (_, i) => `<i class="${cls || 'ln'}" style="--w:${[92, 74, 86, 58, 80, 66, 90, 70][i % 8]}%"></i>`).join('');
const XFR = {};
XFR.chat = (x, o) => {
  const t = x.company + ' ' + x.task;
  const d = /ресторан|кафе|стол/i.test(t) ? ['Можно столик на четверых в пятницу к 19:00?', 'Добрый день! Есть столик у окна на 19:00. На чьё имя записать?']
    : /жильц|ук |управляющ/i.test(t) ? ['В подъезде второй день не горит свет на 5 этаже', 'Заявка принята, номер 4127. Электрик придёт сегодня до 18:00.']
    : x.sector === 'tourism' ? ['Добрый вечер! Есть номер на 14-16 июля, нас двое?', 'Здравствуйте! Есть двухместный с балконом, 4 200 ₽ за ночь, завтрак включён. Бронируем?']
    : x.sector === 'medicine' ? ['Можно перенести приём к терапевту на завтра?', 'Да, завтра свободно в 9:40 и 15:20. Перенести на 9:40?']
    : x.sector === 'trade' ? ['Подскажите, есть 42 размер в чёрном?', 'Да, 42 есть на складе в Краснодаре. Доставим завтра, оформить?']
    : /фитнес|клуб|занят/i.test(t) ? ['Можно записаться на пробное занятие в субботу?', 'Конечно. Свободно в 10:00 и 12:30. Какое время удобнее?']
    : ['Здравствуйте! Сколько стоит и когда сможете начать?', 'Добрый день! Начнём в понедельник. Пришлю расчёт сюда через пару минут.'];
  return `<span class="fr fr-chat"><span class="ph"><span class="ph-scr">
    <span class="ph-bar"><b class="av">${esc((x.company.match(/[А-ЯЁA-Z]/) || ['А'])[0])}</b><span><b>Ассистент</b><i>отвечает сразу</i></span></span>
    <span class="msg in">${esc(d[0])}<i>21:47</i></span>
    ${o.live ? '<span class="msg out tdots"><span class="dots"><i></i><i></i><i></i></span></span>' : ''}<span class="msg out${o.live ? ' typed' : ''}">${esc(d[1])}<i>21:48</i></span>
    <span class="ph-chip">${xChip(x)}</span>
    <span class="ph-in"><i>Сообщение</i></span>
  </span></span></span>`;
};
XFR.orders = x => {
  const t = (x.task + x.tech.join(' ')).toLowerCase();
  const wh = /склад|wms|овощ/.test(t), rpa = /rpa|робот/.test(t);
  const head = wh ? ['Отбор', 'Ячейка', 'Кол-во', 'Статус'] : ['Заказ', 'Канал', 'Сумма', 'Статус'];
  const rows = wh ? [['Томаты черри', 'A-14-2', '36 кор.', 'собрано'], ['Огурцы', 'B-03-1', '22 кор.', 'собрано'], ['Салат романо', 'C-11-4', '18 кор.', 'в работе'], ['Перец', 'A-02-3', '40 кор.', 'ждёт'], ['Зелень', 'D-07-1', '12 кор.', 'ждёт']]
    : [['2318', rpa ? 'Почта' : 'WhatsApp', '48 320', 'в 1С'], ['2319', 'Почта', '12 900', 'в 1С'], ['2320', 'Сайт', '231 400', 'в 1С'], ['2321', 'Телефон', '7 450', 'разбор'], ['2322', 'WhatsApp', '64 000', 'новый']];
  return `<span class="fr fr-tab"><span class="win-c">
    <span class="wc-top"><i></i><i></i><i></i><b>${wh ? 'Комплектация · смена 2' : rpa ? 'Заявки · обрабатывает робот' : 'Заказы · сегодня'}</b></span>
    <span class="tb"><span class="tr th">${head.map(h => `<i>${h}</i>`).join('')}</span>
    ${rows.map((r, i) => `<span class="tr${i === 0 ? ' hot' : ''}"><i>${r[0]}</i><i>${r[1]}</i><i>${r[2]}</i><i><b class="st st${['собрано', 'в 1С'].includes(r[3]) ? 1 : ['в работе', 'разбор'].includes(r[3]) ? 2 : 3}">${r[3]}</b></i></span>`).join('')}</span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
};
XFR.doc = (x, o) => {
  const t = (x.task + ' ' + x.company).toLowerCase(), pass = /паспорт/.test(t), med = /медкарт|врач/.test(t), exp = /экспорт|терминал/.test(t);
  const title = pass ? 'Паспорт гражданина' : med ? 'Протокол приёма' : exp ? 'Декларация на отгрузку' : 'Товарная накладная № 1184';
  const fields = pass ? [['Фамилия', '••••••••'], ['Серия и номер', '03 •• ••••••'], ['Дата выдачи', '••.••.20••']]
    : med ? [['Жалобы', 'кашель 5 дней'], ['Давление', '128/82'], ['Назначение', 'контроль через 7 дней']]
    : exp ? [['Груз', 'пшеница 4 кл.'], ['Вес нетто', '3 150 т'], ['Судно', '••••••']]
    : [['Поставщик', 'ООО Южный двор'], ['Дата', '12.11'], ['Сумма', '48 320,00 ₽']];
  return `<span class="fr fr-doc"><span class="paper">
    <b class="pt">${title}</b>${xRows(2)}
    ${fields.map((f, i) => `<span class="fld f${i}"><i>${f[0]}</i><b>${esc(f[1])}</b></span>${xRows(i === 1 ? 2 : 1)}`).join('')}
    ${o.live ? '<i class="beam"></i>' : ''}</span>
    <span class="doc-chip">${med ? 'Заполнено по речи врача' : pass ? 'Поля распознаны' : 'Распознано 14 полей'}<b>${xChip(x)}</b></span></span>`;
};
XFR.call = (x, o) => {
  const t = (x.task + ' ' + x.tech.join(' ')).toLowerCase(), robot = /робот|агент|напомин|обзвон|голос/.test(t);
  const who = robot ? ['Робот', x.sector === 'medicine' ? 'Пациент' : x.sector === 'tourism' ? 'Гость' : 'Абонент'] : ['Менеджер', 'Клиент'];
  const lines = robot ? (x.sector === 'medicine' ? ['Напоминаем о приёме завтра в 10:30. Подтверждаете?', 'Да, приду.'] : x.sector === 'tourism' ? ['Подтверждаю бронь на 3 ночи, заезд в пятницу. Всё верно?', 'Да, всё верно.'] : ['Напоминаем о задолженности за ноябрь. Когда сможете оплатить?', 'До пятницы оплачу.'])
    : ['Квартира с отделкой выходит дороже, но заезжаете сразу.', 'А рассрочка есть?'];
  const bars = Array.from({length:44}, (_, i) => 18 + ((xHash(x.id + i) % 70))).map(h => `<i style="--h:${h}%"></i>`).join('');
  return `<span class="fr fr-call"><span class="win-c">
    <span class="cl-top"><b>${robot ? 'Звонок робота' : 'Звонок · отдел продаж'}</b><i>04:12</i></span>
    <span class="wave${o.live ? ' live' : ''}"><span class="bars">${bars}</span><span class="pl"><span class="bars">${bars}</span></span></span>
    <span class="ln2"><b>${who[0]}</b>${esc(lines[0])}</span>
    <span class="ln2 b"><b>${who[1]}</b>${esc(lines[1])}</span>
    <span class="cl-tags"><i>${robot ? 'итог: подтверждено' : 'вопрос: рассрочка'}</i><i class="ok">${robot ? 'без оператора' : 'скрипт 7 из 9'}</i></span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
};
XFR.chart = (x, o) => {
  const t = (x.task + ' ' + x.company).toLowerCase(), price = /цен[аыуе ]|ценообраз|номер/.test(t), dl = /доставк/.test(t), auto = /автозаказ/.test(t);
  const pts = [62, 54, 58, 44, 50, 36, 41, 30], f = [30, 26, 34, 22, 28];
  const P = (arr, x0) => arr.map((v, i) => `${x0 + i * 20},${v}`).join(' ');
  return `<span class="fr fr-chart"><span class="win-c">
    <span class="ch-top"><b>${price ? 'Загрузка и цена номера' : dl ? 'Посылок на завтра' : auto ? 'Автозаказ · гастроном' : 'Прогноз спроса · 4 недели'}</b><i><b class="k1"></b>факт <b class="k2"></b>прогноз</i></span>
    <span class="plot"><svg viewBox="0 0 240 80" preserveAspectRatio="none" aria-hidden="true">
      <g class="grid">${[16, 36, 56, 76].map(y => `<line x1="0" x2="240" y1="${y}" y2="${y}"/>`).join('')}</g>
      <polygon class="band" points="${P(f.map(v => v - 8), 140)} ${P(f.map(v => v + 9).reverse(), 140).split(' ').reverse().join(' ')}"/>
      <polyline class="fact" points="${P(pts, 0)}"/><polyline class="fc" points="140,30 ${P(f, 140)}"/>
    </svg><span class="dot${o.live ? ' live' : ''}"></span></span>
    <span class="ch-ax"><i>пн</i><i>вт</i><i>ср</i><i>чт</i><i>пт</i><i>сб</i></span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
};
/* сцены камеры: предметы и рамки распознавания стоят в одних координатах */
const XSCENE = {
  cans:() => ({o:[20, 50, 80].map(l => `<i class="o can" style="left:${l}%;top:50%"></i>`).join(''), b:[[20, 50, 30, 'норма 0,99'], [50, 50, 30, 'шов 0,94', 1], [80, 50, 30, 'норма 0,98']]}),
  bottles:() => ({o:[22, 50, 78].map((l, i) => `<i class="o btl${i === 1 ? ' skew' : ''}" style="left:${l}%;top:52%"></i>`).join(''), b:[[22, 50, 26, 'норма'], [50, 50, 26, 'этикетка', 1], [78, 50, 26, 'норма']], w:24}),
  fruit:() => ({o:[[18, 40], [44, 56], [72, 42], [30, 78], [62, 80]].map((p, i) => `<i class="o apl${i === 1 ? ' rot' : ''}" style="left:${p[0]}%;top:${p[1]}%"></i>`).join(''), b:[[18, 40, 24, 'норма'], [44, 56, 24, 'гниль 0,93', 1], [72, 42, 24, 'норма']]}),
  pizza:() => ({o:`<i class="o pz" style="left:50%;top:50%">${[[30, 34], [62, 30], [44, 58], [70, 62], [28, 66], [52, 40]].map(p => `<b style="left:${p[0]}%;top:${p[1]}%"></b>`).join('')}</i>`, b:[[50, 50, 60, 'начинка 0,97']], w:70}),
  shelf:() => ({o:[22, 50, 78].map(t => `<i class="o shf" style="top:${t}%">${Array.from({length:9}, (_, i) => `<b class="p${i % 4}${t === 50 && (i === 3 || i === 4) ? ' gap' : ''}"></b>`).join('')}</i>`).join(''), b:[[42, 46, 18, 'пустое место', 1], [80, 74, 18, 'ценник']], w:22}),
  xray:() => ({o:'<i class="o chest" style="left:50%;top:54%"><b></b><b></b></i>', b:[[62, 46, 18, 'область внимания', 1]], w:22}),
  slope:() => ({o:'<i class="o shadow" style="left:54%;top:84%"></i><svg class="o bones" viewBox="0 0 40 60" style="left:50%;top:50%" aria-hidden="true"><path d="M20 8L20 26M20 14L10 22L6 30M20 14L30 20L34 28M20 26L12 38L14 52M20 26L28 38L26 52"/><g>' + [[20, 8], [20, 14], [10, 22], [6, 30], [30, 20], [34, 28], [20, 26], [12, 38], [14, 52], [28, 38], [26, 52]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="1.6"/>`).join('') + '</g></svg>', b:[[50, 50, 64, 'посадка 0,91']], w:44}),
  pen:() => ({o:[[30, 38, -12], [66, 62, 18], [34, 76, 6]].map(p => `<i class="o pig" style="left:${p[0]}%;top:${p[1]}%;--r:${p[2]}deg"></i>`).join(''), b:[[30, 38, 24, '108 кг'], [66, 62, 24, '114 кг']], w:40}),
  room:() => ({o:'<i class="o rwall"></i><i class="o rfloor"></i><i class="o sock" style="left:72%;top:58%"></i>', b:[[32, 34, 26, 'шов плитки', 1], [72, 58, 16, 'розетка']], w:36})
};
XFR.cam = x => {
  const t = (x.task + ' ' + x.company).toLowerCase();
  const sc = /пицц/.test(t) ? 'pizza' : /полк|выкладк/.test(t) ? 'shelf' : /маммо|флюоро|снимк/.test(t) ? 'xray' : /катан|лыж/.test(t) ? 'slope' : /свин|взвеш/.test(t) ? 'pen' : /ремонт|квартир/.test(t) ? 'room' : /плод|яблок/.test(t) ? 'fruit' : /банк|консерв/.test(t) ? 'cans' : 'bottles';
  const s = XSCENE[sc](), w = s.w || 24;
  return `<span class="fr fr-cam"><span class="cam sc-${sc}"><span class="scene">${s.o}</span>
    ${s.b.map(b => `<span class="bx${b[4] ? ' bad' : ''}" style="left:${b[0] - w / 2}%;top:${b[1] - b[2] / 2}%;width:${w}%;height:${b[2]}%"><i>${b[3]}</i></span>`).join('')}
    <span class="cam-hud"><i class="rec"></i>CAM 03<b>14:32:07</b></span><span class="cam-res">${xChip(x)}</span></span></span>`;
};
XFR.field = x => {
  const track = /навигац|автопилот|вожден/.test((x.task + x.tech.join(' ')).toLowerCase());
  return `<span class="fr fr-field"><span class="map"><span class="frows"></span><span class="z z1"></span><span class="z z2"></span><span class="z z3"></span>
    ${track ? '<span class="trk"></span>' : '<span class="gridz"></span>'}
    <span class="pin"><i></i><b>${track ? 'Отклонение 2 см' : 'Участок 14 · индекс 0,42'}</b></span>
    <span class="map-hud"><b>${track ? 'Автопилот · поле 7' : 'Поле 7 · 83 га'}</b><i>${xChip(x)}</i></span></span></span>`;
};
XFR.map = x => {
  const drive = /вожден|телемат/.test((x.task + x.tech.join(' ')).toLowerCase());
  return `<span class="fr fr-map"><span class="city"><span class="roads"></span><span class="blk b1"></span><span class="blk b2"></span><span class="blk b3"></span><span class="blk b4"></span>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="r1" d="M12 82 C 26 66, 30 52, 46 50 S 70 38, 86 18"/>${drive ? '' : '<path class="r2" d="M12 82 C 30 86, 52 80, 62 66 S 80 58, 90 60"/>'}</svg>
    ${drive ? '<span class="ev" style="left:44%;top:48%"><b>резкое торможение</b></span>' : '<span class="stop s1"></span><span class="stop s2"></span><span class="stop s3"></span><span class="stop s4"></span>'}
    <span class="map-hud"><b>${drive ? 'Рейс 418 · стиль вождения' : 'Маршрутов на завтра: 14'}</b><i>${xChip(x)}</i></span></span></span>`;
};
XFR.plan = x => `<span class="fr fr-plan"><span class="win-c"><span class="wc-top"><i></i><i></i><i></i><b>Шахматка · корпус 2</b></span>
  <span class="chess">${Array.from({length:42}, (_, i) => { const h = xHash(x.id + i) % 10; return `<i class="${h < 4 ? 'sold' : h < 6 ? 'res' : ''}${i === 17 ? ' cur' : ''}"></i>`; }).join('')}</span>
  <span class="pl-card"><b>2-комнатная, 58 м²</b><i>этаж 9, вид во двор</i></span><span class="wc-foot">${xChip(x)}</span></span></span>`;
XFR.signal = x => `<span class="fr fr-signal"><span class="ecg"><svg viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><polyline points="${Array.from({length:10}, (_, i) => { const b = i * 20; return `${b},34 ${b + 6},34 ${b + 8},30 ${b + 10},34 ${b + 12},36 ${b + 13},${i === 6 ? 6 : 12} ${b + 14},44 ${b + 15},34 ${b + 19},32`; }).join(' ')}"/></svg>
  <span class="bx bad" style="left:60%;top:6%;width:14%;height:84%"><i>эпизод</i></span><span class="cam-hud dark">Холтер · 14:32:07</span></span>
  <span class="sg-card"><b>Суточная запись</b><i>24 ч · разметка готова</i><em>${xChip(x)}</em></span></span>`;
XFR.dash = x => {
  const t = (x.task + ' ' + x.solution).toLowerCase(), aging = /receiv|долж|дебитор/.test(t), adv = /оператор|мельниц|энерг/.test(t);
  if (aging) return `<span class="fr fr-dash"><span class="win-c"><span class="ch-top"><b>Дебиторка по срокам</b><i>ноябрь</i></span>
    <span class="agb">${[['до 30 дн', 64], ['31-60', 38], ['61-90', 22], ['90+', 12]].map((b, i) => `<span><b style="--h:${b[1]}%" class="${i > 1 ? 'late' : ''}"></b><i>${b[0]}</i></span>`).join('')}</span>
    <span class="ag-row"><i>ООО Кубань-Опт</i><b>184 000 ₽</b><em>напомнили</em></span><span class="ag-row"><i>ИП Сафронов</i><b>42 600 ₽</b><em>оплатит в пт</em></span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
  if (adv) return `<span class="fr fr-dash"><span class="win-c dark"><span class="ch-top"><b>Мельница 2 · советчик</b><i>онлайн</i></span>
    <span class="adv"><i>Подача клинкера</i><b>112 <svg class="xarr" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8h19M13 1.5L20 8l-7 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> 118 т/ч</b><em>Принять рекомендацию</em></span>
    <span class="kpis"><span><i>Ток мельницы</i><b>412 А</b></span><span><i>Тонкость</i><b>3 400</b></span></span><span class="wc-foot">${xChip(x)}</span></span></span>`;
  return `<span class="fr fr-dash"><span class="win-c dark"><span class="ch-top"><b>Цех 1 · оборудование</b><i>смена 2</i></span>
    ${['Пресс 04', 'Линия упаковки', 'Станок ЧПУ 12', 'Компрессор'].map((n, i) => `<span class="mc"><i>${n}</i><span class="tl">${[[46, 8, 30, 16], [70, 12, 18, 0], [30, 22, 48, 0], [88, 0, 12, 0]][i].map((w, k) => `<b class="s${k % 3}" style="width:${w}%"></b>`).join('')}</span></span>`).join('')}
    <span class="kpis"><span><i>Простои за смену</i><b>38 мин</b></span><span><i>Риск отказа</i><b class="warn">Пресс 04</b></span></span><span class="wc-foot">${xChip(x)}</span></span></span>`;
};
XFR.kb = x => {
  const rev = /отзыв/.test((x.task + x.what).toLowerCase());
  if (rev) return `<span class="fr fr-kb"><span class="win-c"><span class="ch-top"><b>Отзывы · сегодня</b><i>12 новых</i></span>
    <span class="rv"><b>Гость, 2 дня назад</b>Долго несли горячее, но паста отличная.<span class="tg"><i>подача</i><i class="ok">кухня</i></span></span>
    <span class="rv ai"><b>Черновик ответа</b>Спасибо, что написали! Мы уже разобрали задержку с кухней и ждём вас снова.</span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
  return `<span class="fr fr-kb"><span class="win-c"><span class="kb-q"><i class="lens"></i>Как оформить возврат без чека?</span>
    <span class="kb-a"><b>Ответ</b>Примите заявление по форме 3, сверьте оплату по выписке и проведите возврат в течение 10 дней.<span class="cite">Регламент возвратов, п. 4.2</span></span>
    <span class="wc-foot">${xChip(x)}</span></span></span>`;
};
XFR.card = x => `<span class="fr fr-card"><span class="win-c"><span class="pimg"><i></i></span><b class="pn">${/лемана|строит/i.test(x.company) ? 'Смеситель для кухни, хром' : 'Магнит сувенирный, керамика'}</b>
  <span class="pa"><i>Материал</i><b>${/лемана/i.test(x.company) ? 'латунь' : 'керамика'}</b></span><span class="pa"><i>Размер</i><b>${/лемана/i.test(x.company) ? '22 см' : '7 × 5 см'}</b></span>
  ${xRows(3)}<span class="ready">Описание готово</span><span class="wc-foot">${xChip(x)}</span></span></span>`;

/* ---------- обложка ---------- */
function xKindFor(x, i) { return x.metric && (i % 7 === 3) ? 'typo' : xKind(x); }
function xCover(x, o) {
  o = o || {}; const ph = xPhoto(x), kind = o.kind || xKindFor(x, o.i || 0), h = xHash(x.id);
  const tone = o.tone || (kind === 'cam' || kind === 'signal' ? 'dark' : ['dark', 'light'][(h + (o.i || 0)) % 2]);
  if (ph) return `<span class="cv photo" style="background-image:url('${ph}')"></span>`;
  if (kind === 'typo') return `<span class="cv s-${x.sector} ${tone} lay-typo"><span class="cv-bg"></span><span class="typo"><span class="ty-k">${esc(XSHORT[x.sector])}</span><span class="ty-n" style="--fs:${Math.min(30, Math.round(150 / Math.max(4, (x.kind === 'demo' ? (x.metric.from + x.metric.to + x.unit).length + 2 : x.metric.value.length))))}">${xBig(x)}</span><span class="ty-l">${esc(x.kind === 'demo' ? x.metricName : x.metric.label)}</span></span><span class="cv-grain"></span></span>`;
  return `<span class="cv s-${x.sector} ${tone} k-${kind} lay-${o.lay || 'ab'[h % 2]}"><span class="cv-bg"></span><span class="fw">${XFR[kind](x, {live:!!o.live})}</span><span class="cv-grain"></span></span>`;
}

/* ---------- плашка ---------- */
const XLIVE = ['chat', 'call', 'doc', 'chart'];
function xTile(x, i, size, deep, live) {
  const kind = xKindFor(x, i), cap = `<span class="xt-cap"><b>${xWho(x)}</b><span>${x.kind === 'demo' ? '<i>демо</i>' : ''}${esc(x.task)}</span></span>`;
  const hasNum = x.metric && kind !== 'typo';
  return `<button class="tile xt ${size}${hasNum ? ' has-num' : ''}" style="--i:${i}" data-a="xopen" data-id="${esc(x.id)}"${deep ? ' tabindex="-1" data-deep="1"' : ''} aria-label="${xWho(x)}: ${esc(x.task)}${x.kind === 'demo' ? ', демонстрационный кейс' : ''}. Открыть кейс">
    <span class="xt-in">${xCover(x, {i, kind, live: live && XLIVE.includes(kind)})}</span>
    ${hasNum ? `<span class="xt-num">${xBig(x)}</span>` : ''}${cap}</button>`;
}
const XH = {'x-s':250, 'x-m':310, 'x-l':390}, XSIZES = ['x-m', 'x-l', 'x-s', 'x-m', 'x-s', 'x-l', 'x-m', 'x-s'], XTOP = [0, -150, -60, -200, -90, -30];
/* стена главной: шесть колонок, каждая заполнена ниже края затухания, плашка уходит в самую короткую колонку */
function xWall() {
  const list = xAll(), cols = 6, out = Array.from({length:cols}, () => []), hs = XTOP.slice(); let i = 0, live = 0;
  while (Math.min(...hs) < 1560 && i < list.length * 2) {
    const x = list[i % list.length], size = XSIZES[i % XSIZES.length], k = i < cols ? i : hs.indexOf(Math.min(...hs));
    const isLive = live < Math.floor(i / 3) + 1 && XLIVE.includes(xKindFor(x, i)) && i % 2 === 0;
    if (isLive) live++;
    out[k].push(xTile(x, i, size, hs[k] > 1240, isLive)); hs[k] += XH[size] + 10; i++;
  }
  return out.map(c => `<div class="xw-col">${c.join('')}</div>`).join('');
}

/* ---------- главная ---------- */
const XSUG = (() => { const seen = new Set(), out = []; [...PAIN_TOP.map(k => PAIN[k]), ...HINTS, ...Object.keys(PAIN).filter(k => !PAIN_TOP.includes(k)).map(k => PAIN[k])].forEach(t => { if (!seen.has(t)) { seen.add(t); out.push(t); } }); return out; })();
const XSUG_ID = Object.fromEntries(Object.entries(PAIN).map(([k, v]) => [v, k]));
function xSuggest(q) {
  q = (q || '').trim().toLowerCase(); if (!q) return XSUG.slice(0, 6);
  const words = q.split(/[^a-zа-яё0-9]+/).filter(w => w.length > 2).map(w => w.slice(0, Math.max(3, w.length - 2))), p = parsePhrase(q);
  return XSUG.map(t => { const l = t.toLowerCase(); let s = words.filter(w => l.includes(w)).length * 2; if (p.id && XSUG_ID[t] === p.id) s += 3; if (l.indexOf(q) >= 0) s += 4; return [t, s]; })
    .filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(a => a[0]);
}
V.home = () => { const ex = calc('requests-assistant', 125000), s = sols['requests-assistant']; return `
  <section class="wall xwall" aria-label="Кейсы внедрений и поиск задачи">
    <div class="win-rail"><div class="win xwin" id="win">
      <div class="win-art"><span class="wa-glow"></span><span class="cv-grain"></span><h1>Где ИИ окупится у вас?</h1><p class="win-sub">Покажем, что уже внедряют в вашей отрасли, посчитаем окупаемость в рублях и подберём проверенных исполнителей.</p></div>
      <div class="win-body">
        <form class="find" data-f="search" role="search">
          <label class="sr" for="find">Опишите задачу своими словами</label>
          <svg class="lens" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input id="find" type="text" data-bind="phrase" value="${esc(S.phrase)}" placeholder="${HINTS[0]}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="xsug" aria-autocomplete="list"${S.err ? ' aria-invalid="true" aria-describedby="find-err"' : ''}>
          <button type="submit" aria-label="Найти задачу">${ICON.go}</button>
        </form>
        <ul class="xsug" id="xsug" role="listbox" aria-label="Популярные задачи" hidden></ul>
        ${S.err ? `<p class="win-err" id="find-err" role="alert">${esc(S.err)}</p>` : ''}
        <div class="win-more"><div class="win-cta"><button class="btn white" data-a="know">Знаю, что нужно</button><button class="btn" data-a="dontknow">Не знаю, с чего начать</button></div></div>
      </div>
    </div></div>
    <div class="xw-cols">${xWall()}</div>
    <div class="xw-more"><button class="btn primary lg" data-a="casesFor">Листать дальше <span class="sr">: все кейсы с фильтром по отраслям</span>${ICON.go}</button></div>
  </section>
  <section class="sec xsec" id="how"><div class="sec-in how">
    <div>
      <p class="x-eyebrow">Как это работает</p>
      <h2>От задачи до исполнителя за три шага</h2>
      <ol class="steps">
        <li><span class="n">01</span><div><b>Опишите задачу</b><span>Одной фразой или тремя ответами. Сервис соберёт из этого бриф, понятный исполнителю.</span></div></li>
        <li><span class="n">02</span><div><b>Получите прогноз в рублях</b><span>Сколько денег возвращает внедрение и за сколько месяцев окупается. Считаем по проектам из базы. По замыслу результат каждого проекта подтверждает сам заказчик через месяц после запуска, в прототипе база демонстрационная.</span></div></li>
        <li><span class="n">03</span><div><b>Выберите до ${({2:'двух', 3:'трёх', 4:'четырёх'})[MAXP] || MAXP} исполнителей</b><span>Каждый прошёл отбор: реестры, слово прежних заказчиков, письменная проба, разговор. Ваш контакт увидит только тот, кого выберете вы.</span></div></li>
      </ol>
      <button class="btn primary lg" data-a="know">Описать задачу</button>
    </div>
    <div class="sample" aria-label="Пример прогноза">
      <span class="tag-demo">Пример прогноза · сеть мини-отелей, заявки в мессенджерах</span>
      <div><p class="k">Компания теряет</p><p class="v">около ${rub(ex.loss)} <small>в месяц</small></p></div>
      <hr>
      <div><p class="k">Внедрение может вернуть</p><p class="v">${range(ex.ret[0], ex.ret[1])} <small>в месяц</small></p></div>
      <hr>
      <div><p class="k">Окупится за</p><p class="v">${monthsText(ex.pay[0], ex.pay[1])}</p></div>
      <p class="k">Работа стоит ${range(s.price.min, s.price.max)}. Цифры из демонстрационной базы прототипа.</p>
    </div>
  </div></section>
  <section class="sec tight xsec"><div class="sec-in who2">
    <div><h2>Внедряете ИИ? В реестр попадают через отбор</h2><p>Четыре этапа, около 75 минут. Запросы приходят с готовым брифом, каждый получают максимум ${MAXP}. Реестр по замыслу ведёт Ассоциация цифрового развития Краснодарского края.</p></div>
    <button class="btn white lg" data-a="role" data-r="performer">Я исполнитель</button>
  </div></section>`; };

/* ---------- подсказки под полем: появляются по нажатию на поле ---------- */
let xSugI = -1, xSugT = null;
function xSugDraw(open) {
  const ul = document.getElementById('xsug'), inp = document.getElementById('find'), w = document.getElementById('win'); if (!ul || !inp) return;
  const items = open ? xSuggest(inp.value) : [];
  if (!items.length) { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); if (w) w.classList.remove('sugg'); xSugI = -1; return; }
  if (xSugI >= items.length) xSugI = items.length - 1;
  ul.innerHTML = `<li class="xsug-h" role="presentation">${inp.value.trim() ? 'Похожие задачи' : 'Часто ищут'}</li>` + items.map((t, i) => `<li role="option" id="xsug-${i}" class="xsug-o${i === xSugI ? ' on' : ''}" aria-selected="${i === xSugI}" data-t="${esc(t)}"><svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>${esc(t)}</li>`).join('');
  ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); if (w) w.classList.add('sugg');
  if (xSugI >= 0) inp.setAttribute('aria-activedescendant', 'xsug-' + xSugI); else inp.removeAttribute('aria-activedescendant');
}
function xSugPick(t) { S.phrase = t; const inp = document.getElementById('find'); if (inp) inp.value = t; xSugDraw(false); F.search(); }
document.addEventListener('focusin', e => { if (e.target.id === 'find') { clearTimeout(xSugT); xSugI = -1; xSugDraw(true); } });
document.addEventListener('focusout', e => { if (e.target.id === 'find') { clearTimeout(xSugT); xSugT = setTimeout(() => xSugDraw(false), 160); } });
document.addEventListener('input', e => { if (e.target.id === 'find') { xSugI = -1; xSugDraw(true); } });
/* нажатие по подсказке не отнимает фокус у поля, поэтому список не прячется раньше нажатия */
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.xsug-o')) e.preventDefault(); });
document.addEventListener('click', e => { const o = e.target.closest && e.target.closest('.xsug-o'); if (o) xSugPick(o.dataset.t); });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'find') return; const ul = document.getElementById('xsug'); if (!ul) return; const n = ul.querySelectorAll('.xsug-o').length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (ul.hidden) { xSugDraw(true); return; } if (!n) return; e.preventDefault(); xSugI = e.key === 'ArrowDown' ? (xSugI + 1) % n : (xSugI <= 0 ? n - 1 : xSugI - 1); xSugDraw(true); }
  else if (e.key === 'Enter' && !ul.hidden && xSugI >= 0) { e.preventDefault(); const o = document.getElementById('xsug-' + xSugI); if (o) xSugPick(o.dataset.t); }
  else if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); xSugDraw(false); }
});

/* ---------- раскрытый кейс: отдельный корневой узел поверх страницы ---------- */
const XC = {id:null, list:null, frame:0, back:null};
const XFRAMES = ['Обложка', 'Было и стало', 'Как это работает', 'Результат'];
function xFrame(x, i) {
  if (i === 0) return xCover(x, {kind:xKind(x), live:XLIVE.includes(xKind(x)), lay:'a', tone:'dark'});
  if (i === 3) return xCover(x, {kind:x.metric ? 'typo' : xKind(x), tone:'light', lay:'b'});
  const bg = `<span class="cv-bg"></span><span class="cv-grain"></span>`;
  if (i === 1) {
    const before = x.kind === 'demo' ? [`${x.metric.from} ${esc(x.unit)}`, esc(x.metricName)] : [esc(x.task), 'задача, которую решали'];
    const after = x.kind === 'demo' ? [`${x.metric.to} ${esc(x.unit)}`, OUT[x.outcome]] : x.metric ? [esc(x.metric.value), esc(x.metric.label)] : [esc(x.tech.join(', ')), 'что внедрили'];
    return `<span class="cv s-${x.sector} light fr-ba">${bg}<span class="ba"><span class="ba-c"><i>Было</i><b class="${x.kind === 'market' ? 'txt' : ''}">${before[0]}</b><em>${before[1]}</em></span><span class="ba-arr">${XARR}</span><span class="ba-c now"><i>Стало</i><b class="${x.kind === 'market' && !x.metric ? 'txt' : ''}">${after[0]}</b><em>${after[1]}</em></span>${x.kind === 'demo' ? `<span class="ba-bars"><span style="--w:100%"></span><span class="now" style="--w:${Math.max(3, Math.round(x.fact / Math.max(x.base, x.fact) * 100))}%"></span></span>` : ''}</span></span>`;
  }
  const src = x.kind === 'demo' ? (sols[x.solution].systems.slice(0, 2).join(', ') || 'Данные компании') : (x.sector === 'medicine' ? 'Записи и снимки' : x.sector === 'agro' ? 'Поля и техника' : 'Данные компании');
  const mid = x.kind === 'demo' ? sols[x.solution].title : (x.tech[0] || 'Модель');
  const out = x.kind === 'demo' ? (x.metricName) : x.task;
  return `<span class="cv s-${x.sector} dark fr-how">${bg}<span class="how3"><span class="hn"><i>01 · откуда</i><b>${esc(src)}</b></span><span class="hl"></span><span class="hn ai"><i>02 · что работает</i><b>${esc(mid)}</b></span><span class="hl"></span><span class="hn"><i>03 · что меняется</i><b>${esc(out)}</b></span></span></span>`;
}
function xCaseHtml(x) {
  const list = XC.list, k = list.indexOf(x.id), p = x.kind === 'demo' ? perf[x.performer] : null, sec = XSEC[x.sector];
  return `<div class="xc-scrim" data-a="xclose"></div>
  <div class="xc-box" role="dialog" aria-modal="true" aria-labelledby="xc-h">
    <div class="xc-media">
      <div class="xc-stage" id="xc-stage">${xFrame(x, XC.frame)}</div>
      <div class="xc-strip" role="group" aria-label="Кадры кейса">${XFRAMES.map((f, i) => `<button class="xc-th${i === XC.frame ? ' on' : ''}" data-a="xframe" data-i="${i}" aria-pressed="${i === XC.frame}" aria-label="Кадр: ${f}"><span class="xc-thi">${xFrame(x, i)}</span><span class="xc-tl">${f}</span></button>`).join('')}</div>
      <p class="xc-ill">Кадры собраны по описанию кейса. Это иллюстрация, а не снимок системы компании.</p>
    </div>
    <aside class="xc-side">
      <div class="xc-nav"><button class="xc-r" data-a="xprev" aria-label="Предыдущий кейс"${k <= 0 ? ' disabled' : ''}>${ICON.left}</button><button class="xc-r flip" data-a="xnext" aria-label="Следующий кейс"${k >= list.length - 1 ? ' disabled' : ''}>${ICON.left}</button><span class="sp"></span><button class="xc-r x" data-a="xclose" aria-label="Закрыть кейс">${ICON.close}</button></div>
      <p class="xc-who">${xWho(x)}<span>${esc(sec ? sec.name : '')}</span></p>
      <h2 id="xc-h">${esc(x.task)}</h2>
      ${x.metric ? `<div class="xc-big"><b>${xBig(x)}</b><span>${esc(x.kind === 'demo' ? x.metricName : x.metric.label)}</span></div>` : ''}
      <p class="xc-what">${esc(x.what)}</p>
      <div class="xc-res"><i>Результат</i><p>${esc(x.result)}</p></div>
      ${x.kind === 'market' ? `<dl class="xc-src">
        ${x.source_url ? `<div><dt>Источник</dt><dd><a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">${esc(x.source_name || 'публикация')}${x.year ? ', ' + esc(x.year) : ''}<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 9l6-6M4 3h5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span class="sr"> (откроется в новой вкладке)</span></a>${x.source_title ? `<small>${esc(x.source_title)}</small>` : ''}</dd></div>` : ''}
        ${x.implementer ? `<div><dt>Внедрял</dt><dd>${esc(x.implementer)}</dd></div>` : ''}
      </dl>${x.note ? `<p class="xc-note">Оговорка: ${esc(x.note)}</p>` : ''}` : p ? `<div class="xc-perf"><span class="xc-av" aria-hidden="true">${esc(p.name.replace(/^(Студия|Бюро|Мастерская|Агентство|Лаборатория|Команда|Инженерное бюро)\s+/, '').charAt(0))}</span><div><b>${esc(p.name)}</b><i>Исполнитель демо-кейса · ${esc(p.city)}</i></div>
        <dl><div><dt>Срок проекта</dt><dd>${x.days} ${plural(x.days, 'день', 'дня', 'дней')}</dd></div><div><dt>Стоимость</dt><dd>${rub(x.sum)}</dd></div></dl></div>` : ''}
      ${x.tech.length ? `<div class="xc-tags" aria-label="Технологии">${x.tech.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="xc-foot"><button class="btn primary lg xc-want" data-a="xwant">Хочу себе такое же</button>
      <p class="xc-honest">${x.kind === 'market' ? 'Открытый кейс рынка по публикации, компания не является клиентом Маршрута.' : 'Демонстрационный кейс, компания и цифры выдуманы.'}</p></div>
    </aside>
  </div>`;
}
function xRoot() { let r = document.getElementById('xcase'); if (!r) { r = document.createElement('div'); r.id = 'xcase'; r.className = 'xc'; document.body.appendChild(r); } return r; }
function xDraw(focusSel) {
  const x = xById(XC.id), r = xRoot(); if (!x) return;
  r.innerHTML = xCaseHtml(x); r.hidden = false;
  const el = focusSel && r.querySelector(focusSel); (el && !el.disabled ? el : r.querySelector('.xc-r.x')).focus({preventScroll:true});
}
function xOpen(id, list) {
  XC.id = id; XC.frame = 0; XC.list = list || xAll().map(x => x.id); XC.back = id;
  document.documentElement.classList.add('xc-lock'); xDraw(); const r = xRoot(); r.classList.remove('in'); void r.offsetWidth; r.classList.add('in');
}
function xClose(keepFocus) {
  const r = document.getElementById('xcase'); if (!r || r.hidden) return; r.hidden = true; r.innerHTML = ''; document.documentElement.classList.remove('xc-lock');
  if (keepFocus) return; const t = document.querySelector(`.tile[data-id="${XC.back}"]`) || document.querySelector(`.tile[data-id="${XC.id}"]`);
  if (t) { if (t.getAttribute('tabindex') === '-1') t.dataset.tmpTab = '1'; t.focus({preventScroll:true}); }
}
A.xopen = d => { const ids = [...document.querySelectorAll('#app .tile[data-id]')].map(e => e.dataset.id).filter((v, i, a) => a.indexOf(v) === i); xOpen(d.id, ids.length ? ids : null); };
A.xclose = () => xClose();
A.xprev = () => { const k = XC.list.indexOf(XC.id); if (k > 0) { XC.id = XC.list[k - 1]; XC.frame = 0; xDraw('[data-a="xprev"]'); } };
A.xnext = () => { const k = XC.list.indexOf(XC.id); if (k < XC.list.length - 1) { XC.id = XC.list[k + 1]; XC.frame = 0; xDraw('[data-a="xnext"]'); } };
A.xframe = d => { XC.frame = +d.i; const x = xById(XC.id), st = document.getElementById('xc-stage'); if (st) st.innerHTML = xFrame(x, XC.frame);
  document.querySelectorAll('.xc-th').forEach((b, i) => { b.classList.toggle('on', i === XC.frame); b.setAttribute('aria-pressed', i === XC.frame); }); };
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
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('.xc-strip')) { e.key === 'ArrowLeft' ? A.xprev() : A.xnext(); }
});
/* плашка, которой фокус вернули после закрытия кейса, снова уходит из обхода, если она под окном */
document.addEventListener('focusout', e => { const t = e.target; if (t.dataset && t.dataset.tmpTab) { delete t.dataset.tmpTab; } });

/* ---------- лента кейсов с фильтром по отраслям ---------- */
S.xsec = ''; S.xmenu = false;
WIDTH.cases = 'xcases';
A.casesFor = d => { const id = d && d.id && XSEC[d.id] ? d.id : ''; S.xsec = id; S.xmenu = false; if (S.view !== 'cases') go('cases', 'customer'); else render(true); };
A.xmenu = () => { S.xmenu = !S.xmenu; render(); if (S.xmenu) { const el = document.querySelector('.xf-o.on') || document.querySelector('.xf-o'); if (el) el.focus(); } };
A.xsec = d => { S.xsec = d.id || ''; S.xmenu = false; render(); const b = document.querySelector('[data-a="xmenu"]'); if (b) b.focus(); window.scrollTo(0, 0); };
A.xreset = () => { S.xsec = ''; S.xmenu = false; render(); const b = document.querySelector('[data-a="xmenu"]'); if (b) b.focus(); };
function xCols(list, cols, start) {
  const out = Array.from({length:cols}, () => []), hs = new Array(cols).fill(0);
  list.forEach((x, n) => { const i = start + n, size = XSIZES[(i * 5 + 1) % XSIZES.length], k = hs.indexOf(Math.min(...hs)); out[k].push(xTile(x, i, size, false, false)); hs[k] += XH[size]; });
  return out.map(c => `<div class="xw-col">${c.join('')}</div>`).join('');
}
V.cases = () => {
  const all = xAll(), sel = S.xsec, own = sel ? all.filter(x => x.sector === sel) : all;
  const near = sel && own.length < 3 ? all.filter(x => (XNEAR[sel] || []).includes(x.sector)) : [];
  const count = id => all.filter(x => x.sector === id).length, cases = n => n + ' ' + plural(n, 'кейс', 'кейса', 'кейсов');
  const nm = own.filter(x => x.kind === 'market').length;
  return `<div class="xl-head">
      <h1>${sel ? esc(XSEC[sel].name) : 'Что уже внедряют компании'}</h1>
      <p>${sel ? `${cases(own.length)} в отрасли: ${[nm ? nm + ' ' + plural(nm, 'открытый кейс', 'открытых кейса', 'открытых кейсов') + ' рынка' : '', own.length - nm ? (own.length - nm) + ' ' + plural(own.length - nm, 'демонстрационный', 'демонстрационных', 'демонстрационных') : ''].filter(Boolean).join(' и ')}.` : `${cases(all.length)}: открытые кейсы рынка с источниками и демонстрационные примеры.`} Откройте кейс, чтобы увидеть задачу, результат и источник.</p>
    </div>
    <div class="xf" role="group" aria-label="Фильтр по отрасли">
      <div class="xf-in">
        <button class="xf-b${sel ? ' set' : ''}" data-a="xmenu" aria-expanded="${S.xmenu}" aria-controls="xf-list"><span class="xf-k">Отрасль</span>${sel ? `<b>${esc(XSHORT[sel])}</b>` : '<b>Все</b>'}<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        ${sel ? `<button class="xf-x" data-a="xreset" aria-label="Сбросить фильтр">${ICON.close}<span>Сбросить</span></button>` : ''}
        ${S.xmenu ? `<div class="xf-list" id="xf-list" role="menu">
          <button class="xf-o${!sel ? ' on' : ''}" role="menuitemradio" aria-checked="${!sel}" data-a="xsec" data-id=""><span>Все отрасли</span><i>${all.length}</i></button>
          ${SECTORS.map(s => `<button class="xf-o${sel === s.id ? ' on' : ''}" role="menuitemradio" aria-checked="${sel === s.id}" data-a="xsec" data-id="${s.id}"><span>${esc(s.name)}</span><i>${count(s.id)}</i></button>`).join('')}
        </div>` : ''}
      </div>
    </div>
    ${own.length ? `<div class="xl-wall">${[4, 3, 2].map(n => `<div class="xl-cols c${n}">${xCols(own, n, 0)}</div>`).join('')}</div>` : ''}
    ${near.length ? `<div class="xl-near"><h2>${own.length ? 'Близкие отрасли' : 'В этой отрасли кейсов пока нет'}</h2><p>${own.length ? 'Кейсов в отрасли мало, поэтому показываем соседние' : 'Показываем ближайшие'}: ${(XNEAR[sel] || []).map(id => esc(XSEC[id].name.toLowerCase())).join(' и ')}.</p></div>
      <div class="xl-wall">${[4, 3, 2].map(n => `<div class="xl-cols c${n}">${xCols(near, n, 3)}</div>`).join('')}</div>` : ''}
    <div class="xl-end"><div><h2>Не нашли свой случай?</h2><p>Опишите задачу своими словами: посчитаем окупаемость и подберём до ${MAXP} исполнителей из реестра.</p></div><button class="btn white lg" data-a="know">Описать задачу</button></div>`;
};
/* лента рисует плашки в трёх раскладках сразу, видна одна: убираем скрытые из обхода клавиатурой */
const xRender0 = render;
render = function (top) { xRender0(top); if (S.view === 'home') setTimeout(() => { if (S.view === 'home') tuneWall(); }, calm ? 0 : 1150); document.querySelectorAll('.xl-cols').forEach(c => { const hid = getComputedStyle(c).display === 'none'; c.querySelectorAll('.tile').forEach(t => { if (hid) t.setAttribute('tabindex', '-1'); else t.removeAttribute('tabindex'); }); }); };
window.addEventListener('resize', () => { if (S.view === 'cases') document.querySelectorAll('.xl-cols').forEach(c => { const hid = getComputedStyle(c).display === 'none'; c.querySelectorAll('.tile').forEach(t => { if (hid) t.setAttribute('tabindex', '-1'); else t.removeAttribute('tabindex'); }); }); }, {passive:true});
document.addEventListener('click', e => { if (!S.xmenu || S.view !== 'cases') return; if (e.target.closest && e.target.closest('.xf')) return; S.xmenu = false; render(); });
document.addEventListener('keydown', e => {
  if (S.view !== 'cases' || !S.xmenu) return; const r = document.getElementById('xcase'); if (r && !r.hidden) return;
  if (e.key === 'Escape') { S.xmenu = false; render(); const b = document.querySelector('[data-a="xmenu"]'); if (b) b.focus(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const o = [...document.querySelectorAll('.xf-o')], i = o.indexOf(document.activeElement); if (!o.length) return; e.preventDefault(); o[(i + (e.key === 'ArrowDown' ? 1 : o.length - 1)) % o.length].focus(); }
});
