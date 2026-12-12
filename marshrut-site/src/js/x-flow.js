/* ---------- путь заказчика, версия 12 ----------
   Один вопрос на экран. Задачи галочками с номерами, вопросы под главную задачу, бюджет, затем мягкий облик:
   срок старта, компания, роль, должность. Бриф карточками с тёмным прогнозом, контакт с кодом, исполнители строками.
   Запрос живёт в localStorage под ключом horda.request. Классы этого файла начинаются с f.
   Глобальные функции для других файлов: startFromSector, startKnow, startFromCase, savedRequest. Действия: A.know, A.dontknow, A.same, A.myRequest, A.resetRequest. */

/* отрасли: подписи из таблицы А4, предложный падеж для строк */
const FX_SEC = {agro:'Сельское хозяйство', tourism:'Гостиницы и рестораны', trade:'Торговля', industry:'Производство', medicine:'Медицина и клиники', construction:'Строительство и недвижимость', logistics:'Перевозки и склад', it:'ИТ и услуги для бизнеса'};
const FX_SEC_IN = {agro:'в сельском хозяйстве', tourism:'в гостиницах и ресторанах', trade:'в торговле', industry:'на производстве', medicine:'в медицине и клиниках', construction:'в строительстве и недвижимости', logistics:'в перевозках и на складах', it:'в ИТ и услугах для бизнеса'};
/* словарь синонимов: слово человека сводится к одной из восьми отраслей. Сначала список того, что честно не сводится */
const FX_SEC_NONE = /авто\s?сервис|автомастерск|авторемонт|кузов|шиномонтаж|автомойк|детейлинг|(^|\s)сто(\s|$)|тюнинг|автозапчаст|детск|детсад|садик|ясли/i;
const FX_SEC_WORDS = [
  ['tourism', /hotel|hostel|restaurant|cafe|отел|гостин|ресторан|кафе|кофейн|кофе|столов|бар(\s|$)|пиццер|суши|бургер|фастфуд|общепит|санатор|турбаз|база отдыха|глэмпинг|пансионат|хостел|туризм|туроператор|турагент|кейтеринг/i],
  ['medicine', /clinic|dental|клиник|стоматолог|лаборатор|больниц|медиц|медцентр|поликлин|ветеринар|ветклиник|зоо|аптек|косметолог|салон красоты|массаж|реабилит|диагност|оптик/i],
  ['agro', /агро|ферм|зерн|теплиц|животновод|сельск|урожа|птицефаб|свиновод|виноград|винодел|(^|\s)сад|питомник|элеватор|хозяйств|пасек|рыбовод|семен|молочн/i],
  ['trade', /shop|store|retail|магазин|(^|\s)опт|маркетплейс|дистриб|автосалон|торгов|розниц|бутик|ритейл|ozon|wildberries|вайлдбер|супермаркет|продаж/i],
  ['industry', /завод|цех|пищев|металл|производ|промышл|фабрик|мебел|типограф|пекарн|кондитер|мясокомбинат|упаковк|литей|сварк|деревообр|кирпич|бетон/i],
  ['construction', /стро[йи]|застройщ|(^|\s)жк(\s|$)|(^|\s)ук(\s|$)|ремонт квартир|ремонт|недвиж|девелоп|риелт|риэлт|управляющ|кровл|отделк|проектн|архитект|сантех|электромонтаж/i],
  ['logistics', /склад|доставк|транспорт|терминал|экспедиц|логист|перевоз|такси|груз|курьер|автопарк|(^|\s)порт|фулфилмент|почтов/i],
  ['it', /(^|\s)ит(\s|$)|айти|банк|финанс|консалт|агентств|энергосбыт|бухгалт|юрид|страхов|школ|учебн|образов|колл-центр|маркетинг|веб-студ|разработ|салон связи|связь|рекламн/i]];
function fxGuessSector(text) { const t = String(text || '').trim(); if (!t || FX_SEC_NONE.test(t)) return null; const m = FX_SEC_WORDS.find(x => x[1].test(t)); return m ? m[0] : null; }
const fxSecName = id => FX_SEC[id] || (SECTORS.find(s => s.id === id) || {}).name || '';
const fxSecOfInd = id => SECTORS.find(s => s.ind.includes(id)) || null;
const fxLow = s => /^[А-ЯЁ][а-яё]/.test(s) ? low(s) : s;
const fxLowList = s => s.split(', ').map(fxLow).join(', ');
const fxEscRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FX_CARD = {1:'один', 2:'два', 3:'три', 4:'четыре', 5:'пять', 6:'шесть', 7:'семь', 8:'восемь', 9:'девять'};
const FX_CARD_F = {1:'одна', 2:'две', 3:'три', 4:'четыре', 5:'пять', 6:'шесть', 7:'семь', 8:'восемь', 9:'девять'};
const fxOffers = n => (FX_CARD[n] || n) + ' ' + plural(n, 'предложение', 'предложения', 'предложений');
const fxCap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fxPerf = n => (FX_CARD[n] || n) + ' ' + plural(n, 'исполнитель', 'исполнителя', 'исполнителей');
const fxMeta = id => ((QBANK && QBANK.tasks_meta) || {})[id] || null;
const taskLabel = id => (fxMeta(id) || {}).label || (sols[id] ? sols[id].title : '');

const FX_CHK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.4 2.4 4.8-5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const FX_ARR = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const FX_PEN = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L6 13H3v-3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const FX_CARET = '<svg class="fsel-c" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const FX_MIC = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 9.5a5.5 5.5 0 0011 0M10 15v2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

/* ---------- состояние ---------- */
function fxNew() { return {qset:null, ownTask:'', tasks:[], ans:{}, own:{}, pre:{}, preHit:{}, seenQ:{}, skel:null, company:'', expInd:false, pos:null, ctx:null, edit:null, modal:null, snap:null, back:'',
  lossSrc:null, lossEdit:false, lossDraft:'', lossErr:'', code:{mode:'phone', phone:'', email:'', err:'', d:['', '', '', ''], hint:'', at:0}, proj:null}; }
const fxNk = () => ({sector:null, own:'', ownInd:null, ret:false, typed:'', near:false});
Object.assign(S, {nk:fxNk(), voice:'idle', p5preset:null, p5src:null, p5text:'', fx:fxNew(), eng:{company:'', name:'', phone:'', err:'', done:false}});
/* полоса прогресса: три равных отрезка (задача, детали, бриф); 0 значит экран без полосы */
Object.assign(FOCUS, {n1:0, n2:0, n3:0, engineer:0, fproj:0, describe:12, scan:22, pick5:33.4, fq1:42, fq2:51, fq3:60, loss:68, budget:68, fwhen:76, fcomp:83, frole:89, fpos:95, fgen:100, ready:100, contact:100, fcode:100});
const FX_SOFT = ['fwhen', 'fcomp', 'frole', 'fpos'];
resetPath = (orig => function () { orig(); Object.assign(S, {p5preset:null, p5src:null, p5text:''}); const c = S.fx.code; S.fx = fxNew(); S.fx.code.phone = c.phone; S.fx.code.email = c.email; S.fx.code.mode = c.mode; })(resetPath);

/* ---------- отрасль ---------- */
function curSec() {
  const n = S.nk;
  if (n.sector && n.sector !== 'own') return n.sector;
  if (n.sector === 'own' && n.ownInd) { const s = fxSecOfInd(n.ownInd); if (s) return s.id; }
  const ind = S.industry || S.brief.industry; if (ind) { const s = fxSecOfInd(ind); if (s) return s.id; }
  return null;
}
const secText = () => S.nk.sector === 'own' ? S.nk.own.trim() : fxSecName(curSec());
function fxSetSector(id) { const s = SECTORS.find(x => x.id === id); S.nk.sector = id; S.nk.own = ''; S.nk.ownInd = null; S.nk.typed = ''; S.nk.near = false;
  if (s && !(S.brief.industry && s.ind.includes(S.brief.industry))) S.brief.industry = s.ind.find(i => inds[i]) || null;
  S.industry = null; S.auto.industry = false; }
/* свободные слова человека: близкая отрасль или честное нет */
function fxSetWords(w) { w = String(w || '').trim(); const id = fxGuessSector(w);
  if (id) { fxSetSector(id); S.nk.typed = w; S.nk.near = true; return id; }
  S.nk = Object.assign(fxNk(), {sector:'own', own:w, typed:w}); S.brief.industry = null; S.industry = null; S.auto.industry = false; return null; }
/* выбор человека сильнее догадки по тексту; уточнение внутри той же сферы оставляем */
function applySector() { const n = S.nk, b = S.brief;
  if (n.sector && n.sector !== 'own') { const s = SECTORS.find(x => x.id === n.sector); if (s && !(b.industry && s.ind.includes(b.industry))) { b.industry = s.ind.find(i => inds[i]) || null; S.auto.industry = false; } }
  else if (n.sector === 'own' && n.ownInd && !b.industry) { b.industry = n.ownInd; S.auto.industry = false; } }
const fxChip = () => `<p class="fchip"><span>${esc(secText() || 'Отрасль не выбрана')}</span><button class="fchip-a" type="button" data-a="secChange">изменить</button></p>`;
A.secChange = () => { S.nk.ret = true; S.err = ''; pksReset('sec'); go('n1', 'customer'); };
/* строка о том, как поняли слова человека: ближе всего или кейсов нет */
function fxNearLine() { const n = S.nk;
  if (n.near && n.typed && n.sector && n.sector !== 'own') return `<div class="fnear"><p><b>${esc(fxCap(n.typed))}</b>: ближе всего ${esc(fxSecName(n.sector))}</p><button class="link fnear-a" data-a="secChange">Выбрать другую отрасль</button><small>В рабочей версии отрасль разбирает языковая модель.</small></div>`;
  if (n.sector === 'own' && n.own) return `<div class="fnear fnear-0"><p>По отрасли <b>${esc(n.own)}</b> открытых кейсов пока нет</p><button class="link fnear-a" data-a="secChange">Выбрать из списка</button><small>В рабочей версии отрасль разбирает языковая модель.</small></div>`;
  return ''; }

/* ---------- каркас: шапка, полоса, появление, мягкий облик ---------- */
let FX_ANIM = false;
const fxA = () => FX_ANIM ? ' fanim' : '';
renderNav = (orig => function () {
  document.body.classList.toggle('fx-soft', isFocus() && FX_SOFT.includes(S.view));
  if (!isFocus()) { document.body.classList.remove('fx-on'); return orig(); }
  document.body.classList.add('fx-on');
  const top = document.getElementById('top'), bar = document.getElementById('pbar'), p = FOCUS[S.view] || 0;
  top.className = 'top focus ftop';
  bar.className = 'pbar fbar'; bar.hidden = !p;
  if (p) { bar.innerHTML = [0, 1, 2].map(i => `<i><b style="width:${Math.max(0, Math.min(100, (p - i * 33.34) / 33.33 * 100)).toFixed(1)}%"></b></i>`).join(''); bar.setAttribute('aria-valuenow', Math.round(p)); }
  document.getElementById('foot').hidden = true;
  const hideBack = S.view === 'scan' || S.view === 'fgen';
  top.innerHTML = `<div class="top-in ftop-in">${hideBack ? '<span></span>' : `<button class="fround" data-a="back" aria-label="Назад">${ICON.left}</button>`}
    <button class="fbrand" data-a="home" aria-label="Хорда, прототип. На главную">${LOGO}<span>Хорда</span><em>прототип</em></button>
    <button class="fround" data-a="home" aria-label="Закрыть и вернуться на главную">${ICON.close}</button></div>`;
})(renderNav);
render = (orig => function (top) {
  if (S.view !== 'describe' && REC) voiceStop();
  if (S.fx.skel && S.fx.skel !== S.view) S.fx.skel = null;
  if (S.view !== 'ready' && S.view !== 'fproj') { S.fx.modal = null; S.fx.edit = null; S.fx.lossEdit = false; }
  FX_ANIM = !!top; orig(top); FX_ANIM = false;
  document.body.classList.toggle('fm-open', !!document.querySelector('#app .fmodal'));
  if (S.fx.skel === S.view && !S.scanT) S.scanT = setTimeout(() => { S.scanT = null; S.fx.skel = null; render(true); }, calm ? 250 : 700);
  if (S.view === 'fproj' && S.request) fxSave();
  fxTocSync(); fxCodeTick();
})(render);
const fxNext = (action, label, extra, off) => `<div class="facts">${extra || ''}<button class="btn primary fbtn" id="next" data-a="${action}"${off ? ' disabled aria-disabled="true"' : ''}>${label || 'Дальше'}${FX_ARR}</button></div>`;
const fxH = h => String(h).replace(/<mark>/g, '<span class="fk">').replace(/<\/mark>/g, '</span>');
const fxErr = id => S.err ? `<p class="err ferr" id="${id}" role="alert">${esc(S.err)}</p>` : '';

/* ---------- строки ответов ---------- */
function fo(o) {
  return `<label class="fo${o.sub ? ' fo2' : ''}${o.cls ? ' ' + o.cls : ''}" style="--i:${o.i || 0}"><input type="${o.type || 'radio'}" name="${o.name}" value="${esc(o.value)}" data-c="${o.c}"${o.data || ''}${o.on ? ' checked' : ''}><span class="fo-t">${o.text}${o.sub ? `<small>${o.sub}</small>` : ''}</span><i class="fo-m" aria-hidden="true">${o.mark || FX_CHK}</i></label>`;
}
function foOwn(o) {
  return `<label class="fo fo-own" style="--i:${o.i || 0}"><input type="${o.type || 'radio'}" name="${o.name}" value="__own" data-c="${o.c}"${o.data || ''}${o.on ? ' checked' : ''}><span class="fo-t">${o.text || 'Другое: впишу сам'}</span><i class="fo-p" aria-hidden="true">${o.mark || ICON.plus}</i></label>`;
}
/* вопросы из банка: id вида задача:ключ или start, role, size */
function qSpec(id) {
  const QB = QBANK || {tasks:{}, common:{}};
  if (id === 'start') return QB.common.start;
  if (id === 'role') return QB.common.role;
  if (id === 'size') return {key:'size', h:'Сколько человек <mark>работает</mark> в компании?', lab:'Сотрудников', type:'single', own:false, o:QB.common.company.size.o};
  const [set, key] = id.split(':'), list = QB.tasks[set] || QB.tasks.other;
  return list.find(q => q.key === key) || list[0];
}
const qsetId = () => { const t = (QBANK || {tasks:{}}).tasks; return S.fx.qset && t[S.fx.qset] ? S.fx.qset : t[S.task] ? S.task : 'other'; };
function qRows(id, cards) {
  const q = qSpec(id), multi = q.type === 'multi', a = S.fx.ans[id], t = multi ? 'checkbox' : 'radio', has = v => multi ? (a || []).includes(v) : a === v, data = ` data-q="${esc(id)}"`;
  const rows = q.o.slice(0, 4).map((o, i) => fo({name:'q-' + id, type:t, value:o[0], on:has(o[0]), text:esc(o[0]), sub:o[2] ? esc(o[2]) : '', c:'fo', data, i}));
  if (q.own) { rows.push(foOwn({name:'q-' + id, type:t, on:has('__own'), c:'fo', data, i:4}));
    if (has('__own')) rows.push(`<div class="fo-field"><label class="sr" for="own-input">Свой вариант</label><input id="own-input" type="text" data-bind="fx.own.${id}" value="${esc(S.fx.own[id] || '')}" placeholder="Впишите свой вариант" autocomplete="off" maxlength="140"></div>`); }
  return `<div class="fopts${cards ? ' fcards2' : ''}" role="${multi ? 'group' : 'radiogroup'}" aria-label="${esc(q.lab || 'Варианты')}">${rows.join('')}</div>`;
}
C.fo = el => { const id = el.dataset.q, q = qSpec(id), v = el.value, f = S.fx, had = !!document.getElementById('own-input');
  if (q.type === 'multi') { const a = f.ans[id] = (f.ans[id] || []).slice(), i = a.indexOf(v); if (el.checked && i < 0) a.push(v); if (!el.checked && i >= 0) a.splice(i, 1); }
  else f.ans[id] = v;
  if (v === '__own' || (had && q.type === 'single') || S.err) { S.err = ''; render(); if (v === '__own' && el.checked) focusId('own-input'); else { const x = document.querySelector(`[data-q="${CSS.escape(id)}"][value="${CSS.escape(v)}"]`); if (x) x.focus(); } } };
function ansText(id) { const q = qSpec(id), a = S.fx.ans[id], own = (S.fx.own[id] || '').trim();
  if (q.type === 'multi') { const l = (a || []).filter(x => x !== '__own'); if ((a || []).includes('__own') && own) l.push(own); return l.length ? l.join(', ') : null; }
  return a === '__own' ? own || null : a || null; }
function ansList(id) { const q = qSpec(id), a = S.fx.ans[id], own = (S.fx.own[id] || '').trim();
  if (q.type === 'multi') { const l = (a || []).filter(x => x !== '__own'); if ((a || []).includes('__own') && own) l.push(own); return l; }
  const v = a === '__own' ? own : a; return v ? [v] : []; }
function ansErr(id) { const q = qSpec(id), a = S.fx.ans[id], own = (S.fx.own[id] || '').trim();
  if (q.type === 'multi') { if (!a || !a.length) return 'Отметьте хотя бы один вариант или впишите свой.'; if (a.length === 1 && a[0] === '__own' && !own) return 'Впишите свой вариант или отметьте один из списка.'; return ''; }
  if (!a) return 'Выберите один вариант.'; if (a === '__own' && !own) return 'Впишите свой вариант.'; return ''; }
function fxFail(msg, sel) { S.err = msg; render(); const el = document.querySelector(sel || '#app .fo input'); if (el) el.focus(); }

/* ---------- входы ---------- */
function startFromSector(d) {
  d = d || {}; resetPath(); S.nk = fxNk(); S.form.words = '';
  if (d.id && SECTORS.some(s => s.id === d.id)) { fxSetSector(d.id); const ty = String(d.typed || '').trim(); if (ty) { S.nk.typed = ty; S.nk.near = true; } }
  else { const w = String(d.name || '').trim(); if (w) fxSetWords(w); }
  S.via = 'S'; if (!S.nk.sector) return go('n1', 'customer');
  go('n2', 'customer');
}
function startKnow(text) { resetPath(); S.nk = fxNk(); S.form.words = String(text || '').slice(0, 1000); S.via = 'A'; go('describe', 'customer'); }
A.know = () => startKnow(S.view === 'home' ? (S.phrase || '').trim() : '');
A.dontknow = () => { const w = S.view === 'describe' ? S.form.words : ''; resetPath(); S.form.words = w; S.nk = fxNk(); S.via = 'B'; pksReset('sec'); go('n1', 'customer'); };
/* строка на главной: отрасль ведёт на вопрос, задача на описание; это запасной путь, главная своя у владельца главной */
F.search = () => { const t = S.phrase.trim();
  if (!t) { S.err = 'Впишите отрасль или пару слов о задаче.'; render(); focusId('find'); return; }
  if (t.length < 40 && !textHits(t).length) return startFromSector({id:null, name:t});
  startKnow(t); };
A.quick = d => { resetPath(); S.via = 'Q'; S.task = d.id; S.p5preset = d.id; S.p5src = 'quick'; S.fx.tasks = [d.id]; startScan(); };

/* ---------- путь через отрасль ---------- */
V.n1 = () => { const cur = S.nk.sector && S.nk.sector !== 'own' ? S.nk.sector : '';
  return `<div class="fpage fcol${fxA()}">
  <h1>Чем занимается <span class="fk">ваша компания</span>?</h1>
  <p class="fsub">Найдите отрасль в списке или впишите свою.</p>
  <div class="fpks">${pickSearch({id:'sec', items:SECTORS.map(s => ({v:s.id, t:fxSecName(s.id)})), value:cur, ph:'Найти отрасль', act:'n1Pick', own:'Своя отрасль', label:'Отрасли', empty:'Такой отрасли нет в списке'})}</div>
  ${fxErr('n1-err')}</div>`; };
function n1done() { if (S.nk.ret) { S.nk.ret = false; uiBack(); } else go('n2'); }
A.n1Pick = d => { S.err = '';
  if (d.v === '__own') { const t = String(d.text || '').trim(); if (t.length < 2) return fxFail('Впишите отрасль парой слов или выберите из списка.', '#pks-sec'); fxSetWords(t); }
  else fxSetSector(d.v);
  pksReset('sec'); n1done(); };

V.n2 = () => `<div class="fpage fmid${fxA()}">
  ${fxNearLine() || fxChip()}
  <h1>Вы уже знаете, что хотите <span class="fk">улучшить</span>?</h1>
  <div class="fopts">
    <button class="fo fo-go fo-big" style="--i:0" data-a="n2yes"><span class="fo-t">Знаю, опишу задачу</span><i class="fo-m" aria-hidden="true">${FX_ARR}</i></button>
    <button class="fo fo-go fo-big" style="--i:1" data-a="n2no"><span class="fo-t">Пока нет, покажите примеры</span><i class="fo-m" aria-hidden="true">${FX_ARR}</i></button>
  </div></div>`;
A.n2yes = () => { S.via = 'A'; go('describe'); };
A.n2no = () => go('n3');

function n3list() { const sec = curSec(); return sec ? MARKET.filter(m => m.sector === sec) : MARKET.slice(); }
const fxBrand = m => (CTEXT[m.id] && CTEXT[m.id].brand) || m.company || '';
function fxCover(m, i) { const z = VIZ[m.id] || {}, ct = CTEXT[m.id] || {}, big = z.big || (m.metric && m.metric.value) || '', cap = z.cap || (m.metric && m.metric.label) || ct.headline || m.task || '';
  return `<div class="fmini fmini-${m.sector || 'x'}" style="--k:${i}"><span class="fmini-b">${esc(fxBrand(m))}</span>${big ? `<b>${esc(big)}</b>` : `<b class="fmini-w">${esc(ct.what_short || 'Внедрено')}</b>`}<span class="fmini-c">${esc(cap)}</span></div>`; }
V.n3 = () => { const sec = curSec(), none = S.nk.sector === 'own' && !sec, list = n3list(), withViz = list.filter(m => VIZ[m.id] && VIZ[m.id].big), pool = withViz.length >= 3 ? withViz : list, pick = sec ? pool.slice(0, 3) : pool.filter((m, i) => pool.findIndex(x => x.sector === m.sector) === i).slice(0, 3);
  return `<div class="fpage fwide2${fxA()}">
  ${S.nk.near ? fxNearLine() : none ? '' : `<p class="feye fcen">${esc(secText() || 'Все отрасли')}</p>`}
  <h1 class="fcen">${none ? `По отрасли ${esc(S.nk.own)} кейсов пока нет` : 'Как вы можете начать'}</h1>
  <p class="fsub fcen fn3-sub">${none ? 'Начните с одного из двух путей.' : 'Посмотрите, что уже работает у компаний отрасли, или пригласите инженера разобрать вашу.'}</p>
  ${none ? '<p class="fnote fcen">В рабочей версии отрасль разбирает языковая модель.</p>' : ''}
  <div class="fpaths">
    <article class="fpath fpath-dark" style="--i:0">
      <div class="ffan" aria-hidden="true">${pick.map(fxCover).join('')}</div>
      <p class="ftag2">${none ? 'Все отрасли' : 'Кейсы отрасли'}</p>
      <h2>${none ? 'Посмотрите внедрения в соседних отраслях' : 'Посмотрите, что уже внедрили в отрасли'}</h2>
      <p>Задача, что сделали и итог в цифрах. Подходящие кейсы сохраните в избранное.</p>
      <button class="btn fbtn fbtn-w" data-a="n3cases">${none ? 'Смотреть все кейсы' : 'Смотреть внедрения'}${FX_ARR}</button>
    </article>
    <div class="for" aria-hidden="true"><span>или</span></div>
    <article class="fpath fpath-doc" style="--i:1">
      <div class="fsheet" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <p class="ftag2">Разбор с инженером · платно</p>
      <h2>Разберите компанию с инженером</h2>
      <p>Инженер найдёт две-три задачи, где ИИ окупится первым, и скажет, где внедрять рано.</p>
      <button class="link flink-go" data-a="n3eng">${none ? 'Разобрать компанию с инженером' : 'Как проходит разбор'} <span aria-hidden="true">→</span></button>
    </article>
  </div></div>`; };
A.n3cases = () => { const sec = curSec() || '';
  if (typeof A.casesFor === 'function') return A.casesFor({id:sec, from:'path'});
  go('home', 'customer'); };
A.n3eng = () => { S.eng.err = ''; go('engineer'); };

/* ---------- страница разбора с инженером (её перестраивает FE3 в x-perf.js; здесь запасной вид) ---------- */
const FX_FEARS = [
  ['Подберут не то решение', 'Инженер сначала смотрит, как работает ваша компания, и только потом называет задачу.'],
  ['Вложусь, и не окупится', 'Каждую точку он проверяет на деньги: сколько стоит внедрение и за какой срок вернётся.'],
  ['Есть вариант лучше, о котором я не знаю', 'Он сравнивает готовые сервисы и разработку под заказ и скажет, где хватит подписки.'],
  ['Продадут лишнее', 'Инженер не продаёт внедрение. Его работа заканчивается документом, который остаётся у вас.']];
const FX_GETS = [
  ['Карта процессов', 'Как заказ, заявка или документ проходят через компанию, с отметками, где теряются время и деньги.'],
  ['Две-три точки для ИИ', 'Задачи, на которых автоматизация окупится первой, с расчётом эффекта и срока возврата вложений.'],
  ['Вилка бюджета', 'Сколько разумно заложить на каждую задачу, чтобы завышенные предложения было видно сразу.'],
  ['Подходящие исполнители', 'Готовый бриф для площадки и профиль команд, которые делали похожие проекты.']];
const FX_STEPS = [['Звонок менеджера', 'Уточняет задачу, рассказывает о формате и стоимости'], ['Встреча с инженером', 'С вами и ключевыми сотрудниками'], ['Итоги разбора', 'Документ и отдельная встреча по нему'], ['Решение за вами', 'Бриф на площадку, свой подрядчик или пауза']];
V.engineer = () => { const e = S.eng; return `<div class="fpage feng${fxA()}">
  <section class="feng-hero">
    <p class="feye">Разбор с инженером</p>
    <h1>Сначала разбор, потом <span class="fk">бюджет на ИИ</span></h1>
    <p class="feng-lead">Инженер изучит, как устроена работа в вашей компании, и покажет две-три задачи, на которых автоматизация вернёт вложения быстрее всего. Он скажет и о том, где внедрять пока рано.</p>
    <button class="btn primary fbtn" data-a="engForm">Оставить заявку${FX_ARR}</button>
  </section>
  <section class="feng-s" aria-labelledby="eg-1"><h2 id="eg-1">Инженер работает на вашей стороне</h2>
    <ul class="ffears">${FX_FEARS.map(f => `<li><span class="ffear">${esc(f[0])}</span><span>${esc(f[1])}</span></li>`).join('')}</ul></section>
  <section class="feng-s" aria-labelledby="eg-2"><h2 id="eg-2">Что вы получите после разбора</h2>
    <ul class="fgets">${FX_GETS.map(g => `<li><b>${esc(g[0])}</b><span>${esc(g[1])}</span></li>`).join('')}</ul>
    <p class="feng-under">Документ остаётся у вас. С ним можно идти к собственнику, на тендер или к своему подрядчику.</p></section>
  <section class="feng-s" aria-labelledby="eg-3"><h2 id="eg-3">Как всё устроено</h2>
    <ol class="fhow4">${FX_STEPS.map((s, i) => `<li><i>${i + 1}</i><b>${esc(s[0])}</b><span>${esc(s[1])}</span></li>`).join('')}</ol></section>
  <section class="feng-form" id="eng-form" aria-labelledby="eg-4">
    ${e.done ? `<div class="fdone" role="status"><span class="fdone-i" aria-hidden="true">${ICON.check}</span><h2 id="eg-4">Спасибо, ${esc(e.name.trim())}.</h2>
      <p>Мы получили заявку. Менеджер позвонит вам в ближайший рабочий день и договорится о встрече с инженером.</p>
      <p class="fnote">Это прототип сервиса для хакатона. Заявка никуда не отправляется, данные не сохраняются.</p>
      <div class="facts facts-l"><button class="btn fbtn fbtn-q" data-a="n3cases">Пока посмотреть проекты отрасли</button></div></div>`
    : `<div class="feng-side"><h2 id="eg-4">Оставьте контакты, мы перезвоним</h2>
      <p class="feng-pay">Разбор платный. Менеджер назовёт стоимость при первом звонке, до встречи с инженером. Заявка ни к чему не обязывает.</p></div>
    <form data-f="fxEng" novalidate class="fform">
      ${fxChip()}
      <div class="ff"><label for="eng-company">Компания или сайт <span>необязательно</span></label><input id="eng-company" type="text" data-bind="eng.company" value="${esc(e.company)}" placeholder="ООО Ромашка или romashka.ru" autocomplete="organization"></div>
      <div class="ff"><label for="eng-name">Имя</label><input id="eng-name" type="text" data-bind="eng.name" value="${esc(e.name)}" placeholder="Как к вам обращаться" autocomplete="given-name"${e.err === 'name' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      <div class="ff"><label for="eng-phone">Телефон</label><input id="eng-phone" type="tel" data-bind="eng.phone" value="${esc(e.phone)}" placeholder="+7" autocomplete="tel" inputmode="tel"${e.err === 'phone' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      ${e.err ? `<p class="err ferr" id="eng-err" role="alert">${e.err === 'name' ? 'Напишите, как к вам обращаться.' : 'Напишите телефон с кодом, например +7 900 000-00-00.'}</p>` : ''}
      <div class="facts facts-l"><button class="btn primary fbtn" type="submit">Запросить звонок${FX_ARR}</button></div>
      <p class="fnote">Это прототип: заявка никуда не отправляется.</p>
    </form>`}
  </section></div>`; };
A.engForm = () => { const el = document.getElementById('eng-form'); if (el) el.scrollIntoView({behavior:calm ? 'auto' : 'smooth', block:'start'}); setTimeout(() => focusId('eng-company'), calm ? 0 : 450); };
F.fxEng = () => { const e = S.eng;
  if (!e.name.trim()) { e.err = 'name'; render(); focusId('eng-name'); return; }
  if (e.phone.replace(/\D/g, '').length < 10 || /[A-Za-zА-Яа-яЁё]/.test(e.phone)) { e.err = 'phone'; render(); focusId('eng-phone'); return; }
  e.err = ''; e.done = true; render(); const h = document.getElementById('eg-4'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } };

/* ---------- описание задачи ---------- */
/* ---------- описание задачи ---------- */
let REC = null;
function voiceStop() { if (REC) { try { REC.abort(); } catch (e) {} REC = null; } if (S.voice === 'rec') S.voice = 'idle'; }
const voiceNote = () => S.voice === 'off' ? 'Голосовой ввод работает в Chrome с доступом к микрофону. Здесь его нет: наберите текст в поле.'
  : S.voice === 'denied' ? 'Доступ к микрофону закрыт. Голос работает в Chrome с доступом к микрофону, а пока наберите текст в поле.'
  : S.voice === 'rec' ? 'Говорите: текст допишется в поле. Нажмите ещё раз, чтобы остановить.' : '';
function voiceUi() { const b = document.getElementById('vbtn'); if (!b) return render();
  b.setAttribute('aria-pressed', S.voice === 'rec'); b.classList.toggle('rec', S.voice === 'rec'); b.querySelector('span').textContent = S.voice === 'rec' ? 'Идёт запись. Остановить' : 'Надиктовать';
  const n = document.getElementById('vnote'); if (n) { n.textContent = voiceNote(); n.hidden = !voiceNote(); } }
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
  r.onerror = e => { REC = null; S.voice = e && e.error === 'not-allowed' ? 'denied' : e && (e.error === 'no-speech' || e.error === 'aborted') ? 'idle' : 'off'; if (S.view === 'describe') voiceUi(); };
  r.onend = () => { REC = null; if (S.voice === 'rec') { S.voice = 'idle'; if (S.view === 'describe') voiceUi(); } };
  try { r.start(); REC = r; S.voice = 'rec'; } catch (e) { S.voice = 'off'; }
  voiceUi();
};

V.describe = () => { const rec = S.voice === 'rec'; return `<div class="fpage fgrid${fxA()}">
  <div class="fmain">
    ${secText() ? fxChip() : ''}
    <h1>Опишите задачу <span class="fk">своими словами</span></h1>
    <p class="fsub">Как рассказали бы знакомому: что происходит и что мешает.</p>
    <form data-f="describe" novalidate>
      <div class="farea"><label class="sr" for="desc">Описание задачи</label>
        <textarea id="desc" data-bind="form.words" data-count="desc-n" maxlength="1000" placeholder="Например: заявки приходят в WhatsApp и на сайт, вечером отвечать некому, часть клиентов уходит"${S.err ? ' aria-invalid="true" aria-describedby="desc-err"' : ''}>${esc(S.form.words)}</textarea>
        <div class="farea-bar"><button type="button" class="fvoice${rec ? ' rec' : ''}" id="vbtn" data-a="voice" aria-pressed="${rec}">${FX_MIC}<span>${rec ? 'Идёт запись. Остановить' : 'Надиктовать'}</span></button><span class="farea-v">Говорите как удобно, текст появится в поле.</span></div></div>
      <div class="farea-under"><span>От 10 знаков</span><span id="desc-n">${S.form.words.length}/1000</span></div>
      <p class="fvnote" id="vnote" role="status"${voiceNote() ? '' : ' hidden'}>${voiceNote()}</p>
      ${fxErr('desc-err')}
      <div class="facts"><button class="btn primary fbtn" type="submit">Подобрать задачи${FX_ARR}</button></div>
      <p class="fnote fnote-r">В рабочей версии описание разбирает языковая модель.</p>
    </form>
  </div>
  <aside class="ftip"><h2>Что стоит упомянуть</h2>
    <ul class="ftip-l ftip-n">${['Где сейчас уходят часы или деньги', 'В каких программах работаете: 1С, Битрикс24, таблицы', 'Сколько человек занято этой работой', 'Во сколько обходится проблема в месяц, если знаете'].map((t, i) => `<li><i>${i + 1}</i><span>${t}</span></li>`).join('')}</ul>
  </aside></div>`; };
F.describe = () => { const t = S.form.words.trim();
  if (t.length < 10) { S.err = 'Напишите хотя бы пару фраз: что сейчас делают вручную.'; render(); focusId('desc'); return; }
  voiceStop(); S.err = ''; if (!S.seen) S.task = null; S.p5preset = null; S.p5src = null; S.fx.tasks = []; S.brief.comment = t; extract(t); applySector(); fxLossFromText(); startScan(); };

/* ---------- сумма потерь из описания: число рядом со словами о потерях ---------- */
const FX_LOSS_W = /теря|потер|уход|утека|обходит|стоит нам|стоят нам|обходятся|минус|недополуч|недосчит|сгора|списыва|выбрасыва/i;
function lossFromText(text) {
  /* число с пробелами или точками между тройками цифр читается как одно: 120 000, 120.000 */
  const t = String(text || '').replace(/\xa0/g, ' '), re = /(\d{1,3}(?:[ \u202f.]\d{3})+(?!\d)|\d+(?:[.,]\d+)?)\s*(млн|миллион[а-яё]*|тыс[а-яё]*\.?|тысяч[а-яё]*|к(?![а-яё])|руб[а-яё]*\.?|р\.|₽)?/gi; let m, best = null;
  while ((m = re.exec(t))) { const grouped = /[ \u202f.]\d{3}/.test(m[1]) && !/^\d+[.,]\d{1,2}$/.test(m[1]);
    const raw = parseFloat(grouped ? m[1].replace(/[ \u202f.]/g, '') : m[1].replace(',', '.')), u = (m[2] || '').toLowerCase();
    let v = raw * (/^млн|^миллион/.test(u) ? 1e6 : /^тыс|^к$/.test(u) ? 1e3 : 1);
    /* число без единицы считаем деньгами только от 10 000: год, номер и количество так не пройдут */
    if (!u && v < 10000) continue; if (v < 1000 || v > 5e8) continue;
    if (!u && /^\s*(год|г\.|году|года|лет)/i.test(t.slice(m.index + m[0].length, m.index + m[0].length + 8))) continue;
    const near = t.slice(Math.max(0, m.index - 70), Math.min(t.length, m.index + m[0].length + 40));
    if (!FX_LOSS_W.test(near)) continue;
    /* сумма в год делится на двенадцать */
    if (/в год|за год|ежегодно/i.test(t.slice(m.index, m.index + m[0].length + 24))) v = v / 12;
    best = Math.round(v); break; }
  return best;
}
function fxLossFromText() { if (S.fx.lossSrc === 'input') return; const v = lossFromText(S.form.words);
  if (v) { S.loss = v; S.fx.lossSrc = 'text'; } else if (S.fx.lossSrc === 'text') { S.loss = undefined; S.fx.lossSrc = null; } }

/* ---------- разбор описания ---------- */
function textHits(text) {
  const src = String(text || ''), t = src.toLowerCase(); if (!t.trim()) return [];
  return D.solutions.map((s, i) => { const words = [];
    s.keywords.forEach(k => { const m = t.match(new RegExp('(^|[^a-zа-яё0-9])(' + fxEscRe(k.trim()) + '[a-zа-яё0-9-]*)')); if (!m) return; const at = m.index + m[1].length, w = src.slice(at, at + m[2].length); if (!words.some(x => x.toLowerCase() === w.toLowerCase())) words.push(w); });
    return {id:s.id, n:words.length, words, i}; }).filter(x => x.n).sort((a, b) => b.n - a.n || a.i - b.i);
}
function hlText(text, words, title) {
  const t = String(text || ''), ranges = [];
  (words || []).forEach(w => { if (!w) return; const re = new RegExp(fxEscRe(w), 'gi'); let m;
    while ((m = re.exec(t))) { if (!m[0]) { re.lastIndex++; continue; } let e = m.index + m[0].length; while (e < t.length && /[a-zа-яё0-9-]/i.test(t[e])) e++; ranges.push([m.index, e]); } });
  ranges.sort((a, b) => a[0] - b[0]); let out = '', at = 0;
  ranges.forEach(r => { if (r[0] < at) return; out += esc(t.slice(at, r[0])) + `<mark class="fhl" title="${esc(title)}">${esc(t.slice(r[0], r[1]))}</mark>`; at = r[1]; });
  return out + esc(t.slice(at));
}
V.scan = () => { const w = S.form.words.trim(), cut = w.length > 260 ? w.slice(0, 260) + '...' : w; return `<div class="fpage fscan">
  <span class="fspin" aria-hidden="true"></span>
  <h1 id="scan-text" aria-live="polite">${S.task && !w ? 'Смотрим, кто уже решал похожее' : 'Читаем ваше описание'}</h1>
  ${w ? `<blockquote class="fquote">${hlText(cut, textHits(w).flatMap(h => h.words), 'по этому слову сервис узнал задачу')}</blockquote>` : ''}
  <p class="fnote">В прототипе текст разбирают правила по ключевым словам. В рабочей версии это делает языковая модель.</p></div>`; };
function startScan() {
  go('scan');
  const hit = textHits(S.form.words), w = S.form.words.trim();
  const steps = S.task && !w ? ['Смотрим, кто уже решал похожее', 'Сверяем результаты и цены']
    : ['Читаем ваше описание', hit.length ? 'Нашли в тексте: ' + hit.slice(0, 2).map(h => h.words[0]).join(', ') : 'Сверяем с одиннадцатью типовыми задачами', 'Подбираем задачи под ваш запрос'];
  let i = 0; const total = calm ? 700 : 1800, tick = () => { i++; const el = document.getElementById('scan-text');
    if (i < steps.length) { if (el) el.textContent = steps[i]; S.scanT = setTimeout(tick, total / steps.length); } else afterScan(); };
  S.scanT = setTimeout(tick, total / steps.length);
}
function afterScan() {
  S.scanT = null; S.scanned = true; applySector();
  const list = p5list(), f = S.fx; f.tasks = f.tasks.filter(id => id === '__own' || list.some(o => o.id === id));
  if (!f.tasks.length) f.tasks = [list[0].id];
  swap('pick5');
}

/* ---------- какие задачи нужно решить: до четырёх галочек ---------- */
function secCount(sec, id) { const s = SECTORS.find(x => x.id === sec); if (!s) return 0;
  return D.cases.filter(c => c.solution === id && s.ind.includes(c.industry)).length + MARKET.filter(m => m.sector === sec && m.solution === id).length; }
function secTasks(sec) {
  const s = SECTORS.find(x => x.id === sec); if (!s) return [];
  return D.solutions.map((x, i) => ({id:x.id, i, sc:(x.industries.some(v => s.ind.includes(v)) ? 2 : x.industries.length ? -9 : 0) + secCount(sec, x.id) * 1.5}))
    .filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i).map(x => x.id);
}
function p5list() {
  const out = [], add = (id, kind) => { if (sols[id] && !out.some(o => o.id === id)) out.push({id, kind}); }, sec = curSec();
  if (S.p5preset) add(S.p5preset, S.p5src);
  textHits(S.form.words).forEach(h => add(h.id, 'text'));
  if (sec) secTasks(sec).forEach(id => add(id, 'sector'));
  [...PAIN_TOP, ...D.solutions.map(s => s.id)].forEach(id => add(id, 'common'));
  const list = out.slice(0, 4);
  if (S.task && sols[S.task] && !list.some(o => o.id === S.task)) list[3] = {id:S.task, kind:'prev'};
  return list;
}
const joinText = (a, t) => { a = a.trim(); t = t.trim(); if (!a) return t; return a.replace(/[.!?]?$/, '. ') + t.charAt(0).toUpperCase() + t.slice(1); };
V.pick5 = () => { const list = p5list(), f = S.fx, P = QBANK.pick, own = f.tasks.includes('__own'), none = !f.tasks.length;
  const num = v => f.tasks.indexOf(v) + 1, mark = v => num(v) ? `<b>${num(v)}</b>` : '';
  const tag = v => num(v) === 1 ? ' <span class="fmain-t">главная</span>' : '';
  const k = list[0].kind, src = k === 'case' ? 'Первая задача взята из кейса. Рядом похожие.' : k === 'quick' ? 'Задача, с которой вы пришли, уже отмечена.' : P.note;
  return `<div class="fpage fcol${fxA()}">
  <h1>${fxH(P.h)}</h1>
  <p class="fsub">${esc(P.hint)}.</p>
  <div class="fopts ftasks" role="group" aria-label="Задачи">
    ${list.map((o, i) => { const m = fxMeta(o.id) || {}; return fo({name:'p5', type:'checkbox', value:o.id, on:!!num(o.id), text:esc(m.label || sols[o.id].title) + tag(o.id), sub:esc(m.sub || ''), c:'fp5', i, mark:mark(o.id) || FX_CHK, cls:num(o.id) ? 'fo-n' : ''}); }).join('')}
    ${foOwn({name:'p5', type:'checkbox', on:own, c:'fp5', text:esc(P.own) + tag('__own'), i:list.length, mark:own ? `<b>${num('__own')}</b>` : ''})}
    ${own ? `<div class="fo-field"><label class="sr" for="p5-text">Задача своими словами</label><textarea id="p5-text" data-bind="p5text" rows="3" maxlength="400" placeholder="Например: заказы приходят фотографиями в WhatsApp, менеджер вбивает их в учёт">${esc(S.p5text)}</textarea></div>` : ''}
  </div>
  <p class="fnote">${esc(src)}. В рабочей версии их подбирает языковая модель.</p>
  ${fxErr('p5-err')}
  ${fxNext('fp5Next', 'Дальше', none ? '<span class="fnext-h" id="next-h">Отметьте хотя бы одну задачу</span>' : '', none)}</div>`; };
C.fp5 = el => { const f = S.fx, v = el.value, i = f.tasks.indexOf(v);
  if (el.checked && i < 0) f.tasks.push(v); if (!el.checked && i >= 0) f.tasks.splice(i, 1);
  S.err = ''; render(); if (v === '__own' && el.checked) focusId('p5-text'); else { const x = document.querySelector(`[name="p5"][value="${CSS.escape(v)}"]`); if (x) x.focus(); } };
A.fp5Next = () => { const f = S.fx, sel = f.tasks.slice(); if (!sel.length) return fxFail('Отметьте хотя бы одну задачу.');
  const t = S.p5text.trim(), prevSet = qsetId(), prevTask = S.task; let v;
  if (sel.includes('__own') && t.length < 3) return fxFail('Опишите задачу парой слов или снимите отметку Другое.', '#p5-text');
  f.ownTask = '';
  if (sel[0] === '__own') { const hits = textHits(t);
    if (!S.form.words.includes(t)) { S.form.words = joinText(S.form.words, t); S.brief.comment = S.form.words; extract(S.form.words); applySector(); }
    if (hits.length) { v = hits[0].id; f.qset = v; } else { v = (sel.find(x => x !== '__own') || p5list()[0].id); f.qset = 'other'; f.ownTask = fxCap(t); } }
  else { v = sel[0]; f.qset = v; }
  const changed = prevTask !== v || prevSet !== qsetId(); S.err = '';
  S.guessed = !f.ownTask && p5list()[0].id === v && p5list()[0].kind === 'text'; S.task = v;
  if (changed) { S.picks = null; if (S.caseId && D.cases.find(c => c.id === S.caseId).solution !== v) S.caseId = null; }
  if (S.seen && !changed) return fxToReady();
  fxGoQ('fq1'); };
/* остальные отмеченные задачи идут в бриф строкой Следом */
function fxAlso() { const f = S.fx, t = S.p5text.trim(); return f.tasks.slice(1).map(x => x === '__own' ? (t ? fxCap(t) : '') : taskLabel(x)).filter(Boolean); }
const fxMainLabel = () => S.fx.ownTask || taskLabel(S.task);
A.changeTask = () => { S.err = ''; go('pick5'); };

/* ---------- три вопроса под главную задачу ---------- */
const FX_Q = {fq1:0, fq2:1, fq3:2};
const qIdOf = view => { const set = qsetId(), list = (QBANK.tasks[set] || QBANK.tasks.other); return set + ':' + list[FX_Q[view]].key; };
function fxGoQ(view) { if (!S.fx.seenQ[qIdOf(view)]) S.fx.skel = view; go(view); }
function preselect(id) { const f = S.fx, q = qSpec(id); if (f.pre[id] || q.type !== 'multi') return; f.pre[id] = true; if (f.ans[id] && f.ans[id].length) return;
  const t = (S.form.words + ' ' + f.ownTask).toLowerCase(), stems = s => (s.toLowerCase().match(/[a-zа-яё0-9]{4,}/g) || []).map(w => w.slice(0, Math.max(4, Math.min(6, w.length - 2))));
  let best = 0, sc = 0; q.o.slice(0, 4).forEach((o, i) => { const n = stems(o[0]).filter(w => t.includes(w)).length; if (n > sc) { sc = n; best = i; } });
  f.ans[id] = [q.o[best][0]]; f.preHit[id] = sc > 0; }
const fxSkel = () => `<div class="fpage fcol"><h1 class="sr">Подбираем вопрос под вашу задачу</h1>
  <div class="fsk" aria-hidden="true"><i class="fsk-h"></i><i class="fsk-h fsk-h2"></i>${'<i class="fsk-r"></i>'.repeat(5)}<i class="fsk-b"></i></div>
  <p class="fsk-t" role="status">Подбираем вопрос под вашу задачу</p></div>`;
function vQ(view) { if (S.fx.skel === view) return fxSkel();
  const id = qIdOf(view), q = qSpec(id), f = S.fx; preselect(id);
  const note = q.type === 'multi' ? (f.preHit[id] ? 'Один вариант отметили по вашему описанию. Можно выбрать несколько.' : 'Можно выбрать несколько.') : (q.hint || '');
  return `<div class="fpage fcol${fxA()}">
  <p class="feye">${esc(fxMainLabel())} · вопрос ${FX_Q[view] + 1} из 3</p>
  <h1>${fxH(q.h)}</h1>
  ${note ? `<p class="fsub">${esc(note)}</p>` : ''}
  ${qRows(id)}
  ${fxErr('q-err')}
  ${fxNext('fqNext', 'Дальше', '<button class="link fback" type="button" data-a="back">← Назад</button>')}</div>`; }
V.fq1 = () => vQ('fq1'); V.fq2 = () => vQ('fq2'); V.fq3 = () => vQ('fq3');
function fxSystems(id) { const q = qSpec(id), a = S.fx.ans[id] || [], b = S.brief;
  q.o.filter(o => o[1] && a.includes(o[0])).forEach(o => { if (!b.systems.includes(o[1])) b.systems.push(o[1]); }); }
A.fqNext = () => { const v = S.view, id = qIdOf(v), e = ansErr(id); if (e) return fxFail(e);
  S.err = ''; S.fx.seenQ[id] = true; if (FX_Q[v] === 0) fxSystems(id);
  const nxt = {fq1:'fq2', fq2:'fq3', fq3:'budget'}[v];
  if (S.seen && (nxt === 'budget' || S.fx.seenQ[qIdOf(nxt)])) return fxToReady();
  if (nxt === 'budget') { if (S.budget.mode === null) { S.budget.mode = 'range'; presetBudget(); } return go('budget'); }
  fxGoQ(nxt); };
/* после правки из брифа возвращаемся на бриф тем же шагом назад */
function fxToReady() { const top = S.stack[S.stack.length - 1]; if (top && top[0] === 'ready') uiBack(); else { fixPicks(); go('ready'); } }

/* ---------- бюджет: как в версии 11 ---------- */
V.budget = () => { const b = S.budget, s = sols[S.task], q = QBANK.common.budget, cs = casesOf(S.task).filter(c => c.outcome !== 'missed').slice(0, 3);
  if (b.mode === null || b.mode === 'own') { b.mode = 'range'; presetBudget(); }
  const on = b.mode === 'range';
  return `<div class="fpage fgrid${fxA()}">
  <div class="fmain">
    <h1>${fxH(q.h)}</h1>
    <p class="fsub">${esc(q.hint)}.</p>
    <div class="fopts" role="radiogroup" aria-label="Бюджет">
      <div class="fbud${on ? ' on' : ''}">
        ${fo({name:'bmode', value:'range', on, text:'Бюджет определён', c:'fbm', i:0})}
        ${on ? `<div class="fbud-in">
          <div class="fbud-v"><b id="bud-out">${budgetText()}</b><span>за всю работу</span></div>
          <div class="hist fhist" id="hist" aria-hidden="true">${budgetBars()}</div>
          <div class="range frange"><div class="track"></div><div class="fill" id="bud-fill" style="left:${b.lo}%;width:${b.hi - b.lo}%"></div>
            <input type="range" min="0" max="100" step="1" value="${b.lo}" id="bud-lo" data-r="lo" aria-label="Бюджет от" aria-valuetext="${short(pos2rub(b.lo))}">
            <input type="range" min="0" max="100" step="1" value="${b.hi}" id="bud-hi" data-r="hi" aria-label="Бюджет до" aria-valuetext="${short(pos2rub(b.hi))}"></div>
          <div class="fbud-s"><span>${short(BMIN)}</span><span>${short(BMAX)}</span></div>
          <p class="fbud-c">Столбики: сколько стоили проекты в демонстрационной базе</p>
        </div>` : ''}
      </div>
      ${fo({name:'bmode', value:'none', on:b.mode === 'none', text:'Пока не знаю, подскажут исполнители', c:'fbm', i:1})}
    </div>
    ${fxNext('fbudNext')}
  </div>
  <aside class="ftip">
    ${on ? `<h2>Ориентир по цене</h2><p>${esc(taskLabel(S.task))}: обычно ${range(s.price.min, s.price.max)}, срок ${weeksRange(s)}.</p>`
      : `<h2>Так тоже можно</h2><p>Исполнители назовут вилку сами, разброс цен в предложениях будет шире. Бюджет можно добавить в брифе позже.</p><p>Ориентир: ${range(s.price.min, s.price.max)}.</p>`}
    ${cs.length ? `<ul class="ftip-l">${cs.map(c => `<li><b>${esc(c.client)}</b><span>${rub(c.sum)}, ${c.days} ${plural(c.days, 'день', 'дня', 'дней')}</span></li>`).join('')}</ul>` : ''}
    <p class="ftip-s">Цены по демонстрационным проектам.</p>
  </aside></div>`; };
C.fbm = el => { S.budget.mode = el.value; if (el.value === 'range') presetBudget(); render(); const x = document.querySelector(`[name="bmode"][value="${el.value}"]`); if (x) x.focus(); };
A.fbudNext = () => { S.err = ''; if (S.seen) return fxToReady(); go('fwhen'); };
/* экрана потерь в пути больше нет: старые ссылки на него ведут к бюджету */
V.loss = () => V.budget();
A.nextTask = d => { const ind = S.request && S.request.industry; resetPath(); S.via = 'K'; S.industry = ind; S.brief.industry = ind; S.task = d.id; S.p5preset = d.id; S.fx.tasks = [d.id]; S.scanned = true; go('pick5'); };

/* ---------- мягкий облик: срок старта, компания, роль, должность ---------- */
const FX_LEFT = {fwhen:4, fcomp:3, frole:2, fpos:1};
const fxLeft = v => `<p class="fleft"><span class="fleft-d" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i${i < 4 - FX_LEFT[v] ? ' class="on"' : ''}></i>`).join('')}</span>Почти готово. Осталось вопросов: ${FX_LEFT[v]}</p>`;
V.fwhen = () => { const q = QBANK.common.start; return `<div class="fpage fsoft${fxA()}">
  ${fxLeft('fwhen')}
  <h1>${fxH(q.h)}</h1>
  ${qRows('start', true)}
  ${fxErr('q-err')}
  ${fxNext('fwhenNext')}</div>`; };
A.fwhenNext = () => { const e = ansErr('start'); if (e) return fxFail(e); S.err = ''; if (S.seen) return fxToReady(); go('fcomp'); };

V.fcomp = () => { const f = S.fx, size = f.ans.size || '', sec = S.nk.sector === 'own' ? 'own' : curSec(), q = QBANK.common.company; return `<div class="fpage fsoft${fxA()}">
  ${fxLeft('fcomp')}
  <h1>${fxH(q.h)}</h1>
  <p class="fsub">${esc(q.hint)}. По ним исполнитель поймёт, с кем будет работать.</p>
  <div class="fform fsoft-card">
    <div class="ff"><label for="fc-name">${esc(q.site.label)} <span>необязательно</span></label><input id="fc-name" type="text" data-bind="fx.company" value="${esc(f.company)}" placeholder="${esc(q.site.placeholder)}" autocomplete="organization" maxlength="120"></div>
    <div class="ff"><span class="ff-l" id="fc-size-l">${esc(q.size.label)}</span><div class="fseg" role="radiogroup" aria-labelledby="fc-size-l">${q.size.o.map(o => `<button type="button" role="radio" aria-checked="${size === o[0]}" data-a="fxSize" data-i="${esc(o[0])}">${esc(o[0])}</button>`).join('')}</div></div>
    <div class="ff"><span class="ff-l" id="fc-ind-l">${esc(q.industry.label)}${S.nk.sector === 'own' && S.nk.own ? `: <b>${esc(S.nk.own)}</b>` : ''}</span><div class="fpks fpks-in">${pickSearch({id:'csec', items:SECTORS.map(s => ({v:s.id, t:fxSecName(s.id)})), value:sec && sec !== 'own' ? sec : '', top:true, ph:'Найти отрасль', act:'fcSec', own:'Своя отрасль', label:'Отрасли'})}</div>${S.auto.industry === true || S.auto.industry === 'case' ? `<p class="fhint">${esc(q.industry.hint)}</p>` : ''}</div>
    <label class="fswitch"><input type="checkbox" role="switch" data-c="fexp"${f.expInd ? ' checked' : ''}><span>Важно, чтобы у исполнителя был опыт в этой отрасли</span><i aria-hidden="true"></i></label>
  </div>
  ${fxNext('fcompNext', 'Дальше', '<button class="link fback" type="button" data-a="fcompNext">Пропустить</button>')}</div>`; };
function secOptions(cur) { const own = S.nk.sector === 'own' && S.nk.own.trim();
  return `<option value="">Не выбрана</option>${SECTORS.map(s => `<option value="${s.id}"${cur === s.id ? ' selected' : ''}>${esc(fxSecName(s.id))}</option>`).join('')}${own ? `<option value="own" selected>${esc(own)}</option>` : ''}`; }
A.fxSize = d => { S.fx.ans.size = S.fx.ans.size === d.i ? undefined : d.i; render(); const el = document.querySelector(`[data-a="fxSize"][data-i="${CSS.escape(d.i)}"]`); if (el) el.focus(); };
A.fcSec = d => { if (d.v === '__own') { const t = String(d.text || '').trim(); if (t.length < 2) return; fxSetWords(t); } else fxSetSector(d.v); S.auto.industry = false; pksReset('csec'); render(); focusId('pks-csec'); };
C.fsecSel = el => { const v = el.value; if (!v) { S.nk.sector = null; S.brief.industry = null; S.industry = null; } else if (v !== 'own') fxSetSector(v); S.auto.industry = false; };
C.fexp = el => { S.fx.expInd = el.checked; };
A.fcompNext = () => { S.err = ''; if (S.seen) return fxToReady(); go('frole'); };

V.frole = () => { const q = QBANK.common.role; return `<div class="fpage fsoft${fxA()}">
  ${fxLeft('frole')}
  <h1>${fxH(q.h)}</h1>
  <p class="fsub">${esc(q.hint)}.</p>
  ${qRows('role', true)}
  ${fxErr('q-err')}
  ${fxNext('froleNext', 'Продолжить')}</div>`; };
A.froleNext = () => { const e = ansErr('role'); if (e) return fxFail(e); S.err = ''; if (S.seen && S.fx.pos) return fxToReady(); go('fpos'); };

/* должность: обязательный шаг, поиск по английской и русской строке */
const posText = p => { p = p === undefined ? S.fx.pos : p; if (!p) return null; if (p.own) return p.own; const o = QBANK.common.position.o[p.i]; return o ? o.en + ', ' + low(o.ru) : null; };
V.fpos = () => { const q = QBANK.common.position, p = S.fx.pos, ok = !!p;
  return `<div class="fpage fsoft fpos${fxA()}">
  ${fxLeft('fpos')}
  <h1>${fxH(q.h)}</h1>
  <p class="fsub">${esc(q.search.hint)}.</p>
  <div class="fpks">${pickSearch({id:'pos', items:q.o.map((o, i) => ({v:i, t:o.en, sub:o.ru})), value:p && !p.own ? p.i : '', ph:q.search.placeholder, act:'fxPos', own:'Другая', label:'Должности', empty:'Такой должности нет в списке. Нажмите Enter, чтобы вписать свою'})}</div>
  ${ok ? `<p class="fpos-ok" role="status"><i aria-hidden="true">${FX_CHK}</i><span>${esc(posText())}</span><button class="link" type="button" data-a="fxPosX">Сменить</button></p>` : ''}
  ${p && p.own ? '<p class="fnote">В рабочей версии должность уточняет языковая модель.</p>' : ''}
  ${fxErr('q-err')}
  ${fxNext('fposNext', 'Собрать бриф', ok ? '' : '<span class="fnext-h" id="next-h">Выберите должность, чтобы продолжить</span>', !ok)}</div>`; };
A.fxPos = d => { S.err = ''; if (d.v === '__own') { const t = String(d.text || '').trim(); if (t.length < 2) return; S.fx.pos = {own:fxCap(t)}; } else S.fx.pos = {i:+d.v};
  pksReset('pos'); render(); const b = document.getElementById('next'); if (b) b.focus(); };
A.fxPosX = () => { S.fx.pos = null; render(); focusId('pks-pos'); };
A.fposNext = () => { if (!S.fx.pos) return fxFail('Выберите должность, чтобы продолжить.', '#pks-pos'); S.err = ''; if (S.seen) return fxToReady(); fxGen(); };

/* ---------- сборка брифа: меньше двух секунд ---------- */
const FX_GEN = ['Задача и ответы', 'Бюджет и срок', 'Прогноз окупаемости'];
V.fgen = () => `<div class="fpage fgen">
  <span class="fspin" aria-hidden="true"></span>
  <h1 aria-live="polite">Собираем бриф</h1>
  <ul class="fgen-l">${FX_GEN.map((t, i) => `<li id="gen-${i}"><i aria-hidden="true">${FX_CHK}</i>${t}</li>`).join('')}</ul>
  <p class="fnote">В рабочей версии бриф пишет языковая модель, здесь он собран по правилам.</p></div>`;
function fxGen() { go('fgen'); let i = 0; const step = calm ? 120 : 400;
  const tick = () => { const el = document.getElementById('gen-' + i); if (el) el.classList.add('on'); i++;
    if (i <= FX_GEN.length) S.scanT = setTimeout(tick, step); else { S.scanT = null; S.seen = true; S.fx.ctx = null; fixPicks(); swap('ready'); } };
  S.scanT = setTimeout(tick, step); }

/* ---------- бриф: карточки разделов ---------- */
function ctxAuto() { const f = S.fx, set = qsetId(), parts = [], w = S.form.words.trim().replace(/\s+/g, ' ');
  if (w) parts.push(/[.!?]$/.test(w) ? w : w + '.');
  parts.push(`Начать хотим с задачи: ${fxLow(fxMainLabel())}.`);
  const also = fxAlso(); if (also.length) parts.push(`Следом: ${also.map(fxLow).join(', ')}.`);
  const sc = ansText(set + ':scope'), sz = ansText(set + ':scale'), g = ansText(set + ':goal');
  if (sc) parts.push(`${qSpec(set + ':scope').lab}: ${fxLowList(sc)}.`);
  if (sz) parts.push(`${qSpec(set + ':scale').lab}: ${fxLow(sz)}.`);
  if (g) parts.push(`Успех для нас: ${fxLowList(g)}.`);
  return parts.join(' '); }
const ctxText = () => S.fx.ctx != null ? S.fx.ctx : ctxAuto();
function bGroups() { const f = S.fx, set = qsetId(), q = k => set + ':' + k, also = fxAlso(), sec = secText();
  return {
    tasks:[
      {k:'task', l:'Главная задача', v:fxMainLabel(), sub:f.ownTask ? 'Ближайшая типовая: ' + fxLow(taskLabel(S.task)) : '', ed:'go', main:true},
      {k:'also', l:'Следом', v:also.length ? also.join(', ') : null, list:also, chips:true, ed:'go'},
      {k:q('scope'), l:qSpec(q('scope')).lab, v:ansText(q('scope')), list:ansList(q('scope')), chips:true, ed:'modal'},
      {k:q('scale'), l:qSpec(q('scale')).lab, v:ansText(q('scale')), ed:'modal'},
      {k:q('goal'), l:'Успех', v:ansText(q('goal')), list:ansList(q('goal')), chips:true, ed:'modal'},
      {k:'systems', l:'Программы', v:S.brief.systems.length ? S.brief.systems.join(', ') : null, list:S.brief.systems, chips:true, ed:'modal'}],
    company:[
      {k:'company', l:'Компания', v:f.company.trim() || null, ed:'inline'},
      {k:'size', l:'Сотрудников', v:f.ans.size || null, ed:'modal'},
      {k:'industry', l:'Отрасль', v:sec || null, sub:(S.nk.near && S.nk.typed ? 'Вы написали: ' + S.nk.typed + '. ' : '') + (f.expInd ? 'Важен опыт в этой отрасли' : ''), ed:'modal'},
      {k:'role', l:'Роль в решении', v:ansText('role'), ed:'modal'},
      {k:'position', l:'Должность', v:posText(), ed:'go'}],
    money:[
      {k:'budget', l:'Бюджет', v:budgetText() || (S.budget.mode === 'none' ? 'Пока не знаю, подскажут исполнители' : null), ed:'go'},
      {k:'start', l:'Старт', v:ansText('start'), ed:'modal'}]};
}
const FX_INLINE = {company:['fx.company', 'Например, Южный дом или yug-dom.ru'], ctx:['fx.ctx', '']};
function bRow(r, locked) { const f = S.fx, has = !!r.v, editing = f.edit === r.k;
  if (editing) { const [bind, ph] = FX_INLINE[r.k];
    return `<li class="frow fedit"><form data-f="fxInline" novalidate class="frow-f"><label for="fe-in">${esc(r.l)}</label><input id="fe-in" type="text" data-bind="${bind}" value="${esc(f.company)}" placeholder="${ph}" maxlength="120"><span class="frow-b"><button class="btn sm primary" type="submit">Сохранить</button><button class="btn sm fbtn-q" type="button" data-a="fxInlineX">Отмена</button></span></form></li>`; }
  const val = !has ? '<span class="frow-0">Не указано</span>' : r.chips ? `<span class="fpills">${(r.list && r.list.length ? r.list : r.v.split(', ')).map(x => `<span class="fpill">${esc(x)}</span>`).join('')}</span>` : `<span class="frow-v">${esc(r.v)}</span>`;
  const can = !(locked && r.ed === 'go');
  return `<li class="frow${has ? '' : ' empty'}${r.main ? ' frow-main' : ''}"><span class="frow-l">${esc(r.l)}</span><span class="frow-r">${val}${r.sub && has ? `<small>${esc(r.sub)}</small>` : ''}</span>
    ${can ? (has ? `<button class="frow-e" data-a="fxEdit" data-k="${esc(r.k)}" aria-label="Изменить: ${esc(low(r.l))}">${FX_PEN}</button>` : `<button class="frow-add" data-a="fxEdit" data-k="${esc(r.k)}" aria-label="Добавить: ${esc(low(r.l))}">добавить</button>`) : '<span></span>'}</li>`; }
const FX_TOC = [['cast', 'Прогноз'], ['ctx', 'Суть'], ['tasks', 'Задачи'], ['company', 'Компания'], ['money', 'Бюджет и срок']];
const fxCardH = (k, title, act, sub) => `<header class="fcard-h"><h2 id="fbh-${k}">${title}</h2>${act ? `<button class="fcard-e" data-a="fxCard" data-k="${k}">Изменить</button>` : ''}</header>${sub || ''}`;
function fxCtxCard() { const f = S.fx, ed = f.edit === 'ctx';
  return `<section class="fcard fcard-ctx" id="fb-ctx" aria-labelledby="fbh-ctx">${fxCardH('ctx', 'Суть', !ed)}
    ${ed ? `<form data-f="fxInline" novalidate class="fctx-f"><label class="sr" for="fe-in">Суть задачи</label><textarea id="fe-in" data-bind="fx.ctx" rows="6" maxlength="1500">${esc(ctxText())}</textarea><span class="frow-b"><button class="btn sm primary" type="submit">Сохранить</button><button class="btn sm fbtn-q" type="button" data-a="fxInlineX">Отмена</button></span></form>`
    : `<p class="fctx">${esc(ctxText())}</p>${f.ctx == null ? '<p class="fctx-n">Текст собран из вашего описания и ответов. В рабочей версии его пишет языковая модель.</p>' : ''}`}</section>`; }
function fxCards(locked) { const g = bGroups(), cast = fxCast(!!locked);
  const money = g.money, b = money[0], st = money[1];
  return `${cast}${fxCtxCard()}
  <section class="fcard" id="fb-tasks" aria-labelledby="fbh-tasks">${fxCardH('tasks', 'Задачи', !locked)}<ul class="fbrows">${g.tasks.map(r => bRow(r, locked)).join('')}</ul></section>
  <div class="fcard-pair">
    <section class="fcard fcard-co" id="fb-company" aria-labelledby="fbh-company">${fxCardH('company', 'Компания', !locked)}<ul class="fbrows fbrows-s">${g.company.map(r => bRow(r, locked)).join('')}</ul></section>
    <section class="fcard fcard-money" id="fb-money" aria-labelledby="fbh-money">${fxCardH('money', 'Бюджет и срок', !locked)}
      <div class="fbig2"><div><span>Бюджет</span><b>${esc(b.v || 'Не указан')}</b>${b.v && !locked ? `<button class="frow-e" data-a="fxEdit" data-k="budget" aria-label="Изменить бюджет">${FX_PEN}</button>` : ''}</div>
        <div><span>Старт</span><b>${esc(st.v || 'Не указан')}</b><button class="frow-e" data-a="fxEdit" data-k="start" aria-label="Изменить срок старта">${FX_PEN}</button></div></div>
      ${locked && S.request && S.request.calc ? `<p class="fnote">Прогноз окупаемости: ${esc(fxPayText(S.request.calc))}</p>` : ''}</section>
  </div>`; }
function fxCount() { const g = bGroups(), all = [...g.tasks, ...g.company, ...g.money]; return [all.filter(r => r.v).length + (S.loss ? 1 : 0), all.length + 1]; }

/* ---------- прогноз окупаемости: первая тёмная карточка ---------- */
const fxWide = c => c.pay[1] > c.pay[0] * 4;
function fxPayText(c) { if (!c || !c.pay) return ''; if (c.pay[0] > 36) return 'дольше 3 лет'; return fxWide(c) ? 'от ' + num(c.pay[0]) + ' мес.' : monthsText(c.pay[0], c.pay[1]); }
function fxCast(ro) { const s = sols[S.task], sh = s.share, f = S.fx, has = S.loss != null && S.loss > 0 && !f.lossEdit, pct = sh.min === sh.max ? sh.min + '%' : sh.min + '-' + sh.max + '%';
  const facts = `<dl class="fcast-f"><div><dt>Цена похожих работ</dt><dd>${rangeShort(s.price.min, s.price.max)}</dd></div><div><dt>Срок работ</dt><dd>${weeksRange(s)}</dd></div><div><dt>Улучшение в похожих проектах</dt><dd>до ${sh.max}%</dd></div></dl>`;
  if (!has && ro) return '';
  if (!has) return `<section class="fcard fcast" id="fb-cast" aria-labelledby="fbh-cast">${fxCardH('cast', 'Прогноз окупаемости')}
    <p class="fcast-for">Расчёт по главной задаче: ${esc(fxLow(fxMainLabel()))}</p>${facts}
    <form class="fcast-q" data-f="fxLoss" novalidate><label for="loss-in">Во сколько вам обходится проблема в месяц?</label>
      <div class="fcast-in"><input id="loss-in" type="text" inputmode="numeric" data-bind="fx.lossDraft" value="${esc(f.lossDraft)}" placeholder="Например, 120 000 ₽" autocomplete="off"${f.lossErr ? ' aria-invalid="true" aria-describedby="loss-err"' : ''}><button class="btn fbtn fbtn-w" type="submit">Посчитать</button></div>
      ${f.lossErr ? `<p class="ferr fcast-err" id="loss-err" role="alert">${esc(f.lossErr)}</p>` : ''}
      <p class="fcast-n">Без этой суммы срок окупаемости не посчитать. Поле необязательное.${f.lossEdit ? ' <button class="link" type="button" data-a="fxLossX">Отмена</button>' : ''}</p></form></section>`;
  const c = calc(S.task, S.loss), wide = fxWide(c), mo = v => v > 36 ? 'дольше 3 лет' : num(v) + ' мес.';
  return `<section class="fcard fcast" id="fb-cast" aria-labelledby="fbh-cast">${fxCardH('cast', 'Прогноз окупаемости')}
    <div class="fcast-top"><div><p class="fcast-k">Окупится примерно за</p><p class="fcast-v">${fxPayText(c)}</p></div>
      <div class="fcast-side"><p><span>Возврат в месяц</span><b>${range(c.ret[0], c.ret[1])}</b></p><p><span>Цена работ</span><b>${rangeShort(s.price.min, s.price.max)}</b></p></div></div>
    <p class="fcast-src">${f.lossSrc === 'text' ? `Взяли ${rub(S.loss)} в месяц из вашего описания` : `Вы назвали ${rub(S.loss)} в месяц`}.${ro ? '' : ' <button class="link" data-a="fxLossEdit">Изменить сумму</button>'}</p>
    <p class="fcast-for">Расчёт по главной задаче: ${esc(fxLow(fxMainLabel()))}</p>
    <details class="fhow"${f.howOpen ? ' open' : ''}><summary data-a="fxHow">Как посчитано</summary><ol>
      <li><b>Возврат в месяц</b><span>${rub(S.loss)} × ${pct} = ${range(c.ret[0], c.ret[1])}</span></li>
      <li><b>Окупаемость</b><span>${rub(s.price.min)} ÷ ${rub(c.ret[1])} = ${mo(c.pay[0])}<br>${rub(s.price.max)} ÷ ${rub(c.ret[0])} = ${mo(c.pay[1])}</span></li>
      ${wide ? `<li><b>Почему от</b><span>Лучший и худший случай расходятся больше чем в четыре раза, поэтому называем нижнюю границу: ${mo(c.pay[0])} при недорогой работе и высокой доле улучшения.</span></li>` : ''}</ol>
      <p class="fcast-n">Доля улучшения взята из ${sh.n} ${plural(sh.n, 'похожего проекта', 'похожих проектов', 'похожих проектов')} демонстрационной базы. Точный срок назовёт исполнитель.</p></details></section>`; }
F.fxLoss = () => { const f = S.fx, m = money(f.lossDraft);
  if (m < 1000) { f.lossErr = 'Назовите сумму числом, например 120 000 или 1,5 млн.'; render(); focusId('loss-in'); return; }
  S.loss = m; f.lossSrc = 'input'; f.lossErr = ''; f.lossEdit = false; render(); const v = document.querySelector('.fcast-v'); if (v) { v.setAttribute('tabindex', '-1'); v.focus({preventScroll:true}); } };
A.fxLossEdit = () => { const f = S.fx; f.lossEdit = true; f.lossDraft = S.loss ? nf.format(S.loss) : ''; f.lossErr = ''; render(); focusId('loss-in'); };
A.fxLossX = () => { S.fx.lossEdit = false; S.fx.lossErr = ''; render(); };
A.fxHow = () => { setTimeout(() => { const d = document.querySelector('.fhow'); S.fx.howOpen = !!(d && d.open); }, 0); };

const FX_RC = 138.23, FX_GEN_N = {2:'двух', 3:'трёх', 4:'четырёх', 5:'пяти', 6:'шести'};
V.ready = () => { const [n, N] = fxCount(); return `<div class="fpage fbr${fxA()}">
  <header class="fbr-head"><h1>Бриф готов. <span class="fk">Проверьте его</span></h1>
    <p class="fsub">Исполнители прочитают бриф целиком до отклика. Любую строку можно поправить.</p></header>
  <div class="fbr-grid">
    <nav class="ftoc" aria-label="Разделы брифа">${FX_TOC.map((t, i) => `<button type="button" class="ftoc-a${i === 0 ? ' on' : ''}" data-a="fxToc" data-id="${t[0]}">${t[1]}</button>`).join('')}</nav>
    <div class="fbr-cards">${fxCards(false)}</div>
  </div></div>
  <div class="fdock"><div class="fdock-in">
    <div class="fring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="22"/><circle class="fg" cx="26" cy="26" r="22" stroke-dasharray="${FX_RC}" stroke-dashoffset="${(FX_RC * (1 - n / N)).toFixed(1)}"/></svg><span class="fring-n">${n}/${N}</span></div>
    <div class="fdock-t"><b><span class="fdock-w">Бриф заполнен: </span>${n} из ${N}</b><span>Бесплатно. Бриф увидят не больше ${FX_GEN_N[MAXP] || MAXP} исполнителей, выбирать никого не обязательно.</span></div>
    <button class="btn primary fbtn" data-a="fxSend">Посмотреть исполнителей${FX_ARR}</button>
  </div></div>${fxModal()}`; };
/* оглавление: прокрутка к разделу и подсветка текущего */
A.fxToc = d => { const el = document.getElementById('fb-' + d.id); if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY - (window.innerWidth <= 1080 ? 76 : 96);
  window.scrollTo({top:y, behavior:calm ? 'auto' : 'smooth'}); FX_TOC_LOCK = Date.now(); fxTocMark(d.id); };
let FX_TOC_LOCK = 0;
function fxTocMark(id) { document.querySelectorAll('.ftoc-a').forEach(a => { const on = a.dataset.id === id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  if (on && window.innerWidth <= 760 && a.parentNode.scrollTo) a.parentNode.scrollTo({left:a.offsetLeft - 16, behavior:calm ? 'auto' : 'smooth'}); }); }
function fxTocSync() { if (S.view !== 'ready' || Date.now() - FX_TOC_LOCK < 700) return; const line = window.innerHeight * 0.32; let cur = FX_TOC[0][0];
  FX_TOC.forEach(t => { const el = document.getElementById('fb-' + t[0]); if (el && el.getBoundingClientRect().top < line) cur = t[0]; });
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = FX_TOC[FX_TOC.length - 1][0];
  const now = document.querySelector('.ftoc-a.on'); if (!now || now.dataset.id !== cur) fxTocMark(cur); }
window.addEventListener('scroll', () => fxTocSync(), {passive:true});
A.fxCard = d => { const k = d.k;
  if (k === 'ctx') return A.fxEdit({k:'ctx'});
  if (k === 'tasks') return A.changeTask();
  if (k === 'company') { S.err = ''; return go('fcomp'); }
  if (k === 'money') { S.err = ''; return go('budget'); } };
A.fxEdit = d => { const k = d.k, f = S.fx; S.err = ''; f.back = k;
  if (k === 'task' || k === 'also') return A.changeTask();
  if (k === 'budget') return go('budget');
  if (k === 'position') return go('fpos');
  if (FX_INLINE[k]) { if (k === 'ctx') f.ctx = ctxText(); f.snap = {k, v:k === 'ctx' ? f.ctx : f[k]}; f.edit = k; render(); focusId('fe-in'); return; }
  f.snap = JSON.parse(JSON.stringify({ans:f.ans, own:f.own, systems:S.brief.systems, nk:S.nk, industry:S.brief.industry, expInd:f.expInd}));
  f.modal = k; f.edit = null; pksReset('msec'); render(); const el = document.querySelector('.fmodal input, .fmodal button.fchipb'); if (el) el.focus(); };
F.fxInline = () => { const f = S.fx; if (f.edit === 'ctx' && !String(f.ctx || '').trim()) f.ctx = null; f.edit = null; f.snap = null; render(); fxRefocus(); };
A.fxInlineX = () => { const f = S.fx, s = f.snap; if (s) { if (s.k === 'ctx') f.ctx = s.v; else f[s.k] = s.v; } f.edit = null; f.snap = null; render(); fxRefocus(); };
function fxRefocus() { const el = document.querySelector(`[data-a="fxEdit"][data-k="${CSS.escape(S.fx.back || '')}"]`) || document.querySelector(`[data-a="fxCard"][data-k="${CSS.escape(S.fx.back || '')}"]`); if (el) el.focus({preventScroll:true}); }

/* окно правки поверх брифа: тот же вопрос, что был шагом */
function fxModal() { const k = S.fx.modal; if (!k) return ''; let title, body;
  if (k === 'systems') { const s = sols[S.task], list = [...s.systems, ...S.brief.systems, 'Excel', '1С'].filter((x, i, a) => a.indexOf(x) === i);
    title = 'В каких <span class="fk">программах</span> работаете?'; body = `<div class="fchips" role="group" aria-label="Программы">${list.map(l => `<button class="fchipb" data-a="fxSys" data-i="${esc(l)}" aria-pressed="${S.brief.systems.includes(l)}">${esc(l)}</button>`).join('')}</div>`; }
  else if (k === 'industry') { const cur = S.nk.sector && S.nk.sector !== 'own' ? S.nk.sector : '';
    title = 'Ваша <span class="fk">отрасль</span>'; body = `<p class="fsub">Сейчас: ${esc(secText() || 'не выбрана')}</p><div class="fpks">${pickSearch({id:'msec', items:SECTORS.map(s => ({v:s.id, t:fxSecName(s.id)})), value:cur, ph:'Найти отрасль', act:'fmSec', own:'Своя отрасль', label:'Отрасли'})}</div>
      <label class="fswitch"><input type="checkbox" role="switch" data-c="fexp"${S.fx.expInd ? ' checked' : ''}><span>Важно, чтобы у исполнителя был опыт в этой отрасли</span><i aria-hidden="true"></i></label>`; }
  else if (k === 'size') { const size = S.fx.ans.size || ''; title = fxH(qSpec('size').h); body = `<div class="fopts" role="radiogroup" aria-label="Сотрудников">${QBANK.common.company.size.o.map((o, i) => fo({name:'fmsize', value:o[0], on:size === o[0], text:esc(o[0]), c:'fmsize', i})).join('')}</div>`; }
  else { const q = qSpec(k); title = fxH(q.h); body = qRows(k); }
  return `<div class="fmodal" role="dialog" aria-modal="true" aria-labelledby="fm-h"><div class="fmodal-bg" data-a="fmClose"></div>
    <div class="fmodal-box"><button class="fround fm-x" data-a="fmClose" aria-label="Закрыть без изменений">${ICON.close}</button>
      <h2 id="fm-h">${title}</h2>${body}${fxErr('fm-err')}
      <div class="facts"><button class="btn fbtn fbtn-q" data-a="fmClose">Отмена</button><button class="btn primary fbtn" id="next" data-a="fmSave">Сохранить</button></div></div></div>`; }
A.fmSec = d => { if (d.v === '__own') { const t = String(d.text || '').trim(); if (t.length >= 2) fxSetWords(t); } else fxSetSector(d.v); pksReset('msec'); render(); const b = document.querySelector('.fmodal #next'); if (b) b.focus(); };
C.fmsize = el => { S.fx.ans.size = el.value; };
A.fxSys = d => { const a = S.brief.systems, i = a.indexOf(d.i); if (i >= 0) a.splice(i, 1); else a.push(d.i); S.auto.systems = false; render(); const el = document.querySelector(`[data-a="fxSys"][data-i="${CSS.escape(d.i)}"]`); if (el) el.focus(); };
A.fmSave = () => { const k = S.fx.modal; if (!k) return;
  if (k.includes(':') || k === 'start' || k === 'role') { const e = ansErr(k); if (e) return fxFail(e, '.fmodal .fo input'); }
  S.err = ''; S.fx.modal = null; S.fx.snap = null; fxReMatch(); render(); fxRefocus(); };
A.fmClose = () => { const f = S.fx, s = f.snap;
  if (s) { f.ans = s.ans; f.own = s.own; S.brief.systems = s.systems; S.nk = s.nk; S.brief.industry = s.industry; f.expInd = s.expInd; }
  S.err = ''; f.modal = null; f.snap = null; render(); fxRefocus(); };
A.fxSend = () => { S.err = ''; S.fx.code.err = ''; go('contact'); };

/* ---------- контакт и код ---------- */
const fxPhoneOk = v => { if (/[A-Za-zА-Яа-яЁё]/.test(v)) return null; let d = v.replace(/\D/g, ''); if (d.length === 11 && /^[78]/.test(d)) d = d.slice(1); return d.length === 10 ? d : null; };
const fxPhoneFmt = d => `+7 ${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8, 10)}`;
const fxMailOk = v => /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(v.trim());
V.contact = () => { const c = S.fx.code, ph = c.mode === 'phone';
  return `<div class="fpage fcol${fxA()}">
  <h1>Куда прислать <span class="fk">предложения</span></h1>
  <p class="fsub">Пришлём код подтверждения. Контакт увидит только исполнитель, которого вы выберете.</p>
  <form data-f="fxContact" novalidate class="fform fct">
    <div class="fseg fseg-2" role="radiogroup" aria-label="Способ связи"><button type="button" role="radio" aria-checked="${ph}" data-a="fxMode" data-id="phone">Телефон</button><button type="button" role="radio" aria-checked="${!ph}" data-a="fxMode" data-id="email">Почта</button></div>
    <div class="ff"><label class="sr" for="fct-in">${ph ? 'Телефон' : 'Почта'}</label><input id="fct-in" type="${ph ? 'tel' : 'email'}" data-bind="fx.code.${ph ? 'phone' : 'email'}" value="${esc(ph ? c.phone : c.email)}" placeholder="${ph ? '+7 900 000-00-00' : 'name@company.ru'}" autocomplete="${ph ? 'tel' : 'email'}" inputmode="${ph ? 'tel' : 'email'}" maxlength="${ph ? 20 : 80}"${c.err ? ' aria-invalid="true" aria-describedby="ct-err"' : ''}></div>
    ${c.err ? `<p class="err ferr" id="ct-err" role="alert">${esc(c.err)}</p>` : ''}
    <div class="facts facts-l"><button class="btn primary fbtn" type="submit">Получить код${FX_ARR}</button></div>
  </form></div>`; };
A.fxMode = d => { S.fx.code.mode = d.id; S.fx.code.err = ''; render(); focusId('fct-in'); };
F.fxContact = () => { const c = S.fx.code, ph = c.mode === 'phone';
  if (ph) { const d = fxPhoneOk(c.phone); if (!d) { c.err = 'Проверьте номер: после +7 нужно 10 цифр'; render(); focusId('fct-in'); return; } c.phone = fxPhoneFmt(d); }
  else if (!fxMailOk(c.email)) { c.err = 'Проверьте адрес: не хватает @ или домена'; render(); focusId('fct-in'); return; }
  c.err = ''; c.d = ['', '', '', '']; c.at = Date.now(); c.hint = String(1000 + Math.floor(Math.random() * 9000)); go('fcode'); setTimeout(() => focusId('fd-0'), 30); };
V.fcode = () => { const c = S.fx.code, ph = c.mode === 'phone', who = ph ? c.phone : c.email.trim();
  return `<div class="fpage fcol fcode${fxA()}">
  <h1>${ph ? 'Введите код из СМС' : 'Введите код из письма'}</h1>
  <p class="fsub">Код ушёл на ${esc(who)}. <button class="link" data-a="back">Изменить</button></p>
  <form data-f="fxCode" novalidate>
    <div class="fdig" role="group" aria-label="Код из 4 цифр">${[0, 1, 2, 3].map(i => `<input id="fd-${i}" class="fd" type="text" inputmode="numeric" autocomplete="${i ? 'off' : 'one-time-code'}" value="${esc(c.d[i])}" aria-label="Цифра ${i + 1}"${c.err ? ' aria-invalid="true"' : ''}>`).join('')}</div>
    ${c.err ? `<p class="err ferr" id="cd-err" role="alert">${esc(c.err)}</p>` : ''}
    <p class="ftimer" id="fcode-t">${fxTimerHtml()}</p>
    <div class="fproto"><span>В прототипе код не отправляется. Введите любые 4 цифры или нажмите на код:</span> <button type="button" class="fcode-h" data-a="fxFillCode" aria-label="Подставить код ${c.hint.split('').join(' ')}">${esc(c.hint)}</button></div>
    <div class="facts facts-l"><button class="btn primary fbtn" type="submit" id="fcode-ok">Подтвердить${FX_ARR}</button></div>
  </form></div>`; };
const fxLeftSec = () => Math.max(0, 59 - Math.floor((Date.now() - S.fx.code.at) / 1000));
const fxTimerHtml = () => { const s = fxLeftSec(); return s > 0 ? `Новый код через 0:${String(s).padStart(2, '0')}` : '<button type="button" class="link" data-a="fxResend">Запросить новый код</button>'; };
let FX_TICK = null;
function fxCodeTick() { if (S.view !== 'fcode') { if (FX_TICK) { clearInterval(FX_TICK); FX_TICK = null; } return; }
  if (!FX_TICK) FX_TICK = setInterval(() => { const el = document.getElementById('fcode-t'); if (!el || S.view !== 'fcode') return fxCodeTick(); if (el.querySelector('button')) return; el.innerHTML = fxTimerHtml(); }, 1000); }
A.fxResend = () => { const c = S.fx.code; c.at = Date.now(); c.hint = String(1000 + Math.floor(Math.random() * 9000)); c.d = ['', '', '', '']; c.err = ''; render(); focusId('fd-0'); };
A.fxFillCode = () => { const c = S.fx.code; c.d = c.hint.split(''); c.err = ''; render(); focusId('fcode-ok'); };
F.fxCode = () => { const c = S.fx.code; if (c.d.join('').replace(/\D/g, '').length !== 4) { c.err = 'Код состоит из 4 цифр'; render(); focusId('fd-' + Math.max(0, c.d.findIndex(x => !x))); return; } c.err = ''; fxMakeRequest(); };
document.addEventListener('input', e => { const el = e.target; if (!el.classList || !el.classList.contains('fd')) return; const c = S.fx.code, i = +el.id.slice(3), v = el.value.replace(/\D/g, '');
  if (v.length > 1) { v.slice(0, 4 - i).split('').forEach((x, k) => { c.d[i + k] = x; const n = document.getElementById('fd-' + (i + k)); if (n) n.value = x; }); focusId('fd-' + Math.min(3, i + v.length)); return; }
  el.value = v; c.d[i] = v; if (c.err) { c.err = ''; const er = document.getElementById('cd-err'); if (er) er.remove(); }
  if (v && i < 3) focusId('fd-' + (i + 1)); else if (v && i === 3) focusId('fcode-ok'); });
document.addEventListener('keydown', e => { const el = e.target; if (!el.classList || !el.classList.contains('fd')) return; const i = +el.id.slice(3);
  if (e.key === 'Backspace' && !el.value && i > 0) { e.preventDefault(); S.fx.code.d[i - 1] = ''; const p = document.getElementById('fd-' + (i - 1)); if (p) { p.value = ''; p.focus(); } }
  else if (e.key === 'ArrowLeft' && i > 0) focusId('fd-' + (i - 1)); else if (e.key === 'ArrowRight' && i < 3) focusId('fd-' + (i + 1)); });
document.addEventListener('paste', e => { const el = e.target; if (!el.classList || !el.classList.contains('fd')) return; const t = (e.clipboardData && e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 4); if (!t) return; e.preventDefault();
  t.split('').forEach((x, k) => { S.fx.code.d[k] = x; const n = document.getElementById('fd-' + k); if (n) n.value = x; }); focusId(t.length === 4 ? 'fcode-ok' : 'fd-' + t.length); });
/* телефон без букв: лишнее срезается сразу при вводе */
document.addEventListener('input', e => { const el = e.target; if (el.id !== 'fct-in' || S.fx.code.mode !== 'phone') return; const v = el.value.replace(/[^\d+\-\s()]/g, ''); if (v !== el.value) { el.value = v; S.fx.code.phone = v; } if (S.fx.code.err) { S.fx.code.err = ''; const er = document.getElementById('ct-err'); if (er) er.remove(); el.removeAttribute('aria-invalid'); } }, true);

/* ---------- запрос и подбор исполнителей ---------- */
function defaultPicks() { const all = market().filter(p => p.id !== S.avoid && p.clean !== false), own = all.filter(p => casesOf(S.task, p.id).length); return [...own, ...all.filter(p => !own.includes(p))].slice(0, MAXP).map(p => p.id); }
/* совпадение с брифом по правилам прототипа: задача, подтверждённые проекты, отрасль, программы */
function fxMatchRaw(p, r) { const cs = casesOf(r.task, p.id), conf = cs.filter(c => c.outcome !== 'missed').length, sys = p.stack.filter(x => (r.systems || []).includes(x)).length;
  return (p.solutions.includes(r.task) ? 40 : 0) + Math.min(conf, 3) * 9 + (r.industry && p.industries.includes(r.industry) ? 16 : 0) + Math.min(sys, 3) * 5 + Math.min(p.years || 0, 8) * 0.5; }
function fxMatchAll(r) { const list = r.to.map(id => ({id, m:Math.min(96, Math.round(fxMatchRaw(perf[id], r)))})).sort((a, b) => b.m - a.m);
  list.forEach((x, i) => { if (i && x.m >= list[i - 1].m) x.m = list[i - 1].m - 2 - i; x.m = Math.max(35, x.m); });
  r.to = list.map(x => x.id); r.match = Object.fromEntries(list.map(x => [x.id, x.m])); }
function fxReMatch() { const r = S.request; if (!r || S.view !== 'fproj') return; r.systems = [...S.brief.systems]; r.industry = S.industry || S.brief.industry || r.industry; fxMatchAll(r); }
function fxMakeRequest() { S.picks = null; fixPicks();
  const b = S.brief, c = S.fx.code, to = S.picks.slice(0, MAXP), contact = c.mode === 'phone' ? c.phone : c.email.trim();
  S.request = {id:'own', task:S.task, title:fxMainLabel(), industry:S.industry || b.industry || null, city:b.city.trim(), deadline:null, words:ctxText(), declined:{}, people:null, systems:[...b.systems], sum:null,
    budget:budgetText() || (S.budget.mode === 'none' ? 'пока не знаю, подскажут исполнители' : null), contact, survey:false, to, offers:{}, opened:{}, later:false, outcome:null, outcomeFor:null, due:dueText(),
    calc:S.loss != null ? calc(S.task, S.loss) : null, at:new Date()};
  fxMatchAll(S.request);
  S.request.to.forEach((id, i) => { S.request.offers[id] = mkOffer(perf[id], S.request, i); });
  S.fx.proj = {tab:'offers', chosen:null, open:{}};
  S.me = null; S.view = 'fproj'; S.stack = [['home', 'customer']]; render(true); }

/* ---------- исполнители: один столбец богатых строк ---------- */
const FX_TONES = [['#E9EEFA', '#2C3E86'], ['#E7F2EC', '#1E5A3C'], ['#F5EDE2', '#7A4A1C'], ['#EFEAF6', '#4E3683'], ['#E8F0F3', '#25525F'], ['#F4E9EC', '#7C2F45']];
const FX_KINDW = /^(студия|бюро|мастерская|агентство|лаборатория|команда|инженерное)$/i;
function fxAva(p) { const words = p.name.replace(/,.*$/, '').split(/\s+/).filter(w => !FX_KINDW.test(w)), mono = (words.length > 1 && !/^[А-ЯЁ]\.?$/.test(words[1]) ? words[0][0] + words[1][0] : (words[0] || p.name)[0]).toUpperCase();
  const t = FX_TONES[[...p.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % FX_TONES.length];
  return `<span class="fava" style="background:${t[0]};color:${t[1]}" aria-hidden="true">${esc(mono)}</span>`; }
const FX_OUT_ORDER = {full:0, partial:1, missed:2};
function fxProjects(p, r) { const all = D.cases.filter(c => c.performer === p.id).sort((a, b) => (b.solution === r.task) - (a.solution === r.task) || FX_OUT_ORDER[a.outcome] - FX_OUT_ORDER[b.outcome]);
  const ok = all.filter(c => c.outcome !== 'missed'); return [...ok, ...all.filter(c => c.outcome === 'missed')]; }
const fxHead = c => (CTEXT[c.id] && CTEXT[c.id].headline) || `${c.metric}: ${num(c.base)} → ${num(c.fact)} ${c.unit}`;
function fxProbe(m) { return m >= 80 ? ['strong', 'Проба: сильная работа'] : m >= 62 ? ['mid', 'Проба: зачтена'] : ['weak', 'Проба: зачтена с оговорками']; }
function fxWhy(p, r) { const out = [], cs = casesOf(r.task, p.id), ind = r.industry, sys = p.stack.filter(x => r.systems.includes(x));
  if (cs.length) out.push(`${cs.length} ${plural(cs.length, 'проект', 'проекта', 'проектов')} по такой же задаче${cs.some(c => c.outcome === 'full') ? ', цель достигнута' : ''}`);
  else out.push('По этой задаче берётся впервые, опыт в соседних');
  if (ind && p.industries.includes(ind)) { const sc = fxSecOfInd(ind); out.push('Работал в вашей отрасли: ' + fxLow(sc ? fxSecName(sc.id) : inds[ind].name)); }
  if (sys.length) out.push('Знает ваши программы: ' + sys.slice(0, 3).join(', '));
  out.push(`На рынке ${num(p.years)} ${plural(Math.ceil(p.years), 'год', 'года', 'лет')}, по реестрам судов и долгов нет`);
  return out.slice(0, 3); }
function fxRow(p, i) { const r = S.request, P = S.fx.proj, o = r.offers[p.id] || (r.offers[p.id] = mkOffer(p, r, i)), m = (r.match || {})[p.id] || 50, pr = fxProjects(p, r), mini = pr.slice(0, 2);
  const conf = casesOf(r.task, p.id).filter(c => c.outcome !== 'missed').length, probe = fxProbe(m), hi = Math.round(o.price * 1.3 / 10000) * 10000, w2 = o.weeks + 2;
  const chosen = P.chosen === p.id, open = !!P.open[p.id], dim = P.chosen && !chosen;
  return `<article class="frw${chosen ? ' on' : ''}${dim ? ' dim' : ''}" style="--i:${i}" aria-labelledby="rw-${p.id}">
    <div class="frw-top">${fxAva(p)}
      <div class="frw-id"><h3 id="rw-${p.id}">${esc(p.name)}</h3><p>${esc(p.city)} · ${esc(p.about)}</p></div>
      <div class="frw-m"><b>${m}%</b><i class="frw-bar" aria-hidden="true"><i style="width:${m}%"></i></i><span>Совпадение с брифом</span></div></div>
    <div class="frw-meta"><span><small>Цена</small>${rangeShort(o.price, hi)}</span><span><small>Срок</small>${o.weeks}-${w2} ${plural(w2, 'неделя', 'недели', 'недель')}</span><span><small>По вашей задаче</small>${conf ? 'Подтверждённых проектов: ' + conf : 'Подтверждённых проектов пока нет'}</span></div>
    ${mini.length ? `<div class="frw-pr" aria-label="Похожие проекты">${mini.map(c => `<div class="fpj${c.outcome === 'missed' ? ' fpj-x' : ''}"><b>${esc(fxHead(c))}</b><span>${esc(c.client)}</span></div>`).join('')}</div>` : ''}
    <div class="frw-sel"><span class="frw-sk">Отбор пройден</span><span class="fstages">${['Реестры', 'Слово заказчиков', 'Проба', 'Разговор'].map(s => `<span><i aria-hidden="true">${FX_CHK}</i>${s}</span>`).join('')}</span><span class="frw-n">4 из 4 этапов</span></div>
    ${open ? `<div class="frw-more" id="rm-${p.id}">
      <div><h4>Почему подходит</h4><ul>${fxWhy(p, r).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h4>Все проекты</h4><ul>${pr.map(c => `<li>${esc(c.client)}: ${esc(fxHead(c))}, ${OUT[c.outcome]}</li>`).join('')}</ul></div>
      <div><h4>О команде</h4><p>${KIND[p.kind]}, ${esc(p.city)}. На рынке ${num(p.years)} ${plural(Math.ceil(p.years), 'год', 'года', 'лет')}. Работает с: ${esc(p.stack.join(', '))}.</p></div></div>` : ''}
    ${chosen ? `<div class="frw-ok" role="status" tabindex="-1"><b>Вы выбрали ${esc(p.name)}</b><p>Исполнитель получит ваш контакт и свяжется в течение рабочего дня. Остальные предложения остаются в вашем запросе.</p><p class="fnote">В прототипе контакт никуда не уходит. Ваш контакт: ${esc(r.contact)}.</p></div>` : ''}
    <div class="frw-a"><span class="fprobe fprobe-${probe[0]}">${probe[1]}</span><span class="fdemo">демо</span><span class="sp"></span>
      <button class="btn fbtn fbtn-q" data-a="fxMore" data-id="${p.id}" aria-expanded="${open}"${open ? ` aria-controls="rm-${p.id}"` : ''}>${open ? 'Свернуть' : 'Подробнее'}</button>
      ${chosen ? `<button class="btn fbtn fbtn-q" data-a="fxUnchoose">Выбрать другого</button>` : `<button class="btn primary fbtn" data-a="fxChoose" data-id="${p.id}">Выбрать</button>`}</div>
  </article>`; }
V.fproj = () => { const r = S.request; if (!r) return `<div class="fpage fcol"><h1>Запроса пока нет</h1>${fxNext('know', 'Описать задачу')}</div>`;
  const P = S.fx.proj || (S.fx.proj = {tab:'offers', chosen:null, open:{}}), list = r.to.map(id => perf[id]).filter(Boolean), n = list.length, at = r.at instanceof Date ? r.at : new Date(r.at || Date.now());
  return `<div class="fpage fproj${fxA()}">
  <p class="feye">Бриф от ${fmtDate(at)} · ${esc(r.title)}</p>
  <div class="ftabs" role="tablist" aria-label="Разделы запроса">
    <button role="tab" id="tab-offers" aria-selected="${P.tab === 'offers'}" aria-controls="tp" data-a="fxTab" data-id="offers">Предложения <span>${n}</span></button>
    <button role="tab" id="tab-brief" aria-selected="${P.tab === 'brief'}" aria-controls="tp" data-a="fxTab" data-id="brief">Бриф</button>
    <span class="sp"></span><button class="link freset" data-a="resetRequest">Начать заново</button></div>
  <div id="tp" role="tabpanel" aria-labelledby="tab-${P.tab}">
  ${P.tab === 'offers' ? `<div class="fof-head"><h1>${fxCap(fxOffers(n))} по вашей задаче</h1>
      <p>Все исполнители прошли отбор и прочитали бриф. Сравните цену, срок и похожие проекты, для разговора выберите одного.</p>
      <p class="fnote">Исполнители и их проекты демонстрационные. В рабочей версии предложения приходят за несколько дней, здесь показаны сразу. Совпадение с брифом считается по правилам прототипа: задача, подтверждённые проекты, отрасль и программы.</p></div>
    <div class="frws">${list.map(fxRow).join('')}</div>
    <p class="fof-foot"><button class="link" data-a="asPerformer">Как бриф видит исполнитель <span aria-hidden="true">&nbsp;→</span></button><button class="link freset" data-a="resetRequest">Начать заново</button></p>`
  : `<h1 class="sr">Бриф</h1><div class="fbr-cards fbr-one">${fxCards(true)}</div><p class="fnote">Правки сохраняются в этом браузере вместе с запросом. <button class="link" data-a="resetRequest">Начать заново</button></p>`}
  </div></div>${fxModal()}`; };
A.fxTab = d => { S.fx.proj.tab = d.id; S.fx.edit = null; S.fx.modal = null; render(); focusId('tab-' + d.id); };
A.fxChoose = d => { const r = S.request; S.fx.proj.chosen = d.id; r.opened = {[d.id]:true}; render(); const el = document.querySelector('.frw.on .frw-ok'); if (el) el.focus({preventScroll:false}); };
A.fxUnchoose = () => { const id = S.fx.proj.chosen; S.fx.proj.chosen = null; S.request.opened = {}; render(); const el = document.querySelector(`[data-a="fxChoose"][data-id="${id}"]`); if (el) el.focus(); };
A.fxMore = d => { const P = S.fx.proj; P.open[d.id] = !P.open[d.id]; render(); const el = document.querySelector(`[data-a="fxMore"][data-id="${d.id}"]`); if (el) el.focus({preventScroll:true}); };

/* ---------- сохранение запроса: horda.request ---------- */
const FX_KEY = 'horda.request';
function fxSnap() { const f = S.fx, r = Object.assign({}, S.request, {at:(S.request.at instanceof Date ? S.request.at : new Date(S.request.at || Date.now())).toISOString()});
  return {v:12, task:S.task, industry:S.industry, brief:S.brief, budget:S.budget, loss:S.loss === undefined ? null : S.loss, nk:S.nk, words:S.form.words, auto:S.auto, guessed:S.guessed, caseId:S.caseId, p5text:S.p5text,
    fx:{qset:f.qset, ownTask:f.ownTask, tasks:f.tasks, ans:f.ans, own:f.own, company:f.company, expInd:f.expInd, pos:f.pos, ctx:f.ctx, lossSrc:f.lossSrc, seenQ:f.seenQ, pre:f.pre, code:{mode:f.code.mode, phone:f.code.phone, email:f.code.email}, proj:f.proj},
    request:r}; }
function fxSave() { try { localStorage.setItem(FX_KEY, JSON.stringify(fxSnap())); } catch (e) {} }
function fxLoad() { try { const d = JSON.parse(localStorage.getItem(FX_KEY) || 'null'); return d && d.request && d.task && sols[d.task] ? d : null; } catch (e) { return null; } }
function fxRestore(d) { const f = fxNew();
  Object.assign(f, d.fx || {}); f.code = Object.assign(fxNew().code, (d.fx || {}).code || {}); f.proj = Object.assign({tab:'offers', chosen:null, open:{}}, (d.fx || {}).proj || {});
  Object.assign(S, {task:d.task, industry:d.industry || null, brief:Object.assign(newBrief(), d.brief || {}), budget:Object.assign({mode:null, lo:0, hi:0, own:''}, d.budget || {}), loss:d.loss == null ? undefined : d.loss,
    nk:Object.assign(fxNk(), d.nk || {}), auto:d.auto || {}, guessed:!!d.guessed, caseId:d.caseId || null, p5text:d.p5text || '', seen:true, scanned:true, fx:f, via:'A'});
  S.form.words = d.words || ''; S.request = Object.assign({}, d.request, {at:new Date(d.request.at)}); S.picks = S.request.to.slice(); }
/* для главной: есть ли сохранённый запрос */
function savedRequest() { const d = fxLoad(); if (d) return {title:d.request.title || taskLabel(d.task)}; return S.request ? {title:S.request.title || ''} : null; }
A.myRequest = () => { const d = fxLoad(); if (d && S.view !== 'fproj') fxRestore(d);
  if (!S.request) return startKnow('');
  S.fx.proj = S.fx.proj || {tab:'offers', chosen:null, open:{}}; S.fx.proj.tab = 'offers';
  if (S.view !== 'fproj') { go('fproj', 'customer'); S.stack = [['home', 'customer']]; } else render(true); };
A.resetRequest = () => { try { localStorage.removeItem(FX_KEY); } catch (e) {} S.request = null; resetPath(); S.nk = fxNk(); S.stack = []; go('home', 'customer'); S.stack = []; };
/* при загрузке страницы сохранённый запрос возвращается; адрес с ?reset стирает его перед показом */
(function fxBoot() { try { if (/[?&]reset\b/.test(location.search)) { localStorage.removeItem(FX_KEY); history.replaceState(null, '', location.pathname); } } catch (e) {}
  const d = fxLoad(); if (d) { try { fxRestore(d); } catch (e) { S.request = null; } } })();

/* ---------- путь от кейса ---------- */
function startFromCase(c) {
  if (!c) return; const demo = c.kind === 'demo' ? D.cases.find(x => x.id === c.id) : null;
  resetPath(); S.nk = fxNk(); S.via = 'C';
  let task = c.solution && c.solution !== 'other' && sols[c.solution] ? c.solution : null, what = c.task || '';
  if (demo) { S.caseId = demo.id; S.brief.industry = demo.industry; S.auto.industry = 'case'; task = task || demo.solution; what = what || sols[demo.solution].short; const s = fxSecOfInd(demo.industry); if (s) S.nk.sector = s.id; }
  else if (c.sector && SECTORS.some(s => s.id === c.sector)) { S.nk.sector = c.sector; const s = SECTORS.find(x => x.id === c.sector); S.brief.industry = s.ind.find(i => inds[i]) || null; S.auto.industry = 'case'; }
  if (!what && task) what = sols[task].short;
  S.form.words = 'Хочу похожее решение: ' + fxLow(what || 'как в кейсе') + (/[.!?]$/.test(what) ? '' : '.');
  const company = c.company || (demo && demo.client) || '';
  S.brief.comment = S.form.words + (company ? ` Образец: кейс ${company}${c.place ? ', ' + c.place : ''}.` : '');
  const ind = S.brief.industry, au = S.auto.industry; extract(S.form.words); S.auto.systems = S.brief.systems.length ? 'case' : false;
  if (ind) { S.brief.industry = ind; S.auto.industry = au; }
  S.scanned = true;
  if (task) { S.task = task; S.p5preset = task; S.p5src = 'case'; S.fx.tasks = [task]; go('pick5', 'customer'); }
  else go('describe', 'customer');
}
A.same = d => startFromCase({kind:'demo', id:d.id});

/* ---------- клавиатура: Enter жмёт главную кнопку, окно закрывается по Escape и держит фокус ---------- */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.fx && S.fx.edit && !S.fx.modal && (S.view === 'ready' || S.view === 'fproj')) { e.preventDefault(); A.fxInlineX(); return; }
  const m = document.querySelector('#app .fmodal');
  if (m && e.key === 'Escape') { e.preventDefault(); A.fmClose(); return; }
  if (m && e.key === 'Tab') { const f = [...m.querySelectorAll('button:not([disabled]),input,textarea,select')].filter(x => x.offsetParent !== null); if (!f.length) return;
    const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } else if (!m.contains(document.activeElement)) { e.preventDefault(); a.focus(); } return; }
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !isFocus()) return;
  const t = e.target; if (!t || t.id === 'own-input' || (t.dataset && t.dataset.pksIn)) return;
  const nxt = () => { const b = (m && m.querySelector('#next')) || document.getElementById('next'); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (t.id === 'p5-text') return nxt();
  if (t.tagName === 'TEXTAREA' || t.form) return;
  if (t.matches && t.matches('.fo input, .ff input[type=text]')) nxt();
});
document.addEventListener('input', e => { const id = e.target.id;
  if (S.err && ['desc', 'p5-text', 'own-input'].includes(id)) { S.err = ''; const el = document.querySelector('#app .ferr'); if (el) el.remove(); }
  if (id === 'loss-in' && S.fx.lossErr) { S.fx.lossErr = ''; const el = document.getElementById('loss-err'); if (el) el.remove(); }
  if (S.eng.err && /^eng-/.test(id)) { S.eng.err = ''; const el = document.getElementById('eng-err'); if (el) el.remove(); } });
