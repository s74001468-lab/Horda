/* ---------- FE6: команды под задачу, страница компании, запрос цены, бриф глазами исполнителя ----------
   Экраны: V.fproj (список команд), V.fco (страница компании), V.fseen (так бриф видят исполнители).
   Выбор: S.fx.proj.chosen, окна S.fx.proj.dlg = {k:'ask'|'swap', id, why, txt, err}. Всё сохраняется в horda.request вместе с запросом.
   Классы этого файла начинаются с g. */

Object.assign(FOCUS, {fco:0, fseen:0});

/* знаки компаний: своя простая геометрия, у каждой свой цвет; viewBox 48 */
const G_MARK = {
  'p-polden':  ['#B87A06', '#FBF1DA', '<circle cx="24" cy="24" r="8.5"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'],
  'p-prichal': ['#1D5C8C', '#E3EEF6', '<rect x="8" y="14" width="32" height="5" rx="2.5"/><rect x="11" y="22" width="5" height="16" rx="2.5"/><rect x="21.5" y="22" width="5" height="16" rx="2.5"/><rect x="32" y="22" width="5" height="16" rx="2.5"/>'],
  'p-signal':  ['#7A3E9D', '#F1E7F7', '<circle cx="14" cy="34" r="4.5"/><path d="M14 22a12 12 0 0 1 12 12M14 11a23 23 0 0 1 23 23" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'],
  'p-akatsiya':['#7D7420', '#F2F0DC', '<circle cx="18" cy="19" r="7.5"/><circle cx="30" cy="19" r="7.5" fill-opacity=".62"/><circle cx="24" cy="30" r="7.5" fill-opacity=".38"/>'],
  'p-mayak':   ['#C0432B', '#FBE6E1', '<path d="M16 42h16l-3.5-24h-9z"/><rect x="17" y="7" width="14" height="8" rx="2"/><path d="M33 8l9-4v14l-9-4z" fill-opacity=".4"/>'],
  'p-step':    ['#9A5A2C', '#F6EADF', '<rect x="8" y="13" width="24" height="4.5" rx="2.25"/><rect x="15" y="22" width="25" height="4.5" rx="2.25"/><rect x="8" y="31" width="18" height="4.5" rx="2.25"/>'],
  'p-uchet':   ['#3443A8', '#E6E9F8', '<rect x="10" y="15" width="28" height="6" rx="3"/><rect x="10" y="27" width="28" height="6" rx="3"/>'],
  'p-zavod':   ['#4D5868', '#E9ECF1', '<path d="M8 39V22l10-7v7l10-7v7l12-7v24z"/><rect x="29" y="28" width="6" height="6" rx="1" fill="#fff"/>'],
  'p-pole':    ['#3C7D2A', '#E4F0DD', '<path d="M9 38l10-22M19 38l10-22M29 38l10-22" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'],
  'p-kontur':  ['#0F7A78', '#DDF1F0', '<path d="M24 8l13.9 8v16L24 40 10.1 32V16z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><circle cx="24" cy="24" r="4.5"/>'],
  'p-vysota':  ['#A8366F', '#F8E4EE', '<path d="M10 34l14-13 14 13" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="11" r="4"/>']
};
function gMark(p, size) { const m = G_MARK[p.id] || ['#3A4256', '#ECEEF3', '<circle cx="24" cy="24" r="10"/>'];
  return `<span class="gmk" style="--mc:${m[0]};--mb:${m[1]};--ms:${size || 60}px" aria-hidden="true"><svg viewBox="0 0 48 48" fill="currentColor">${m[2]}</svg></span>`; }
/* тип и короткое имя: Студия Полдень -> студия, Полдень */
function gName(p) { const m = p.name.match(/^(Инженерное бюро|Студия|Бюро|Мастерская|Агентство|Лаборатория|Команда)\s+(.+)$/); return m ? {type:m[1], short:m[2]} : {type:'Компания', short:p.name}; }
const gNeut = p => /бюро|агентство/i.test(gName(p).type);
const gGot = p => gNeut(p) ? 'получило' : 'получила';
const gCount = n => fxCap(FX_CARD_F[n] || String(n)) + ' ' + plural(n, 'команда', 'команды', 'команд');
const G_ARR = '<svg class="garr" viewBox="0 0 20 12" aria-hidden="true"><path d="M1 6h16M12.5 1.5L17 6l-4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const G_STAGES = ['Реестры', 'Слово заказчиков', 'Проба', 'Разговор'];

/* подбор: только компании, прошедшие реестры. Если по задаче их меньше четырёх, добираем соседями по отрасли и программам */
function defaultPicks() {
  const ok = p => p.kind !== 'specialist' && p.clean !== false && p.id !== S.avoid;
  const own = market().filter(ok), ind = S.industry || S.brief.industry, sys = S.brief.systems || [];
  const rest = D.performers.filter(p => ok(p) && !own.includes(p)).map(p => ({p, s:(ind && p.industries.includes(ind) ? 3 : 0) + p.stack.filter(x => sys.includes(x)).length + (sols[S.task] ? p.stack.filter(x => sols[S.task].systems.includes(x)).length * .5 : 0)}))
    .sort((a, b) => b.s - a.s).map(x => x.p);
  const withCases = own.filter(p => casesOf(S.task, p.id).length);
  return [...withCases, ...own.filter(p => !withCases.includes(p)), ...rest].slice(0, MAXP).map(p => p.id); }

/* ориентир цены и срока, как в отклике */
function gOffer(p, r, i) { const o = r.offers[p.id] || (r.offers[p.id] = mkOffer(p, r, i == null ? r.to.indexOf(p.id) : i)), hi = Math.round(o.price * 1.3 / 10000) * 10000, w2 = o.weeks + 2;
  return {o, price:rangeShort(o.price, hi), weeks:`${o.weeks}-${w2} ${plural(w2, 'неделя', 'недели', 'недель')}`}; }
const gProj = () => S.fx.proj || (S.fx.proj = {tab:'offers', chosen:null, open:{}});

/* было и стало одной строкой: крупно итог, мельче исходная цифра */
function gBA(c, big) { return `<span class="gba${big ? ' gba-l' : ''}"><span class="gba-from">${num(c.base)} ${esc(c.unit)}</span>${G_ARR}<b>${num(c.fact)} ${esc(c.unit)}</b></span>`; }
const G_OUTC = {full:'Цель достигнута', partial:'Цель достигнута частично', missed:'Цель не достигнута'};
/* отбор одной тонкой линией */
function gStages(m, cls) { const pr = fxProbe(m);
  return `<div class="gstg ${cls || ''}"><ol aria-label="Отбор: пройдено 4 этапа из 4">${G_STAGES.map(s => `<li><i aria-hidden="true"></i><span>${s}</span></li>`).join('')}</ol><p class="gstg-r gstg-${pr[0]}">${pr[1]}</p></div>`; }

/* ---------- строка команды ---------- */
function gRow(p, i) { const r = S.request, P = gProj(), of = gOffer(p, r, i), m = (r.match || {})[p.id] || 50, nm = gName(p), best = fxProjects(p, r)[0], same = best && best.solution === r.task;
  const chosen = P.chosen === p.id, dim = P.chosen && !chosen;
  return `<article class="frw grw${chosen ? ' on' : ''}${dim ? ' dim' : ''}" id="row-${p.id}" style="--i:${i}" aria-labelledby="rw-${p.id}">
    <div class="grw-top">${gMark(p, 60)}
      <div class="grw-id"><h3 id="rw-${p.id}">${esc(nm.short)}</h3><p class="grw-k">${esc(nm.type)}, ${esc(p.city)}</p><p class="grw-ab">${esc(p.about)}</p></div>
      <div class="frw-m grw-m"><b>${m}%</b><i class="grw-bar" aria-hidden="true"><i style="width:${m}%"></i></i><span>совпадение с брифом</span></div></div>
    <div class="grw-mid">
      <dl class="grw-q"><div><dt>Ориентир цены</dt><dd>${of.price}</dd></div><div><dt>Ориентир срока</dt><dd>${of.weeks}</dd></div></dl>
      ${best ? `<div class="grw-pj"><p class="grw-pk">${same ? 'Похожий проект' : 'Ближайший проект'}</p>${gBA(best)}<p class="grw-pc">${esc(fxLow(best.metric))}, ${esc(best.client)}</p></div>`
        : `<div class="grw-pj grw-pj0"><p class="grw-pk">Похожий проект</p><p class="grw-pc">Проектов по этой задаче в базе пока нет</p></div>`}
    </div>
    ${gStages(fxProbeScore(p), 'grw-stg')}
    ${chosen ? `<div class="grw-ok" role="status" tabindex="-1"><b>${FX_CHK}Цена запрошена</b><span>${esc(p.name)} ${gGot(p)} ваш контакт и пришлёт точную цену и срок в течение рабочего дня. Контакт сохранён. Команды демонстрационные, поэтому звонка не будет.</span></div>` : ''}
    <div class="grw-a"><span class="fdemo">демо</span><span class="sp"></span>
      <button class="btn fbtn fbtn-q" data-a="gOpen" data-id="${p.id}" aria-describedby="rw-${p.id}">Подробнее</button>
      ${chosen ? `<button class="btn fbtn fbtn-q" data-a="gSwap" data-id="${p.id}">Сменить команду</button>`
        : dim ? '' : `<button class="btn primary fbtn" data-a="gAsk" data-id="${p.id}" aria-describedby="rw-${p.id}">Запросить цену</button>`}</div>
  </article>`; }

V.fproj = () => { const r = S.request; if (!r) return `<div class="fpage fcol"><h1>Запроса пока нет</h1>${fxNext('know', 'Описать задачу')}</div>`;
  const P = gProj(), list = r.to.map(id => perf[id]).filter(Boolean), n = list.length, at = r.at instanceof Date ? r.at : new Date(r.at || Date.now());
  return `<div class="fpage fproj gproj${fxA()}">
  <p class="feye">Бриф от ${fmtDate(at)}: ${esc(fxLow(r.title || taskLabel(r.task)))}</p>
  <div class="ftabs" role="tablist" aria-label="Разделы запроса">
    <button role="tab" id="tab-offers" aria-selected="${P.tab === 'offers'}" aria-controls="tp" data-a="fxTab" data-id="offers">Команды <span>${n}</span></button>
    <button role="tab" id="tab-brief" aria-selected="${P.tab === 'brief'}" aria-controls="tp" data-a="fxTab" data-id="brief">Бриф</button>
    <span class="sp"></span><button class="link freset" data-a="resetRequest">Начать заново</button></div>
  <div id="tp" role="tabpanel" aria-labelledby="tab-${P.tab}">
  ${P.tab === 'offers' ? `<div class="fof-head"><h1>${gCount(n)} ${Math.max(0, ...list.map(p => (r.match || {})[p.id] || 0)) >= 50 ? 'под вашу задачу' : 'с опытом в соседних задачах'}</h1>
      <p>${n === 2 ? 'Обе прошли' : 'Все прошли'} отбор, бриф уже у них. Сравните подход и похожие проекты, у одной команды запросите точную цену.</p></div>
    <div class="frws grws">${list.map(gRow).join('')}</div>
    <p class="fnote gnote">Команды и их проекты демонстрационные. В рабочей версии команда отвечает в течение рабочего дня. ${list.every(p => ((r.match || {})[p.id] || 0) >= 50) ? 'В список попадают команды с совпадением от 50%.' : 'Команд с совпадением от 50% меньше двух, поэтому показаны две самые близкие.'} Совпадение с брифом считаем по задаче, подтверждённым проектам, отрасли и программам.</p>
    <p class="fof-foot"><button class="link" data-a="asPerformer">Как ваш бриф видят исполнители</button><button class="link freset" data-a="resetRequest">Начать заново</button></p>`
  : `<h1 class="sr">Бриф</h1><div class="fbr-cards fbr-one">${fxCards(true)}</div><p class="fnote">Правки сохраняются в этом браузере вместе с запросом. <button class="link" data-a="resetRequest">Начать заново</button></p>`}
  </div></div>${gDlg()}${fxModal()}`; };
A.fxTab = d => { gProj().tab = d.id; S.fx.edit = null; S.fx.modal = null; render(); focusId('tab-' + d.id); };

/* ---------- страница компании ---------- */
A.gOpen = d => { const P = gProj(); P.co = d.id; P.ret = d.id; P.dlg = null; go('fco', 'customer'); };
const G_STG_TEXT = p => [
  p.clean ? 'ИНН сверен с реестрами судов и долгов: замечаний нет.' : 'В реестрах есть замечания, сервис их разбирает.',
  'Два прошлых заказчика ответили на пять вопросов о работе команды.',
  'Письменный ответ на выдуманный запрос оценил коллега из реестра.',
  'Двадцать минут по видео, один сценарий для всех команд.'];
function gTile(c, r) { const same = c.solution === r.task, parts = c.client.split(', ');
  return `<li class="gpt${c.outcome === 'missed' ? ' gpt-x' : ''}">
    <p class="gpt-k">${esc(sols[c.solution] ? sols[c.solution].title : '')}${same ? '<span class="gpt-same">ваша задача</span>' : ''}</p>
    ${gBA(c, true)}
    <p class="gpt-m">${esc(c.metric)}, цель ${num(c.target)} ${esc(c.unit)}</p>
    <p class="gpt-c">${esc(parts[0])}${parts[1] ? `, ${esc(parts.slice(1).join(', '))}` : ''}<br><span>${esc(inds[c.industry] ? inds[c.industry].name : '')}</span></p>
    <p class="gpt-o gpt-${c.outcome}"><i aria-hidden="true"></i>${G_OUTC[c.outcome]}</p></li>`; }
V.fco = () => { const r = S.request, P = gProj(), p = r && perf[P.co];
  if (!p) return `<div class="fpage fcol"><h1>Команда не найдена</h1>${fxNext('myRequest', 'К командам')}</div>`;
  const nm = gName(p), m = (r.match || {})[p.id] || 50, of = gOffer(p, r), pr = fxProjects(p, r), probe = fxProbe(fxProbeScore(p)), chosen = P.chosen === p.id, other = P.chosen && !chosen ? perf[P.chosen] : null;
  const ck = p.checked ? new Date(p.checked + 'T12:00:00') : null, st = G_STG_TEXT(p);
  return `<div class="fpage gco${fxA()}">
  <button class="gco-back" data-a="back">${ICON.left}<span>К командам</span></button>
  <header class="gco-head">${gMark(p, 112)}
    <div class="gco-id"><p class="gco-k">${esc(nm.type)}, ${esc(p.city)}</p><h1>${esc(nm.short)}</h1><p class="gco-ab">${esc(p.about)}</p>
      <p class="gco-f">На рынке ${num(p.years)} ${plural(Math.ceil(p.years), 'год', 'года', 'лет')}. Работает с программами: ${esc(p.stack.join(', '))}.</p></div>
  </header>
  <section class="gco-fit" aria-labelledby="gco-fit-h">
    <div class="gco-m"><b>${m}%</b><i class="grw-bar" aria-hidden="true"><i style="width:${m}%"></i></i><span id="gco-fit-h">совпадение с брифом</span></div>
    <ul class="gco-why">${fxWhy(p, r).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  </section>
  <section class="gco-offer" aria-labelledby="gco-of-h"><h2 id="gco-of-h">Ориентир для вашей задачи</h2>
    <dl><div><dt>Цена</dt><dd>${of.price}</dd></div><div><dt>Срок</dt><dd>${of.weeks}</dd></div>${casesOf(r.task, p.id).some(c => c.outcome === 'full') ? `<div class="gco-goal"><dt>Берётся достичь</dt><dd>${esc(fxCap(of.o.goal))}</dd></div>` : ''}</dl>
    <p>Точную цену и срок команда пришлёт после запроса, когда увидит ваш контакт и задаст вопросы.</p></section>
  <section class="gco-sel" aria-labelledby="gco-sel-h"><div class="gco-sh"><h2 id="gco-sel-h">Как команда прошла отбор</h2>${ck ? `<span>Проверено ${fmtDate(ck)}</span>` : ''}</div>
    <ol class="gco-stg">${G_STAGES.map((s, i) => `<li><i aria-hidden="true">${FX_CHK}</i><b>${s}</b><span>${st[i]}</span></li>`).join('')}</ol>
    <p class="gco-res gstg-${probe[0]}">Итог пробы: ${esc(low(probe[1].replace(/^Проба: /, '')))}</p></section>
  <section class="gco-pr" aria-labelledby="gco-pr-h"><div class="gco-sh"><h2 id="gco-pr-h">Проекты команды</h2><span>${pr.length} ${plural(pr.length, 'проект', 'проекта', 'проектов')}</span></div>
    ${pr.length ? `<ul class="gpts">${pr.map(c => gTile(c, r)).join('')}</ul>` : '<p class="gco-none">Проектов в базе пока нет.</p>'}
    <p class="fnote">Команда и проекты демонстрационные: цифры взяты из демонстрационной базы, ссылок на заказчиков нет.</p></section>
  </div>
  <div class="gdock" role="region" aria-label="Запрос цены"><div class="gdock-in">${gMark(p, 40)}
    <p class="gdock-t"><b>${esc(nm.short)}</b><span>${chosen ? 'Цена запрошена, ждите ответа в течение рабочего дня' : other ? `Цена уже запрошена у команды ${esc(gName(other).short)}` : `Ориентир цены <span class="nw">${of.price}</span>`}</span></p>
    ${chosen ? `<button class="btn fbtn fbtn-q" data-a="gSwap" data-id="${p.id}">Сменить команду</button>`
      : other ? `<button class="btn fbtn fbtn-q" data-a="gSwap" data-id="${other.id}">Сменить команду</button>`
      : `<button class="btn primary fbtn" data-a="gAsk" data-id="${p.id}">Запросить цену</button>`}
  </div></div>${gDlg()}`; };

/* ---------- окна: запрос цены и смена команды ---------- */
let G_RET = null;
A.gAsk = d => { const P = gProj(); G_RET = document.activeElement; P.dlg = {k:'ask', id:d.id}; render(); focusId('gdlg-go'); };
A.gSwap = d => { const P = gProj(); G_RET = document.activeElement; P.dlg = {k:'swap', id:d.id, why:'', txt:'', err:''}; render(); const el = document.querySelector('.gdlg input'); if (el) el.focus(); };
function gRefocus(sel) { let el = sel ? document.querySelector(sel) : null;
  if (!el && G_RET && G_RET.dataset && G_RET.dataset.a) el = document.querySelector(`[data-a="${G_RET.dataset.a}"][data-id="${CSS.escape(G_RET.dataset.id || '')}"]`);
  G_RET = null; if (el) el.focus({preventScroll:true}); }
A.gDlgX = () => { gProj().dlg = null; render(); gRefocus(); };
A.gAskOk = () => { const P = gProj(), r = S.request, id = P.dlg.id; P.chosen = id; r.opened = {[id]:true}; P.dlg = null; G_RET = null; render();
  const ok = document.querySelector(S.view === 'fproj' ? `#row-${id} .grw-ok` : '.gdock [data-a="gSwap"]'); if (ok) ok.focus({preventScroll:S.view !== 'fproj'}); };
C.gWhy = el => { const g = gProj().dlg; g.why = el.value; g.err = ''; render(); const x = g.why === 'other' ? document.getElementById('gwhy-t') : document.querySelector(`.gdlg input[value="${el.value}"]`); if (x) x.focus(); };
A.gSwapOk = () => { const P = gProj(), g = P.dlg, r = S.request;
  if (!g.why) { g.err = 'Выберите причину: команда узнает, почему вы ушли.'; render(); const x = document.querySelector('.gdlg input'); if (x) x.focus(); return; }
  if (g.why === 'other' && !String(g.txt || '').trim()) { g.err = 'Напишите причину в паре слов.'; render(); focusId('gwhy-t'); return; }
  r.swaps = (r.swaps || []).concat({from:g.id, why:g.why === 'other' ? String(g.txt).trim() : G_WHY.find(x => x[0] === g.why)[1], at:new Date().toISOString()});
  P.chosen = null; r.opened = {}; P.dlg = null; render(); gRefocus(`[data-a="gAsk"][data-id="${g.id}"]`); };
const G_WHY = [['price', 'Не устроила цена'], ['time', 'Не устроил срок'], ['call', 'Не дозвонились'], ['other', 'Другое']];
function gDlg() { const P = gProj(), g = P.dlg, r = S.request; if (!g || !r || !perf[g.id]) return ''; const p = perf[g.id], of = gOffer(p, r), n = r.to.length - 1;
  if (g.k === 'ask') return `<div class="fmodal gdlg" role="dialog" aria-modal="true" aria-labelledby="fm-h"><div class="fmodal-bg" data-a="gDlgX"></div>
    <div class="fmodal-box"><button class="fround fm-x" data-a="gDlgX" aria-label="Закрыть, вернуться к сравнению">${ICON.close}</button>
      <div class="gdlg-id">${gMark(p, 52)}<div><p>${esc(gName(p).type)}, ${esc(p.city)}</p><h2 id="fm-h">Запросить цену у команды ${esc(gName(p).short)}?</h2></div></div>
      <dl class="gdlg-q"><div><dt>Ориентир цены</dt><dd>${of.price}</dd></div><div><dt>Ориентир срока</dt><dd>${of.weeks}</dd></div></dl>
      <ul class="gdlg-l"><li>Команда получит ваш контакт и пришлёт точную цену и срок в течение рабочего дня.</li>
        <li>${n === 1 ? 'Вторая команда остаётся' : `Остальные ${FX_CARD_F[n] || n} ${plural(n, 'команда остаётся', 'команды остаются', 'команд остаются')}`} в подборе.</li>
        <li>Договор вы подписываете с командой напрямую.</li></ul>
      <p class="gdlg-n">Запрос цены уходит одной команде, чтобы вам не звонили все сразу.</p>
      <div class="facts"><button class="btn fbtn fbtn-q" data-a="gDlgX">Вернуться к сравнению</button><button class="btn primary fbtn" id="gdlg-go" data-a="gAskOk">Запросить цену</button></div></div></div>`;
  return `<div class="fmodal gdlg" role="dialog" aria-modal="true" aria-labelledby="fm-h" aria-describedby="gdlg-d"><div class="fmodal-bg" data-a="gDlgX"></div>
    <div class="fmodal-box"><button class="fround fm-x" data-a="gDlgX" aria-label="Закрыть, оставить как есть">${ICON.close}</button>
      <h2 id="fm-h">Точно сменить команду?</h2>
      <p class="gdlg-p" id="gdlg-d">${esc(p.name)} уже ${gGot(p)} ваш контакт. Мы сообщим ${gNeut(p) ? 'ему' : 'ей'}, что вы выбрали другую команду.</p>
      <fieldset class="gdlg-f"><legend>Почему меняете</legend><div class="fopts" role="radiogroup" aria-label="Причина" aria-required="true">${G_WHY.map((w, i) => fo({name:'gwhy', value:w[0], on:g.why === w[0], text:w[1], c:'gWhy', i})).join('')}</div>
        ${g.why === 'other' ? `<div class="fo-field"><label class="sr" for="gwhy-t">Своя причина</label><input id="gwhy-t" type="text" data-bind="fx.proj.dlg.txt" value="${esc(g.txt)}" placeholder="Например, нашли команду сами" maxlength="140" autocomplete="off"${g.err ? ' aria-invalid="true" aria-describedby="gdlg-e"' : ''}></div>` : ''}</fieldset>
      ${g.err ? `<p class="err ferr" id="gdlg-e" role="alert">${esc(g.err)}</p>` : ''}
      <div class="facts"><button class="btn fbtn fbtn-q" data-a="gDlgX">Оставить как есть</button><button class="btn primary fbtn" id="gdlg-go" data-a="gSwapOk">Сменить команду</button></div></div></div>`; }
/* Escape из общего обработчика окон: наше окно закрываем своим путём */
A.fmClose = (orig => function () { const P = S.fx && S.fx.proj; if (P && P.dlg) return A.gDlgX(); return orig.apply(this, arguments); })(A.fmClose);
document.addEventListener('input', e => { if (e.target.id === 'gwhy-t') { const g = gProj().dlg; if (g && g.err) { g.err = ''; const er = document.getElementById('gdlg-e'); if (er) er.remove(); e.target.removeAttribute('aria-invalid'); } } });

/* ---------- так бриф видят исполнители ---------- */
A.asPerformer = () => { if (!S.request) return A.myRequest(); go('fseen', 'customer'); };
A.gWords = () => { const P = gProj(); P.words = !P.words; render(); focusId('gsb-w'); };
const gMask = c => { const d = String(c || '').replace(/\D/g, ''); if (/@/.test(c)) return 'почта ' + c.replace(/^(.).*(@.*)$/, '$1•••$2'); return d.length >= 10 ? '+7 ' + d.slice(-10, -7) + ' •••-••-' + d.slice(-2) : 'скрыт'; };
V.fseen = () => { const r = S.request; if (!r) return `<div class="fpage fcol"><h1>Запроса пока нет</h1>${fxNext('know', 'Описать задачу')}</div>`;
  const P = gProj(), n = r.to.length, at = r.at instanceof Date ? r.at : new Date(r.at || Date.now()), first = perf[r.to[0]], of = first ? gOffer(first, r, 0) : null;
  const ind = r.industry && inds[r.industry] ? inds[r.industry].name : secText(), start = ansText('start'), words = String(r.words || '').trim(), co = String(S.fx.company || '').trim(), phone = !/@/.test(r.contact || '');
  const rows = [['Задача', r.title || taskLabel(r.task)], ['Отрасль', ind || 'не указана'], ['Программы', r.systems.length ? r.systems.join(', ') : 'не указаны'], ['Бюджет', r.budget || 'не назван'], ['Срок старта', start || 'не указан'],
    ['Прогноз окупаемости', r.calc && r.calc.pay ? fxPayText(r.calc) : 'не посчитан'], ...(co ? [['Компания', co]] : [])];
  return `<div class="fpage gseen${fxA()}">
  <button class="gco-back" data-a="back">${ICON.left}<span>К командам</span></button>
  <h1>Так ваш бриф видят исполнители</h1>
  <p class="fsub">Его читают не больше ${FX_GEN_N[n] || n} ${plural(n, 'команды', 'команд', 'команд')}, прошедших отбор. Ваш контакт скрыт, пока вы сами не запросите цену у одной из них.</p>
  <article class="gsb" aria-labelledby="gsb-h"><header><p>Новый бриф от ${fmtDate(at)}</p><h2 id="gsb-h">${esc(fxCap(r.title || taskLabel(r.task)))}</h2></header>
    <dl class="gsb-l">${rows.map(x => `<div><dt>${x[0]}</dt><dd>${esc(fxCap(String(x[1])))}</dd></div>`).join('')}</dl>
    ${words ? `<div class="gsb-w"><button class="gsb-wb" id="gsb-w" data-a="gWords" aria-expanded="${!!P.words}" aria-controls="gsb-wt"><span>Описание заказчика</span>${FX_CARET}</button>${P.words ? `<p id="gsb-wt">${esc(words)}</p>` : ''}</div>` : ''}
  </article>
  <section class="gsn" aria-labelledby="gsn-h"><h2 id="gsn-h">Чего исполнитель не видит</h2>
    <p><b>${phone ? 'Ваш телефон' : 'Вашу почту'}</b><span>${esc(gMask(r.contact))}</span></p>
    <p class="gsn-n">Контакт откроется одной команде, когда вы нажмёте Запросить цену.</p></section>
  ${of ? `<section class="gans" aria-labelledby="gans-h"><h2 id="gans-h">Образец ответа исполнителя</h2>
    <dl><div><dt>Ориентир цены</dt><dd>${of.price}</dd></div><div><dt>Срок</dt><dd>${of.weeks}</dd></div>${first && casesOf(r.task, first.id).some(c => c.outcome === 'full') ? `<div class="gco-goal"><dt>Берётся достичь</dt><dd>${esc(fxCap(of.o.goal))}</dd></div>` : ''}</dl>
    <p>Так выглядит ответ каждой из ${FX_GEN_N[n] || n} ${plural(n, 'команды', 'команд', 'команд')}.</p></section>` : ''}
  <div class="facts gseen-a"><button class="btn primary fbtn" data-a="back">Вернуться к командам</button></div>
  </div>`; };

/* ---------- каркас: сохранение, возврат к строке, старые сохранения ---------- */
function gClean() { if (S.caseId && !D.cases.some(c => c.id === S.caseId)) S.caseId = null; const r = S.request; if (!r) return; r.to = (r.to || []).filter(id => perf[id] && perf[id].kind !== 'specialist');
  const P = gProj(); if (P.chosen && !r.to.includes(P.chosen)) P.chosen = null; P.dlg = null;
  /* список, сокращённый до сильных совпадений (r.trim), слабыми командами не добиваем */
  if (!r.trim && r.to.length < MAXP && sols[r.task]) { const keep = S.task; S.task = r.task; defaultPicks().forEach(id => { if (r.to.length < MAXP && !r.to.includes(id)) r.to.push(id); }); S.task = keep; }
  if (r.match && r.to.some(id => r.match[id] == null)) fxMatchAll(r); }
fxRestore = (orig => function (d) { orig(d); gClean(); S.picks = S.request ? S.request.to.slice() : S.picks; })(fxRestore);
gClean();
render = (orig => function (top) { orig(top);
  if (S.view === 'fco' && S.request) fxSave();
  const P = S.fx && S.fx.proj;
  if (S.view === 'fproj' && P && P.ret) { const id = P.ret; P.ret = null; const row = document.getElementById('row-' + id), b = row && row.querySelector('[data-a="gOpen"]');
    if (b) { b.scrollIntoView({block:'center'}); b.focus({preventScroll:true}); } else if (row) row.scrollIntoView({block:'start'}); }
  if (S.view !== 'fproj' && S.view !== 'fco' && P && P.dlg) P.dlg = null;
  document.body.classList.toggle('g-dock', S.view === 'fco');
})(render);
