/* ---------- данные, состояние, расчёты, навигация ---------- */
const D = /*DATA*/null;
/* открытые кейсы рынка с источниками, фотографии для плашек, резиденты ассоциации с её сайта */
const MARKET = /*MARKET*/[];
const PHOTOS = /*PHOTOS*/{};
const ACKK = /*ACKK*/[];
const CTEXT = /*CTEXT*/{};
const VIZ = /*VIZ*/{}; /* цифра для обложки кейса: id -> {kind, big, from, cap, dir, soft, motif} */
const QBANK = /*QBANK*/null; /* банк вопросов брифа: {tasks:{id:[q1,q2,q3], other:[...]}, common:{start, company, role, budget, loss}} */ /* понятные подписи кейсов: id -> {brand, headline, what_short, hover, points, caveat} */
const SECTORS = [
  {id:'agro', name:'АПК и сельское хозяйство', ind:['agro']}, {id:'tourism', name:'Туризм, отели, рестораны', ind:['hospitality']},
  {id:'trade', name:'Торговля', ind:['trade']}, {id:'industry', name:'Производство', ind:['manufacturing', 'food']},
  {id:'medicine', name:'Медицина', ind:['medicine']}, {id:'construction', name:'Стройка и недвижимость', ind:['construction']},
  {id:'logistics', name:'Логистика и склады', ind:['logistics']}, {id:'it', name:'Услуги и ИТ', ind:['services']}
];
const MAXP = 4; /* сколько предложений исполнителей получает заказчик: решение капитана от 12 декабря (в условии кейса 2-3) */
const sols = Object.fromEntries(D.solutions.map(s => [s.id, s]));
const inds = Object.fromEntries(D.industries.map(i => [i.id, i]));
const perf = Object.fromEntries(D.performers.map(p => [p.id, p]));
const nf = new Intl.NumberFormat('ru-RU');
const rub = n => nf.format(Math.round(n)) + ' ₽';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const low = s => s.charAt(0).toLowerCase() + s.slice(1);
const num = n => String(n).replace('.', ',');
const weeksWord = n => { const a = n % 10, b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? 'неделя' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'недели' : 'недель'); };
const range = (a, b) => a === b ? rub(a) : nf.format(a) + ' - ' + rub(b);
const rangeShort = (a, b) => b >= 1e6 ? num(Math.round(a / 1e5) / 10) + '-' + num(Math.round(b / 1e5) / 10) + ' млн ₽' : Math.round(a / 1000) + '-' + Math.round(b / 1000) + ' тыс. ₽';
const short = n => n >= 1e6 ? num(Math.round(n / 1e5) / 10) + ' млн ₽' : Math.round(n / 1000) + ' тыс. ₽';
const plural = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };

const PEOPLE = [{l:'1-2 человека',v:1.5},{l:'3-5 человек',v:4},{l:'6-10 человек',v:8},{l:'Больше 10',v:15}];
const LOSS = [{l:'До 50 тысяч ₽',v:30000},{l:'От 50 до 200 тысяч ₽',v:125000},{l:'От 200 до 500 тысяч ₽',v:350000},{l:'Больше 500 тысяч ₽',v:700000}];
const SUM = ['До 150 тысяч ₽','150-500 тысяч ₽','500 тысяч - 1 млн ₽','Больше 1 млн ₽'];
const KIND = {studio:'Компания', specialist:'Специалист на ИП'};
const OUT = {full:'цель достигнута', partial:'цель достигнута частично', missed:'цель не достигнута'};
const PAIN = {
  'requests-assistant':'Поздно отвечаем на заявки и теряем клиентов', 'orders-to-1c':'Вручную переносим заказы в 1С', 'docs-recognition':'Вбиваем накладные и акты руками',
  'receivables':'Клиенты платят с опозданием', 'call-analytics':'Не знаем, как менеджеры говорят с клиентами', 'knowledge-assistant':'Сотрудники спрашивают одно и то же',
  'product-cards':'Карточки для маркетплейсов делаем вручную', 'demand-forecast':'Производим или закупаем лишнее, списываем остатки', 'quality-vision':'Пропускаем брак на линии',
  'equipment-monitoring':'Оборудование встаёт без предупреждения', 'field-monitoring':'Поздно замечаем проблемы на полях'
};
const PAIN_TOP = ['requests-assistant', 'orders-to-1c', 'docs-recognition', 'demand-forecast', 'receivables', 'call-analytics'];
const DEADLINE = ['Как можно скорее', 'В ближайшие три месяца', 'В этом году', 'Пока присматриваюсь'];
const BMIN = 50000, BMAX = 3000000;

const newBrief = () => ({industry:null, city:'', systems:[], deadline:null, comment:''});
const S = {
  role:'customer', view:'home', stack:[], phrase:'', note:'', err:'',
  industry:null, task:null, via:null, caseId:null, guessed:false, scanned:false, seen:false, loss:undefined, lossPick:null, lossOwn:'', painPick:null, painAll:false,
  budget:{mode:null, lo:0, hi:0, own:''}, brief:newBrief(), auto:{}, edit:null, lossDraft:'',
  picks:null, pickNote:'', form:{contact:'', words:''}, formErr:'',
  request:null, linkCopied:false, hpos:0, hseq:0, scanT:null, navAt:0, avoid:null,
  me:null, demo:{}, sel:null, openReq:null,
  offer:{price:'', weeks:'', goal:'', sprice:'', sterm:'', credit:true, questions:''}, offerErr:''
};

/* ---------- расчёты ---------- */
const round1000 = n => Math.max(1000, Math.round(n / 1000) * 1000);
const months = n => Math.max(0.1, Math.round(n * 10) / 10); /* до десятой доли месяца: число на экране совпадает с калькулятором */
const monthsText = (a, b) => { if (a > 36) return 'дольше 3 лет'; const hi = b > 36 ? 'дольше 3 лет' : num(b) + ' мес.'; return a === b ? num(a) + ' мес.' : num(a) + ' - ' + hi; };
function calc(task, loss) {
  const s = sols[task];
  if (loss == null) return {loss:null, ret:null, pay:null};
  const ret = [round1000(loss * s.share.min / 100), round1000(loss * s.share.max / 100)];
  return {loss, ret, pay:[months(s.price.min / ret[1]), months(s.price.max / ret[0])]};
}
const casesOf = (task, pid) => D.cases.filter(c => c.solution === task && (!pid || c.performer === pid));
function ranked(task, industry, firstId) {
  return D.performers.filter(p => p.solutions.includes(task)).map(p => {
    const cs = casesOf(task, p.id);
    return {p, score: cs.length * 2 + cs.filter(c => c.outcome === 'full').length + (industry && p.industries.includes(industry) ? 1.5 : 0) + (p.id === firstId ? 100 : 0)};
  }).sort((a, b) => b.score - a.score).map(x => x.p);
}
function market() { const firstId = S.caseId ? D.cases.find(c => c.id === S.caseId).performer : null; return ranked(S.task, S.industry || S.brief.industry, firstId); }
function defaultPicks() { const list = market().filter(p => p.id !== S.avoid), own = list.filter(p => casesOf(S.task, p.id).length); return (own.length ? own : list).slice(0, 3).map(p => p.id); }
function parsePhrase(text) {
  const t = text.toLowerCase(); let best = null, score = 0;
  const hit = k => new RegExp('(^|[^a-zа-яё0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t);
  for (const s of D.solutions) { const n = s.keywords.filter(hit).length; if (n > score) { score = n; best = s.id; } }
  return {id:best, score};
}
function money(v) {
  let t = String(v).toLowerCase().replace(/\s+/g, ''); const unit = /млн|миллион|тыс/.test(t);
  /* без слов тыс и млн точка или запятая перед тройкой цифр это разделитель тысяч: 120.000, 1,250,000 */
  if (!unit) t = t.replace(/(\d)[.,](?=\d{3}(?:\D|$))/g, '$1');
  const m = t.match(/\d+(?:[.,]\d+)?/); if (!m) return 0;
  return Math.round(parseFloat(m[0].replace(',', '.')) * (/млн|миллион/.test(t) ? 1e6 : /тыс/.test(t) ? 1e3 : 1));
}
/* разбор описания: сейчас по словам, дальше это работа языковой модели */
/* границы слова без просмотра назад (?<!): его не понимает WebKit на iOS ниже 16.4. Амо не в слове само, айко не в Майкоп, почт не в почти */
const SYS_WORDS = [['1С', /1[сc](?![a-zа-яё])/i], ['WhatsApp', /whatsapp|ватсап|вотсап|вацап/i], ['Telegram', /telegram|телеграм/i], ['Битрикс24', /битрикс|bitrix/i], ['amoCRM', /amo\s?crm|(?:^|[^а-яёa-z])амо(?![а-яёa-z])/i], ['Excel', /excel|эксел/i], ['МойСклад', /мойсклад|Мой\s?Склад/], ['iiko', /iiko|(?:^|[^а-яё])айко(?![а-яё])/i], ['Почта', /почт(?!и(?![а-яё])|ен)/i], ['Маркетплейсы', /маркетплейс|ozon|озон|wildberries|вайлдбер/i]];
const CITY_WORDS = [['Краснодар', /краснодар(?!ск)/i], ['Сочи', /сочи/i], ['Анапа', /анап/i], ['Новороссийск', /новоросс/i], ['Геленджик', /геленджик/i], ['Армавир', /армавир/i], ['Ейск', /ейск/i], ['Туапсе', /туапсе/i], ['Адлер', /адлер/i], ['Тимашёвск', /тимаш[её]вск/i], ['Крымск', /крымск/i], ['Кореновск', /кореновск/i], ['Славянск-на-Кубани', /славянск/i], ['Динская', /динск/i], ['Тихорецк', /тихорецк/i], ['Лабинск', /лабинск/i]];
const IND_WORDS = [['hospitality', /отел|гостиниц|хостел|гостев|ресторан|кафе|общепит/i], ['food', /пекарн|хлеб|выпечк|молоч|консерв|кондитер|мясн|переработ/i], ['agro', /хозяйств|агро|ферм|урожа|посев|теплиц/i], ['manufacturing', /завод|производств|цех|станк|станок/i], ['trade', /магазин|опт|розниц|склад|маркетплейс|салон мебел/i], ['logistics', /перевоз|логист|доставк|транспортн/i], ['construction', /стро[ий]/i], ['medicine', /клиник|стоматолог|медцентр|медицин/i], ['services', /салон|автосервис|фитнес|школ|учебн|услуг/i]];
function extract(text) { const b = S.brief; S.auto = {};
  const sys = SYS_WORDS.filter(x => x[1].test(text)).map(x => x[0]); if (sys.length) { b.systems = sys; S.auto.systems = true; }
  const city = CITY_WORDS.find(x => x[1].test(text)); if (city) { b.city = city[0]; S.auto.city = true; }
  const ind = IND_WORDS.find(x => x[1].test(text)); if (ind && inds[ind[0]]) { b.industry = ind[0]; S.auto.industry = true; } }
/* бюджет: ползунок идёт по логарифмической шкале от 50 тысяч до 3 миллионов */
const pos2rub = p => { const v = BMIN * Math.pow(BMAX / BMIN, p / 100), step = v < 300000 ? 10000 : v < 1000000 ? 50000 : 100000; return Math.round(v / step) * step; };
const rub2pos = v => Math.max(0, Math.min(100, Math.round(Math.log(v / BMIN) / Math.log(BMAX / BMIN) * 100)));
function budgetText(b) { b = b || S.budget; return b.mode === 'range' ? range(pos2rub(b.lo), pos2rub(b.hi)) : b.mode === 'own' && b.own.trim() ? b.own.trim() : null; }
function histogram() {
  const n = 16, bars = new Array(n).fill(0);
  D.cases.forEach(c => { const i = Math.min(n - 1, Math.floor(rub2pos(c.sum) / 100 * n)); bars[i]++; });
  return bars;
}
/* бриф: восемь полей, полнота считается по заполненным */
function briefFields() {
  const s = sols[S.task], b = S.brief;
  return [
    {k:'task', l:'Задача', v:s.title, fixed:true, auto:S.guessed},
    {k:'loss', l:'Потери в месяц', v:S.loss != null ? (LOSS[S.lossPick] ? low(LOSS[S.lossPick].l) + ', в расчёте берём ' + rub(S.loss) : rub(S.loss)) : null},
    {k:'budget', l:'Бюджет', v:budgetText()},
    {k:'industry', l:'Отрасль', v:(S.industry || b.industry) ? inds[S.industry || b.industry].name : null, auto:S.auto.industry},
    {k:'city', l:'Город или район', v:b.city.trim() || null, auto:S.auto.city},
    {k:'systems', l:'Программы в работе', v:b.systems.length ? b.systems.join(', ') : null, auto:S.auto.systems},
    {k:'deadline', l:'Когда запускать', v:b.deadline != null ? DEADLINE[b.deadline] : null},
    {k:'comment', l:'Своими словами', v:(b.comment || '').trim() || null}
  ];
}
const briefScore = () => briefFields().filter(f => f.v).length;

function dueText() {
  const d = new Date(); let n = 0; while (n < 2) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n++; }
  return 'до ' + ['воскресенья', 'понедельника', 'вторника', 'среды', 'четверга', 'пятницы', 'субботы'][d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const fmtDate = d => d.getDate() + ' ' + MONTHS[d.getMonth()];
function workday(n) { const d = new Date(); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) k++; } return d; }
function plusMonths(n) { const d = new Date(); d.setMonth(d.getMonth() + n); return d; }
function newSel() { return {st:['doing', 'todo', 'todo', 'todo'], app:{inn:'', tasks:[], cases:[{what:''}, {what:''}, {what:''}], person:'', deputy:'', consent:false}, appErrs:null,
  refs:null, refOpen:null, refDraft:null, refErr:'', refFail:'', sample:{price:'', weeks:'', goal:'', questions:'', answer:'', scheme:''}, sampleErrs:null, sampleRes:null, slot:null, moved:false, talk:null, detail:false, appeal:false}; }

/* ---------- навигация ---------- */
function syncUrl() { try { history.replaceState({n:S.hpos}, '', S.role === 'performer' ? '#ispolnitelyam' : location.pathname + location.search); } catch (e) {} }
function stopScan() { if (S.scanT) { clearTimeout(S.scanT); S.scanT = null; } }
/* уход с экрана сканирования не оставляет его в истории: назад с любого шага ведёт на осмысленный экран */
/* каждая запись истории помнит свой экран: тогда кнопки браузера назад и вперёд ведут туда же, куда вели шаги */
const NAVH = {};
const navKeep = () => { NAVH[S.hpos] = [S.view, S.role, S.stack.slice()]; };
function navTo(n) { const h = NAVH[n]; if (!h) return false; stopScan(); S.navAt = Date.now();
  S.hpos = n; S.view = h[0]; S.role = h[1]; S.stack = h[2].slice(); S.edit = null; S.err = ''; syncUrl(); render(true); return true; }
function go(view, role) { const fromScan = S.view === 'scan'; stopScan(); S.navAt = Date.now();
  if (!fromScan) { navKeep(); S.stack.push([S.view, S.role]); S.hpos = ++S.hseq; try { history.pushState({n:S.hpos}, ''); } catch (e) {} }
  S.view = view; if (role) S.role = role; navKeep(); syncUrl(); render(true); }
function swap(view) { stopScan(); S.navAt = Date.now(); S.view = view; navKeep(); render(true); }
function back() { stopScan(); S.navAt = Date.now(); const e = S.stack.pop(); if (e) { S.view = e[0]; S.role = e[1]; } else S.view = S.role === 'performer' ? 'pHome' : 'home'; S.edit = null; S.err = ''; navKeep(); syncUrl(); render(true); }
/* стрелка Назад в шапке идёт через историю браузера, когда текущая запись истории наша: так стрелка и кнопка браузера не расходятся */
function uiBack() { let ours = false; try { ours = S.stack.length > 0 && S.hpos > 0 && history.state && history.state.n === S.hpos; } catch (e) {} if (ours) history.back(); else back(); }
function fixPicks() { const list = market(); S.picks = (S.picks || []).filter(id => list.some(p => p.id === id)); if (!S.picks.length) S.picks = defaultPicks(); }
const weeksRange = s => s.weeks.min + '-' + s.weeks.max + ' ' + plural(s.weeks.max, 'неделя', 'недели', 'недель');
function resetPath() { S.industry = null; S.task = null; S.via = null; S.caseId = null; S.guessed = false; S.scanned = false; S.seen = false; S.loss = undefined; S.lossPick = null; S.lossOwn = ''; S.painPick = null; S.painAll = false; S.note = ''; S.err = '';
  S.budget = {mode:null, lo:0, hi:0, own:''}; S.brief = newBrief(); S.auto = {}; S.edit = null; S.lossDraft = ''; S.picks = null; S.avoid = null; S.pickNote = ''; S.form = {contact:S.form.contact, words:''}; S.formErr = ''; }
