/* ---------- действия, формы, каркас страницы ---------- */
function mkOffer(p, r, i) {
  const s = sols[r.task], sums = casesOf(r.task, p.id).map(c => c.sum), base = sums.length ? sums.reduce((a, b) => a + b, 0) / sums.length : s.price.min * 1.3;
  return {price: Math.round(base * (1 + 0.12 * i) / 10000) * 10000, weeks: s.weeks.min + i, goal: `${low(s.metric)} ${s.dir === 'decrease' ? 'ниже' : 'выше'} на ${s.pct - i * 5}%`,
    sprice: r.survey ? [15000, 18000, 20000][i % 3] : 0, sterm: 'созвон и страница выводов за 2 дня', credit: true};
}
let calm = false; try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
function startScan() {
  go('scan');
  const steps = S.task ? ['Смотрим, кто уже решал похожее', 'Сверяем результаты и цены'] : ['Читаем ваше описание', 'Ищем задачу среди одиннадцати типовых', 'Смотрим, кто уже решал похожее'];
  let i = 0; const total = calm ? 900 : 2700, tick = () => { i++; const el = document.getElementById('scan-text');
    if (i < steps.length) { if (el) el.textContent = steps[i]; S.scanT = setTimeout(tick, total / steps.length); } else afterScan(); };
  S.scanT = setTimeout(tick, total / steps.length);
}
function afterScan() {
  S.scanT = null; S.scanned = true;
  if (!S.task) { const r = parsePhrase(S.form.words);
    if (r.score >= 1) { S.task = r.id; S.guessed = true; }
    else { S.note = 'Не узнали задачу в описании. Дальше текст будет разбирать языковая модель, пока выберите, что ближе всего.'; S.painPick = null; return swap('pain'); } }
  if (S.seen) { S.picks = null; fixPicks(); return swap('ready'); }
  swap('loss');
}
/* правка из брифа возвращает на бриф тем же шагом назад, а не новым экраном: история не зацикливается */
function backToReady() { const top = S.stack[S.stack.length - 1]; if (top && top[0] === 'ready') uiBack(); else go('ready'); }
function presetBudget() { const b = S.budget, s = sols[S.task]; if (!b.hi) { b.lo = rub2pos(s.price.min); b.hi = rub2pos(s.price.max); } }
function focusId(id) { const el = document.getElementById(id); if (el) el.focus(); }
const A = {
  home() { const v = S.role === 'performer' ? 'pHome' : 'home'; S.err = ''; if (S.view !== v) go(v); else window.scrollTo(0, 0); },
  role(d) { setRole(d.r); },
  back: uiBack,
  sec(d) {
    if (S.view !== 'home') go('home', 'customer');
    const el = document.getElementById(d.id);
    if (el) el.scrollIntoView({behavior: calm ? 'auto' : 'smooth', block:'start'});
  },
  know() { if (S.phrase.trim()) return F.search(); resetPath(); S.via = 'A'; go('describe', 'customer'); },
  dontknow() { const words = S.view === 'describe' ? S.form.words : ''; resetPath(); S.form.words = words; S.via = 'B'; go('pain', 'customer'); },
  quick(d) { resetPath(); S.via = 'Q'; S.task = d.id; startScan(); },
  same(d) { const c = D.cases.find(x => x.id === d.id); resetPath(); S.via = 'C'; S.caseId = c.id; S.task = c.solution; S.industry = c.industry; S.brief.industry = c.industry; startScan(); },
  changeTask() { S.painPick = S.task; S.note = ''; go('pain'); },
  painAll() { S.painAll = true; render(); const el = document.querySelector('[data-c="ans"][data-id="knowledge-assistant"]'); if (el) el.focus(); },
  painNext() { const v = S.painPick; if (!v) return; S.note = '';
    if (v === 'own') { S.task = null; S.picks = null; S.caseId = null; S.scanned = false; go('describe'); return; }
    if (S.task !== v) { S.picks = null; S.caseId = null; S.guessed = false; } S.task = v;
    if (S.seen) { fixPicks(); go('ready'); } else if (S.scanned) go('loss'); else startScan(); },
  lossNext() { const v = S.lossPick; if (v === null) return;
    if (v === 'own') { const m = money(S.lossOwn); if (m < 1000) { S.err = 'Назовите сумму числом, например 120 000 или 1,5 млн.'; render(); focusId('own-input'); return; } S.loss = m; }
    else S.loss = v === 'x' ? null : LOSS[+v].v;
    S.err = ''; if (S.seen) return backToReady();
    if (S.budget.mode === null) { S.budget.mode = 'range'; presetBudget(); } go('budget'); },
  budgetNext() { const b = S.budget; if (b.mode === null) return;
    if (b.mode === 'own' && !b.own.trim()) { S.err = 'Напишите пару слов о бюджете или выберите другой вариант.'; render(); focusId('own-input'); return; }
    S.err = ''; if (S.seen) return backToReady(); S.seen = true; fixPicks(); go('ready'); },
  edit(d) { const k = d.k; S.err = '';
    if (k === 'task') return A.changeTask();
    if (k === 'budget') return go('budget');
    if (k === 'loss' && S.loss != null) return go('loss');
    if (k === 'city') S.auto.city = false; S.edit = k; render(); focusId('ed-in'); },
  setInd(d) { S.brief.industry = d.id; S.industry = d.id; S.auto.industry = false; S.edit = null; render(); },
  setDl(d) { S.brief.deadline = +d.i; S.edit = null; render(); },
  tglSys(d) { S.auto.systems = false; const a = S.brief.systems, i = a.indexOf(d.i); if (i >= 0) a.splice(i, 1); else a.push(d.i); render(); },
  editDone() { S.edit = null; render(); },
  toMarket() { fixPicks(); S.pickNote = ''; S.edit = null; go('market'); },
  toContact() { if (!S.picks.length) return; S.formErr = ''; go('contact'); },
  simulate() { const r = S.request; r.to.forEach((id, i) => { if (!r.offers[id] && !r.declined[id]) r.offers[id] = mkOffer(perf[id], r, i); }); if (S.view === 'request') render(true); else go('request'); },
  myRequest() { if (S.view !== 'request') go('request', 'customer'); },
  open(d) { S.request.opened[d.id] = true; render(); },
  later() { const r = S.request; r.later = true; r.outcomeFor = r.to.find(id => r.opened[id]); render(); },
  outcome(d) { S.request.outcome = d.id; render(); },
  nextTask(d) { const ind = S.request.industry; resetPath(); S.via = 'K'; S.industry = ind; S.brief.industry = ind; S.task = d.id; S.scanned = true; go('loss'); },
  retryTask() { const r = S.request; resetPath(); S.via = 'A'; S.industry = r.industry; S.brief.industry = r.industry; S.task = r.task; S.scanned = true; S.seen = true; S.avoid = r.outcomeFor; S.picks = defaultPicks(); go('market'); },
  copyLink() { const el = document.getElementById('my-link'); try { navigator.clipboard.writeText(el.value).catch(() => {}); } catch (e) {} if (el) el.select(); S.linkCopied = true; render(); },
  asPerformer() { S.me = perf[S.request.to[0]]; go('pInbox', 'performer'); },
  restart() { resetPath(); S.phrase = ''; S.via = 'A'; go('describe'); },
  pSel() { if (!S.sel) S.sel = newSel(); if (S.view !== 'pSel') go('pSel', 'performer'); },
  selHub() { toHub(); },
  selOpen(d) { const i = +d.i; if (!locked(i) && !stopped(i)) go(SELVIEW[i]); },
  selReset() { S.sel = newSel(); render(true); },
  selDetail() { S.sel.detail = true; render(); },
  selAppeal() { S.sel.appeal = true; render(); },
  s1Task(d) { const t = S.sel.app.tasks, i = t.indexOf(d.id); if (i >= 0) t.splice(i, 1); else if (t.length < 3) t.push(d.id); render(); },
  s1Fill() { const a = S.sel.app, ex = ['Ассистент заявок для сети мини-отелей: первый ответ гостю был через 45 минут, стал через 3', 'Разбор звонков для автосервиса: руководитель слушал звонки 10 часов в неделю, стало 2', 'Ассистент по регламентам для учебного центра: поиск ответа занимал 12 минут, стал занимать 3'];
    if (!a.inn.trim()) a.inn = '2310000000'; if (!a.tasks.length) a.tasks = ['requests-assistant', 'call-analytics'];
    a.cases.forEach((c, i) => { if (!c.what.trim()) c.what = ex[i]; });
    if (!a.person.trim()) a.person = 'Анна, руководитель проектов'; if (!a.deputy.trim()) a.deputy = 'Дмитрий, технический директор';
    a.consent = true; S.sel.appErrs = null; render(); },
  refCopy(d) { const r = S.sel.refs[+d.i]; try { navigator.clipboard.writeText(refText(r)).catch(() => {}); } catch (e) {} r.sent = true; evalRefs(); render(); },
  refOpen(d) { const s = S.sel; if (s.refOpen !== +d.i || !s.refDraft) { s.refOpen = +d.i; s.refDraft = {q1:null, q2:null, q3:null, q4:null, q5:null, text:'', who:'', inn:''}; } s.refErr = ''; go('pS2f'); },
  rf(d) { S.sel.refDraft[d.k] = +d.i; S.sel.refErr = ''; render(); },
  refFill() { const d = S.sel.refDraft; RQ.forEach(q => { if (d[q.k] === null) d[q.k] = 0; }); if (!d.text.trim()) d.text = 'Говорил понятно и не пропадал'; if (!d.who.trim()) d.who = 'Сеть мини-отелей, управляющая'; if (!d.inn.trim()) d.inn = '2300000000'; S.sel.refErr = ''; render(); },
  refCheck(d) { const r = S.sel.refs[+d.i]; r.check = d.id === 'yes'; if (r.check) RQ.forEach(q => { if (r.ans[q.k] === null || q.k === 'q1') r.ans[q.k] = 0; }); evalRefs(); render(true); },
  s2Sim() { S.sel.refs.forEach(r => { if (!r.ans) { r.sent = true; r.ans = {q1:0, q2:0, q3:0, q4:0, q5:0, text:'Объяснял простыми словами, на вопросы отвечал в тот же день', who:'демонстрационный заказчик', inn:''}; } }); evalRefs(); render(true); },
  s3Fill() { const id = sampleTask(), t = sols[id], x = S.sel.sample;
    const ex = id === 'requests-assistant'
      ? {price:'180 000', weeks:'4', goal:'Ответ на заявку за 3 минуты вместо 40, вечерние заявки не теряются', questions:'Сколько заявок приходит после 19:00?\nКто сейчас отвечает в мессенджерах?\nВ какой программе ведёте запись?', answer:'Ассистент будет сам записывать пациентов на типовые приёмы и отвечать на частые вопросы в любое время. Совсем без администратора не выйдет: жалобы и сложные случаи должен разбирать человек. Ассистент может перепутать дату или врача, поэтому каждую запись он повторяет пациенту текстом, а сомнительные передаёт администратору.', scheme:'Ассистент подключается к WhatsApp и Telegram клиники, читает расписание из программы записи и предлагает свободные окна. Запись подтверждает текстом и дублирует администратору. Вопросы о лечении и жалобы сразу передаёт человеку. Первую неделю все ответы проверяет администратор, потом только сомнительные. Раз в неделю смотрим, где ассистент ошибся, и правим подсказки.'}
      : {price:String(t.price.min), weeks:String(t.weeks.min), goal:`${t.metric}: ${t.dir === 'decrease' ? 'снижение' : 'рост'} на ${t.pct}%`, questions:'Сколько человек сейчас занято этой работой?\nВ каких программах ведёте учёт?\nКто будет проверять результат?', answer:'Типовые случаи система возьмёт на себя уже в первый месяц. Запустить за неделю и совсем без людей не получится: сомнительные случаи должен проверять сотрудник. На нетиповых случаях система может ошибиться, поэтому первую неделю проверяем всё вручную.', scheme:'Подключаемся к программам заказчика и забираем данные по типовым случаям. Система обрабатывает их и показывает результат сотруднику. Сомнительные случаи она помечает и передаёт человеку. Первую неделю сотрудник проверяет все ответы, потом только помеченные. Раз в неделю разбираем ошибки и правим настройки.'};
    Object.keys(ex).forEach(k => { if (!String(x[k]).trim()) x[k] = ex[k]; }); S.sel.sampleErrs = null; render(); },
  s3Sim() { const s = S.sel; s.sampleRes.shown = true; s.st[2] = s.sampleRes.peer >= 3 ? 'done' : 'fail'; if (s.st[2] === 'done' && s.st[3] === 'todo') s.st[3] = 'doing'; render(true); },
  s4Slot(d) { S.sel.slot = slots()[+d.i]; S.sel.st[3] = 'wait'; render(true); },
  s4Move() { const s = S.sel; s.slot = null; s.moved = true; s.st[3] = 'doing'; render(true); },
  s4Talk(d) { const s = S.sel, t = Object.assign({}, TALK[d.id]);
    if (t.noshow) { t.why = 'неявка на разговор без предупреждения'; s.st[3] = 'fail'; }
    else { const sum = t.sc.reduce((x, y) => x + y, 0);
      if (t.sc[1] < 3) { t.why = 'уважение к заказчику в разговоре оценено в ' + t.sc[1] + ' из 4 при проходном балле 3'; s.st[3] = 'fail'; }
      else if (sum < 12 || Math.min(...t.sc) < 2) { t.why = 'разговор набрал ' + sum + ' из 16 при проходном балле 12'; s.st[3] = 'fail'; }
      else s.st[3] = 'done'; }
    s.talk = t; render(true); },
  pInbox() { if (!S.me) S.me = perf[(S.request && S.request.to[0]) || 'p-polden']; if (S.view !== 'pInbox') go('pInbox', 'performer'); },
  pOpen(d) { S.openReq = d.id; S.offer = {price:'', weeks:'', goal:'', sprice:'', sterm:'', credit:true, questions:''}; S.offerErr = ''; go('pReq'); },
  pExample() { const r = inbox().find(x => x.id === S.openReq), s = sols[r.task], sums = casesOf(r.task, S.me.id).map(c => c.sum);
    S.offer = {price:String(sums.length ? Math.max(...sums) : s.price.min), weeks:String(s.weeks.min), goal:`${s.metric} ${s.dir === 'decrease' ? 'ниже' : 'выше'} на ${s.pct}%`, sprice: r.survey ? '18000' : '', sterm: r.survey ? 'созвон и страница выводов за 2 дня' : '', credit:true, questions:S.offer.questions}; S.offerErr = ''; render(); },
  pDecline() { S.declineAsk = true; render(true); },
  pDeclineNo() { S.declineAsk = false; render(true); },
  pDeclineOk() { S.declineAsk = false; const r = inbox().find(x => x.id === S.openReq); r.declined[S.me.id] = true; render(true); },
  toCustomer() { go('request', 'customer'); }
};
const F = {
  search() { const t = S.phrase.trim();
    if (!t) { S.err = 'Напишите пару слов о задаче или нажмите Не знаю, с чего начать.'; render(); focusId('find'); return; }
    resetPath(); S.via = 'K'; S.form.words = t; S.brief.comment = t; extract(t); startScan(); },
  describe() { const t = S.form.words.trim();
    if (t.length < 10) { S.err = 'Напишите хотя бы пару слов: что сейчас делают вручную.'; render(); focusId('desc'); return; }
    S.err = ''; S.task = null; S.brief.comment = t; extract(t); startScan(); },
  saveLoss() { const m = money(S.lossDraft);
    if (m < 1000) { S.err = 'Назовите сумму числом, например 120 000 или 1,5 млн.'; render(); focusId('ed-in'); return; }
    S.loss = m; S.lossPick = 'own'; S.lossOwn = S.lossDraft; S.edit = null; S.err = ''; render(); },
  editDone() { S.edit = null; render(); },
  send() { const c = S.form.contact.trim(); const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c) || c.replace(/\D/g, '').length >= 10;
    if (!ok) { S.formErr = 'Напишите телефон с кодом или адрес почты: на него придёт ответ.'; render(); focusId('contact'); return; }
    const to = market().filter(p => S.picks.includes(p.id)).map(p => p.id), b = S.brief;
    if (!to.length) { fixPicks(); return go('market'); }
    S.request = {id:'own', task:S.task, industry:S.industry || b.industry || null, city:b.city.trim(), deadline:b.deadline, words:(b.comment || '').trim(), declined:{}, people:null, systems:[...b.systems], sum:null, budget:budgetText(),
      contact:c, survey:false, to, offers:{}, opened:{}, later:false, outcome:null, outcomeFor:null, due:dueText(), calc: S.loss != null ? calc(S.task, S.loss) : null};
    S.me = null; S.formErr = ''; S.view = 'sent'; S.stack = [['home', 'customer']]; render(true); },
  s1() { const s = S.sel, a = s.app, e = {};
    if (![10, 12].includes(a.inn.replace(/\D/g, '').length)) e.inn = 'В ИНН должно быть 10 или 12 цифр.';
    if (!a.tasks.length) e.tasks = 'Отметьте хотя бы один тип задач.';
    a.cases.forEach((c, i) => { if (!c.what.trim()) e['c' + i] = 'Опишите внедрение: что сделали и что изменилось.'; else if (!/\d/.test(c.what)) e['c' + i] = 'Добавьте цифру: что было и что стало.'; });
    if (!a.person.trim()) e.person = 'Назовите человека, который будет вести переписку с заказчиками.';
    if (!a.deputy.trim()) e.deputy = 'Назовите заместителя: заказчик не должен остаться без ответа.';
    if (!a.consent) e.consent = 'Отметьте согласие на запись. Разговор без записи здесь не показан.';
    const first = Object.keys(e)[0]; s.appErrs = first ? e : null;
    if (first) { render(); const el = document.querySelector(first === 'tasks' ? '[data-a="s1Task"]' : '#s1-' + first); if (el) el.focus(); return; }
    s.st[0] = 'done'; s.st[1] = 'doing'; s.st[2] = 'doing';
    s.refs = [0, 2].map((i, n) => ({i, what:a.cases[i].what.trim(), code:['k7f2', 'p9d4'][n], sent:false, ans:null}));
    toHub(); },
  refForm() { const s = S.sel, d = s.refDraft, fail = (msg, sel) => { s.refErr = msg; render(); const el = document.querySelector(sel); if (el) el.focus(); };
    if (d.q1 === null) return fail('Ответьте на первый вопрос: это ваш проект?', '[data-k="q1"]');
    if (d.q1 === 0) { const miss = RQ.find(q => d[q.k] === null); if (miss) return fail('Остался без ответа вопрос: ' + miss.q, '[data-k="' + miss.k + '"]'); if (!d.who.trim()) return fail('Укажите компанию и должность: так сервис понимает, кто ответил.', '#rf-who'); }
    const r = s.refs[s.refOpen]; r.sent = true; r.ans = Object.assign({}, d, {text:d.text.trim()}); s.refErr = ''; s.refDraft = null; evalRefs(); back(); },
  s3() { const s = S.sel, x = s.sample, e = {}, pr = money(x.price), w = wc(x.scheme);
    if (!pr) e.price = 'Назовите цену числом, например 180 000 или 1,5 млн.'; else if (pr < 1000) e.price = 'Цена меньше 1000 ₽. Проверьте число.';
    if (!+String(x.weeks).replace(/\D/g, '')) e.weeks = 'Назовите срок в неделях числом.';
    if (!x.goal.trim()) e.goal = 'Напишите цель: что изменится у заказчика.';
    if (!x.questions.trim()) e.q = 'Задайте заказчику хотя бы один вопрос.';
    if (wc(x.answer) < 15) e.ans = 'Ответьте директору хотя бы парой предложений: что получится, что нет, где возможна ошибка.';
    if (!w) e.scheme = 'Опишите схему решения для коллеги.'; else if (w > 150) e.scheme = 'В схеме ' + w + ' слов, нужно до 150.';
    const first = Object.keys(e)[0]; s.sampleErrs = first ? e : null;
    if (first) { render(); const el = document.getElementById('s3-' + first); if (el) el.focus(); return; }
    s.sampleRes = evalSample(); s.st[2] = 'wait'; render(true); },
  offer() { const o = S.offer, price = money(o.price), weeks = +String(o.weeks).replace(/\D/g, ''); const r = inbox().find(x => x.id === S.openReq);
    const fail = (msg, id) => { S.offerErr = msg; render(); const el = document.getElementById(id); if (el) el.focus(); };
    if (!price) return fail('Назовите цену цифрами, например 180 000 или 1,5 млн.', 'o-price');
    if (price < 1000) return fail('Цена меньше 1000 ₽. Проверьте число: можно написать 180 000 или 1,5 млн.', 'o-price');
    if (!weeks) return fail('Назовите срок в неделях цифрой.', 'o-weeks');
    const sprice = r.survey ? money(o.sprice) : 0;
    if (r.survey && !sprice) return fail('Заказчик просит разбор задачи: назовите его цену.', 'o-sprice');
    r.offers[S.me.id] = {price, weeks, goal:o.goal.trim() || 'цель не названа', sprice, sterm:o.sterm.trim() || 'срок не указан', credit:o.credit, questions:o.questions.trim()}; S.offerErr = ''; render(true); }
};
function evalRefs() { const s = S.sel, r = s.refs, st = r.map(refState);
  if (st.includes('no')) { s.st[1] = 'fail'; s.refFail = 'заказчик ответил, что проекта не было, и звонок оператора это подтвердил'; }
  else if (st.every(x => x === 'ok')) { if (r.every(x => x.ans.q5 === 1)) { s.st[1] = 'fail'; s.refFail = 'оба заказчика ответили, что не наняли бы вас снова'; } else s.st[1] = 'done'; }
  else s.st[1] = r.some(x => !x.ans && !x.sent) ? 'doing' : 'wait'; }
function toHub() { if (S.view !== 'pSel') go('pSel', 'performer'); else render(true); }
const C = {
  ans(el) { const k = el.name, v = el.value; S.err = '';
    if (k === 'bmode') { S.budget.mode = v; if (v === 'range') presetBudget(); render(); if (v === 'own') focusId('own-input'); return; }
    const prev = S[k]; S[k] = v;
    if (k === 'lossPick' && (v === 'own' || prev === 'own')) { render(); if (v === 'own') focusId('own-input'); }
    else { const b = document.getElementById('next'); if (b) b.disabled = false; } },
  pick(el) { const id = el.dataset.id, i = S.picks.indexOf(id); S.pickNote = '';
    if (el.checked && i < 0) { if (S.picks.length >= 3) S.pickNote = 'Можно выбрать троих. Снимите одного, чтобы добавить другого.'; else S.picks.push(id); }
    else if (!el.checked && i >= 0) S.picks.splice(i, 1);
    render(); },
  selConsent(el) { S.sel.app.consent = el.checked; },
  credit(el) { S.offer.credit = el.checked; }
};
function setRole(r) { if (S.role !== r) go(r === 'performer' ? 'pHome' : 'home', r); }
function budgetMove(el) { const b = S.budget, lo = el.dataset.r === 'lo', gap = 6;
  if (lo) b.lo = Math.max(0, Math.min(+el.value, b.hi - gap)); else b.hi = Math.min(100, Math.max(+el.value, b.lo + gap));
  el.value = lo ? b.lo : b.hi; el.setAttribute('aria-valuetext', short(pos2rub(+el.value)));
  const fill = document.getElementById('bud-fill'); fill.style.left = b.lo + '%'; fill.style.width = (b.hi - b.lo) + '%';
  document.getElementById('bud-out').textContent = budgetText();
  document.getElementById('hist').innerHTML = budgetBars();
  document.getElementById('bud-lo').style.zIndex = lo ? 2 : 1; document.getElementById('bud-hi').style.zIndex = lo ? 1 : 2; }

/* ---------- каркас страницы ---------- */
const WIDTH = {pSel:'wide', pS2:'mid', pS3:'mid', pS4:'mid', request:'wide', pInbox:'wide'};
const FOCUS = {describe:18, pain:18, scan:34, loss:50, budget:76, ready:100, market:100, contact:100, sent:100};
const LOGO = '<svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="9" fill="#2F4BFF"/><circle cx="14" cy="14" r="8.5" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.6"/><path d="M6 16.9L19.5 7.5" stroke="#FFC83A" stroke-width="2.4" stroke-linecap="round"/><circle cx="6" cy="16.9" r="2.4" fill="#fff"/><circle cx="19.5" cy="7.5" r="2.4" fill="#fff"/></svg>';
const isFocus = () => S.role === 'customer' && S.view in FOCUS;
function renderNav() {
  const top = document.getElementById('top'), bar = document.getElementById('pbar'), focus = isFocus();
  const brand = `<button class="brand" data-a="home" aria-label="Хорда, на главную">${LOGO}Хорда</button>`;
  top.className = 'top' + (focus ? ' focus' : '');
  bar.hidden = !focus; if (focus) { bar.firstElementChild.style.width = FOCUS[S.view] + '%'; bar.setAttribute('aria-valuenow', FOCUS[S.view]); }
  document.getElementById('foot').hidden = focus;
  if (focus) top.innerHTML = `<div class="top-in">${S.view === 'sent' ? '<span></span>' : `<button class="round" data-a="back" aria-label="Назад">${ICON.left}</button>`}${brand}<button class="round" data-a="home" aria-label="Закрыть и вернуться на главную">${ICON.close}</button></div>`;
  else if (S.role === 'performer') top.innerHTML = `<div class="top-in">${brand}<span class="sp"></span><button class="tlink hide-m" data-a="role" data-r="customer">Заказчикам</button>`
    + (S.sel ? (S.me ? `<button class="tlink hide-m" data-a="pInbox">Входящие</button>` : '') + `<button class="btn sm primary" data-a="pSel">Мой отбор</button>` : S.me ? `<button class="btn sm primary" data-a="pInbox">Входящие</button>` : `<button class="btn sm primary" data-a="pSel">Подать заявку</button>`) + `</div>`;
  else { const n = S.request ? Object.keys(S.request.offers).length : 0;
    top.innerHTML = `<div class="top-in">${brand}<span class="sp"></span><button class="tlink hide-m" data-a="sec" data-id="how">Как это работает</button><button class="tlink${S.request ? ' hide-m' : ''}" data-a="role" data-r="performer">Исполнителям</button>`
    + (S.request ? `<button class="btn sm primary" data-a="myRequest" aria-label="Мой запрос${n ? ', ответов: ' + n : ', ждём ответа'}">Мой запрос${n ? `<span class="count">${n}</span>` : ''}</button>` : '') + `</div>`; }
}
function focusKey(el) {
  if (!el || el === document.body || !el.dataset) return null;
  if (el.id) return '#' + el.id;
  const q = v => String(v).replace(/["\\]/g, '\\$&');
  if (el.dataset.a) return `[data-a="${el.dataset.a}"]` + (el.dataset.i != null ? `[data-i="${q(el.dataset.i)}"]` : '') + (el.dataset.id ? `[data-id="${q(el.dataset.id)}"]` : '') + (el.dataset.k ? `[data-k="${q(el.dataset.k)}"]` : '');
  if (el.dataset.c) return `[data-c="${el.dataset.c}"]` + (el.dataset.id ? `[data-id="${q(el.dataset.id)}"]` : '');
  return null;
}
function onScroll() { const w = document.getElementById('win'); if (w) w.classList.toggle('compact', window.scrollY > 90 && window.innerWidth > 760); }
function render(top) {
  renderNav();
  const app = document.getElementById('app'), key = app.contains(document.activeElement) ? focusKey(document.activeElement) : null;
  const html = V[S.view]();
  app.innerHTML = S.view === 'home' || S.view === 'pHome' ? html : isFocus() ? `<div class="fv fv-${S.view}">${html}</div>` : `<div class="view ${WIDTH[S.view] || ''}"><div class="flow">${html}</div></div>`;
  try {
    if (top) { window.scrollTo(0, 0); const h = app.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({preventScroll:true}); } }
    else if (key) { const el = app.querySelector(key); if (el) el.focus({preventScroll:true}); }
  } catch (e) {}
  onScroll(); if (S.view === 'home') tuneWall();
}
window.addEventListener('scroll', onScroll, {passive:true});
window.addEventListener('resize', () => { onScroll(); tuneWall(); }, {passive:true});
window.addEventListener('popstate', e => { const n = e.state && typeof e.state.n === 'number' ? e.state.n : null; if (n === null || n === S.hpos) return;
  const backward = n < S.hpos; if (navTo(n)) return; S.hpos = n; if (backward && S.stack.length) back(); });
/* второй щелчок двойного нажатия не должен попасть в кнопку, которая встала на то же место на новом экране */
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; if (e.detail > 1 && Date.now() - S.navAt < 500) return; const fn = A[el.dataset.a]; if (fn) fn(el.dataset); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'own-input') { e.preventDefault(); const b = document.getElementById('next'); if (b) b.click(); } });
/* плашка, получившая фокус с клавиатуры под окном, выезжает из-под него; плашки, которые окно закрывает в самом верху стены, из обхода клавиатурой убраны */
function tuneWall() { const w = document.getElementById('win'); if (!w || window.innerWidth <= 760 || window.scrollY > 0) return; const b = w.getBoundingClientRect();
  document.querySelectorAll('.tile').forEach(el => { if (el.dataset.deep) return; const a = el.getBoundingClientRect(), ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    if (ox * oy > a.width * a.height * .4 && a.top < 400) el.setAttribute('tabindex', '-1'); else el.removeAttribute('tabindex'); }); }
document.addEventListener('focusin', e => { const el = e.target; if (!el.classList || !el.classList.contains('tile') || window.innerWidth <= 760) return; const w = document.getElementById('win'); if (!w) return;
  const a = el.getBoundingClientRect(), b = w.getBoundingClientRect(); if (!(a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top)) return;
  const target = a.top + window.scrollY - 300; if (target >= 100) window.scrollTo({top: target, behavior: calm ? 'auto' : 'smooth'}); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (!f) return; e.preventDefault(); F[f.dataset.f](); });
document.addEventListener('input', e => { const el = e.target; if (!el.dataset) return;
  if (el.dataset.r) return budgetMove(el);
  if (!el.dataset.bind) return;
  const p = el.dataset.bind.split('.'), k = p.pop(); let o = S; for (const x of p) o = o[x]; o[k] = el.value;
  if (el.dataset.count) { const c = document.getElementById(el.dataset.count); if (c) c.textContent = el.value.length + '/' + el.maxLength; } });
document.addEventListener('change', e => { const el = e.target; if (el.dataset && el.dataset.c && C[el.dataset.c]) C[el.dataset.c](el); });
/* строка поиска на первом экране сама печатает примеры задач */
(function typer() { if (calm) return; let i = 0, n = 0, dir = 1, hold = 30;
  setInterval(() => { const el = document.getElementById('find'); if (!el) return;
    if (el.value || document.activeElement === el) { if (el.placeholder !== HINTS[0]) el.placeholder = HINTS[0]; i = 0; n = HINTS[0].length; dir = -1; hold = 30; return; }
    if (hold > 0) { hold--; return; }
    n += dir; const t = HINTS[i];
    if (n >= t.length) { n = t.length; dir = -1; hold = 34; } else if (n <= 0) { n = 0; dir = 1; i = (i + 1) % HINTS.length; hold = 4; }
    el.placeholder = HINTS[i].slice(0, n) || ' '; }, 48);
})();
function fromHash() { if (location.hash === '#ispolnitelyam' && S.role !== 'performer') { S.role = 'performer'; S.view = 'pHome'; render(true); } }
window.addEventListener('hashchange', fromHash);
