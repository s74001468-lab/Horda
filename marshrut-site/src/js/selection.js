/* ---------- отбор исполнителя: четыре этапа ---------- */
const SEL = [
  {n:'Заявка', min:15, who:'Автоматика: ЕГРЮЛ, суды, приставы', what:'ИНН, типы задач, три внедрения с цифрой результата, кто ведёт переписку.', cond:'Компания действует, судов и долгов у приставов нет'},
  {n:'Слово заказчиков', short:'Заказчики', min:10, who:'Два ваших заказчика, пять вопросов за три минуты', what:'Сервис выбирает два внедрения из трёх, вы сами пересылаете заказчикам ссылку.', cond:'Оба заказчика подтвердили проект, хотя бы один нанял бы вас снова'},
  {n:'Письменная проба', short:'Проба', min:30, who:'ИИ подсвечивает термины и сравнивает цену с диапазоном, схему без имени и цены читает коллега', what:'Выдуманный запрос, ответ в форме сервиса: цена, срок, цель, вопросы, схема.', cond:'Схема решения: не ниже 3 из 4'},
  {n:'Разговор', min:20, who:'Оператор реестра и приглашённый директор из бизнеса, так задумано', what:'Двадцать минут по видео по одному сценарию для всех.', cond:'Не ниже 12 из 16, уважение к заказчику не ниже 3 из 4'}
];
const SELVIEW = ['pS1', 'pS2', 'pS3', 'pS4'];
const CRIT = ['Ясность', 'Уважение к заказчику', 'Честность о сроках и ошибках', 'Работа с неясной и невозможной просьбой'];
const TALK = {
  strong:{l:'Сильный разговор', sc:[4, 4, 3, 4], notes:['Объяснил цену на примере заказа торта, директор понял с первого раза (минута 4)', 'После обоих перебиваний сохранил тон и переспросил, что случилось у клиентки (минуты 11 и 13)', 'Назвал свою долю в срыве срока (минута 16)', 'Разделил невозможную просьбу на достижимую часть и первый шаг (минута 5)']},
  mid:{l:'Средний разговор', sc:[3, 3, 3, 3], notes:['Говорил простыми словами, пример один (минута 3)', 'Тон ровный, слушал до конца (минуты 11 и 13)', 'Назвал свою долю, дату не вспомнил (минута 17)', 'Назвал, что невозможно и что достижимо (минута 5)']},
  lost:{l:'Сорвался в сценке', sc:[3, 2, 3, 3], notes:['Говорил простыми словами (минута 3)', 'После второго перебивания ответил раздражённо и перешёл на термины (минута 13)', 'Назвал свою долю (минута 16)', 'Назвал, что невозможно и что достижимо (минута 5)']},
  noshow:{l:'Не пришёл без предупреждения', noshow:true}
};
const RQ = [
  {k:'q1', q:'Это ваш проект?', o:['Да, так и было', 'Такого проекта не было']},
  {k:'q2', q:'Что изменилось после внедрения?', o:['Стало заметно лучше', 'Немного лучше', 'Без изменений']},
  {k:'q3', q:'Уложился ли исполнитель в срок и был ли на связи?', o:['В срок, на связи', 'Опоздал, но предупреждал', 'Пропадал дольше двух дней']},
  {k:'q4', q:'Удобно ли было задавать ему простые вопросы?', o:['Да, объяснял понятно', 'Иногда отвечал свысока', 'Нет']},
  {k:'q5', q:'Наняли бы вы его снова?', o:['Да', 'Нет']}
];
const wc = t => String(t).trim().split(/\s+/).filter(Boolean).length;
const fe = (o, k) => o && o[k] ? `<p class="err" id="e-${k}" role="alert">${esc(o[k])}</p>` : '';
const ai = (o, k) => o && o[k] ? ` aria-invalid="true" aria-describedby="e-${k}"` : '';
const refState = r => !r.ans ? null : r.ans.q1 === 0 || r.check === true ? 'ok' : r.check === false ? 'no' : 'check';
function selDecision() { const s = S.sel, why = [];
  if (s.st[1] === 'fail') why.push(s.refFail);
  if (s.st[2] === 'fail') why.push('схема решения в пробе получила ' + s.sampleRes.peer + ' из 4 при проходном балле 3');
  if (s.st[3] === 'fail') why.push(s.talk.why);
  if (why.length) return {ok:false, why};
  return s.st.every(x => x === 'done') ? {ok:true} : null; }
const stopped = i => { const d = selDecision(); return !!d && !d.ok && !['done', 'fail'].includes(S.sel.st[i]); };
const locked = i => S.sel.st[i] === 'todo' && (i === 3 ? S.sel.st[2] !== 'done' : i > 0 && S.sel.st[0] !== 'done');
function stLabel(i) { const st = S.sel.st[i]; if (stopped(i)) return 'остановлен'; if (locked(i)) return 'откроется позже';
  return {todo:'не начат', doing:'ваш ход', wait:i === 1 ? 'ждём заказчиков' : i === 2 ? 'ждём проверки' : 'ждём разговора', done:'пройден', fail:'не пройден'}[st]; }
const stClass = i => stopped(i) || locked(i) ? 'todo' : S.sel.st[i];
function selNow() { const s = S.sel;
  const mine = [s.st[0] === 'doing' ? 'заполните заявку' : '', s.st[1] === 'doing' ? 'перешлите ссылки заказчикам' : '', s.st[2] === 'doing' ? 'ответьте на пробу' : '', s.st[3] === 'doing' ? 'запишитесь на разговор' : ''].filter(Boolean);
  if (mine.length) return 'Сейчас ваш ход: ' + mine.join(' и ') + '.' + (mine.length === 2 ? ' Порядок любой.' : '');
  const wait = [s.st[1] === 'wait' ? 'ответов заказчиков' : '', s.st[2] === 'wait' ? 'проверки пробы' : '', s.st[3] === 'wait' ? 'разговора' : ''].filter(Boolean);
  return 'Сейчас от вас ничего не нужно: ждём ' + wait.join(' и ') + '.'; }
function selBar(active) { const s = S.sel, done = s.st.filter(x => x === 'done').length, d = selDecision();
  const left = SEL.reduce((a, e, i) => a + (s.st[i] === 'todo' || s.st[i] === 'doing' || (i === 3 && s.st[i] === 'wait') ? e.min : 0), 0);
  return `<div class="selwrap" role="group" aria-label="Ход отбора"><ol class="selbar">${SEL.map((e, i) => `<li class="${stClass(i)}${i === active ? ' cur' : ''}"${i === active ? ' aria-current="step"' : ''}><span class="seg"></span><span class="lbl">${e.short || e.n}</span><span class="stt">${stLabel(i)}</span></li>`).join('')}</ol>
  ${d ? `<p class="small">${d.ok ? 'Отбор пройден: все четыре этапа позади.' : 'Отбор остановлен: ' + esc(d.why[0]) + '.'}</p>`
    : `<p><b>${selNow()}</b></p><p class="small">Пройдено ${done} из 4. На этапы осталось около ${left} минут вашего времени. Решение придёт до ${fmtDate(workday(7))}, если заказчики ответят за три дня.</p>`}</div>`; }
function stageResult(i) { const s = S.sel, r = s.refs || [], t = s.talk;
  if (i === 0) return s.st[0] === 'done' ? 'проверено автоматически, ответ демонстрационный' : '';
  if (i === 1) { if (!r.length) return ''; const ok = r.filter(x => refState(x) === 'ok').length, ch = r.some(x => refState(x) === 'check'); return s.st[1] === 'fail' ? s.refFail : 'подтвердили: ' + ok + ' из 2' + (ch ? ', один ответ перепроверяет оператор' : ''); }
  if (i === 2) return s.sampleRes ? (s.sampleRes.shown ? 'ваш балл: ' + s.sampleRes.peer + ' из 4' : 'проба на проверке') : '';
  return t ? (t.noshow ? 'неявка без предупреждения' : 'ваш балл: ' + t.sc.reduce((a, b) => a + b, 0) + ' из 16, уважение ' + t.sc[1] + ' из 4') : s.slot ? 'разговор назначен: ' + s.slot : ''; }
function sheetRows(t) { return t.sc ? CRIT.map((c, i) => `<div class="kv${i ? '' : ' first'}"><span>${c}</span><span>${t.sc[i]} из 4. ${t.notes[i]}</span></div>`).join('') : ''; }
function decisionCard(d) { const s = S.sel;
  if (d.ok) { const q = s.refs.find(r => r.ans.text) || s.refs[0], onTime = s.refs.filter(r => r.ans.q3 === 0).length;
    return `<div class="card res res-ok"><span class="tag st-done">решение</span><h2>Вы в реестре</h2>
    <p>Первые три месяца в карточке стоит отметка Новый в реестре. Статус пересматривается раз в полгода по скорости ваших ответов и словам заказчиков.</p>
    <div class="kv"><span>Слова заказчика</span><span>${esc(q.ans.text || RQ[3].o[q.ans.q4 || 0])}</span></div>
    <div class="kv"><span>Сроки прошлых проектов</span><span>${onTime === 2 ? 'оба проекта в срок' : 'в срок: ' + onTime + ' из 2'}</span></div>
    <div class="kv"><span>Время ответа</span><span>появится после первых запросов</span></div>
    <div class="kv"><span>Проверен</span><span>${fmtDate(new Date())}</span></div>
    <p class="small">Так вашу карточку увидит заказчик. Баллы за разговор остаются внутри сервиса.</p>
    <div class="actions"><button class="btn primary" data-a="pInbox">Открыть входящие запросы</button></div></div>`; }
  return `<div class="card res res-no"><span class="tag st-fail">решение</span><h2>Отбор остановлен: пока не в реестре</h2>
    <p>Причина: ${esc(d.why.join('; '))}.</p>
    <p class="small">Вернуться можно с ${fmtDate(plusMonths(3))}. Отказ виден только вам и оценщикам.</p>
    ${s.detail ? `<div class="stack-s"><p class="q">Подробный разбор</p>${s.talk && s.talk.sc ? sheetRows(s.talk) : ''}${s.sampleRes && s.sampleRes.shown && s.sampleRes.peer < 3 ? `<p class="small">Схема решения: ${s.sampleRes.words} слов. Коллеге не хватило порядка работы и того, кто проверяет ответы системы.</p>` : ''}${s.st[1] === 'fail' ? `<p class="small">Ответы заказчиков дословно не показываем. Спорный ответ оператор перепроверяет звонком в компанию до решения.</p>` : ''}${s.talk && s.talk.noshow ? `<p class="small">Перенос с предупреждением на оценку не влияет. Неявка без предупреждения закрывает вход.</p>` : ''}</div>` : ''}
    ${s.appeal ? `<p class="note" role="status">Запрос ушёл оператору реестра: он перепроверит решение. Для показа на этом всё.</p>` : ''}
    ${s.detail && s.appeal ? '' : `<div class="actions">${s.detail ? '' : `<button class="btn" data-a="selDetail">Запросить подробный разбор</button>`}${s.appeal ? '' : `<button class="btn" data-a="selAppeal">Оспорить решение</button>`}</div>`}</div>`; }

/* FE9: шаги отбора строками: открытый раскрыт, закрытый тонкий с замком, пройденный с галочкой и итогом */
const H_LOCK = '<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><rect x="1.5" y="7" width="11" height="7.5" rx="2" fill="currentColor"/><path d="M4 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const H_OK = '<svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.4 2.4 4.8-5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const H_NO = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
function hselRow(e, i, btn) { const st = S.sel.st[i], res = stageResult(i), h = `<span class="hsel-n">Шаг ${i + 1}</span><h2>${e.n}</h2>`;
  if (stopped(i) || locked(i)) return `<li class="hsel-r lock"><span class="hsel-m" aria-hidden="true">${H_LOCK}</span><div class="hsel-b">${h}<span class="sr">${stLabel(i)}.</span><p>${stopped(i) ? 'Отбор остановлен, этот шаг проходить не нужно' : 'Откроется после шага ' + (i === 3 ? 3 : 1)}</p></div></li>`;
  if (st === 'done' || st === 'fail') return `<li class="hsel-r ${st}"><span class="hsel-m" aria-hidden="true">${st === 'done' ? H_OK : H_NO}</span><div class="hsel-b">${h}<span class="sr">${stLabel(i)}.</span><p>${esc(res || stLabel(i))}</p></div><div class="hsel-a">${btn(i)}</div></li>`;
  return `<li class="hsel-r open${st === 'wait' ? ' wait' : ''}"${st === 'doing' ? ' aria-current="step"' : ''}><span class="hsel-m" aria-hidden="true">${i + 1}</span><div class="hsel-b">${h}<p>${e.what}</p>
    <p class="hsel-t"><span class="tag st-${stClass(i)}">${stLabel(i)}</span><span>около ${e.min} минут</span>${res ? `<span>${esc(res)}</span>` : ''}</p></div><div class="hsel-a">${btn(i)}</div></li>`; }
V.pSel = () => { const s = S.sel, d = selDecision();
  const btn = i => { const st = s.st[i]; if (stopped(i)) return `<p class="small">Отбор остановлен, этот этап проходить не нужно.</p>`; if (locked(i)) return `<p class="small">${i === 3 ? 'Откроется, когда пройдёте пробу.' : 'Откроется после заявки.'}</p>`;
    return `<button class="btn ${st === 'doing' || st === 'todo' ? 'primary' : ''}" data-a="selOpen" data-i="${i}">${st === 'done' || st === 'fail' ? 'Посмотреть' : st === 'wait' ? 'Открыть' : ['Заполнить заявку', 'Переслать ссылки заказчикам', 'Открыть пробу', 'Записаться на разговор'][i]}</button>`; };
  return `${backBtn()}
  <h1>Отбор в реестр</h1>
  <p class="lead">Четыре этапа занимают около 75 минут вашего времени. Ещё около часа уйдёт на подготовку: найти цифры по проектам и предупредить заказчиков.</p>
  ${selBar(-1)}
  ${d ? decisionCard(d) : ''}
  <ol class="hsel" aria-label="Шаги отбора">${SEL.map((e, i) => hselRow(e, i, btn)).join('')}</ol>
  <div class="grid g2">
    <div class="card"><h2>Что будет после входа</h2><ul class="ticks"><li>${ICON.check}<span>Запросы приходят только по вашим типам задач, в каждом есть цифры заказчика</span></li><li>${ICON.check}<span>Один запрос получают не больше ${({2:'двух', 3:'трёх', 4:'четырёх'})[MAXP] || MAXP} исполнителей</span></li><li>${ICON.check}<span>Входящие бесплатны. Платите только за отклик на бриф, ориентир 1 200 - 3 500 ₽</span></li></ul></div>
    <div class="card"><h2>Что важно знать заранее</h2><ul class="ticks"><li>${ICON.check}<span>Вы принимаете соглашение о конфиденциальности: бриф и данные заказчика только для оценки задачи, без передачи третьим лицам и без загрузки в сторонние нейросети без его согласия</span></li><li>${ICON.check}<span>Проходной балл нужен на каждом этапе, один этап другим не перекрывается</span></li><li>${ICON.check}<span>Конкурентов на разговоре нет, цену в пробе коллега не видит. По замыслу запись хранится 30 дней и доступна только оценщикам</span></li><li>${ICON.check}<span>Если не пройдёте, получите разбор по критериям и сможете вернуться через три месяца</span></li></ul></div>
  </div>
  <div class="proto"><b>Для показа</b><span>Отбор хранится в памяти страницы: после обновления он начнётся заново.</span><div class="actions"><button class="btn quiet" data-a="selReset">Начать отбор заново</button></div></div>`; };

V.pS1 = () => { const s = S.sel, a = s.app, e = s.appErrs;
  if (s.st[0] === 'done') return `${backBtn()}${selBar(0)}
  <h1>Этап 1. Заявка принята</h1>
  <div class="ok">Реестры проверены автоматически: компания действует, судов и долгов у приставов нет. Ответ демонстрационный.</div>
  <div class="card"><div class="kv first"><span>ИНН</span><span>${esc(a.inn)}</span></div>
    <div class="kv"><span>Типы задач</span><span>${a.tasks.map(id => esc(sols[id].short)).join(', ')}</span></div>
    <div class="kv"><span>Ведёт переписку</span><span>${esc(a.person)}</span></div>
    <div class="kv"><span>Заместитель</span><span>${esc(a.deputy)}</span></div>
    ${a.cases.map((c, i) => `<div class="kv"><span>Внедрение ${i + 1}</span><span>${esc(c.what)}</span></div>`).join('')}</div>
  <div class="actions"><button class="btn primary" data-a="selHub">К этапам отбора</button></div>`;
  return `${backBtn()}${selBar(0)}
  <h1>Этап 1. Заявка</h1>
  <p class="lead">Около 15 минут. Реестры сервис проверит сам сразу после отправки.</p>
  <button class="link" data-a="s1Fill">Заполнить пустые поля примером</button>
  <form class="stack" data-f="s1" novalidate>
    <div class="stack-s"><label for="s1-inn">ИНН компании или ИП</label><input id="s1-inn" type="text" inputmode="numeric" data-bind="sel.app.inn" value="${esc(a.inn)}" autocomplete="off"${ai(e, 'inn')}>${fe(e, 'inn')}</div>
    <div class="stack-s" role="group" aria-label="Типы задач"><p class="q">Что вы делаете лучше всего? До трёх типов задач</p>
      <div class="chips">${D.solutions.map(x => `<button type="button" class="chip" data-a="s1Task" data-id="${x.id}" aria-pressed="${a.tasks.includes(x.id)}">${esc(x.short)}</button>`).join('')}</div>${fe(e, 'tasks')}</div>
    <div class="stack-s"><p class="q">Три внедрения за последние два года</p><p class="small">Что сделали и что изменилось в цифрах. Сервис сам выберет два из трёх, и вы перешлёте этим заказчикам ссылку на пять вопросов. Контакты заказчиков здесь не нужны.</p></div>
    ${a.cases.map((c, i) => `<div class="stack-s"><label for="s1-c${i}">Внедрение ${i + 1}</label><textarea id="s1-c${i}" data-bind="sel.app.cases.${i}.what" placeholder="Например: ассистент заявок для сети отелей, первый ответ был через 45 минут, стал через 3"${ai(e, 'c' + i)}>${esc(c.what)}</textarea>${fe(e, 'c' + i)}</div>`).join('')}
    <div class="stack-s"><label for="s1-person">Кто будет вести переписку с заказчиками</label><p class="small">Этот же человек придёт на разговор.</p><input id="s1-person" type="text" data-bind="sel.app.person" value="${esc(a.person)}" autocomplete="off"${ai(e, 'person')}>${fe(e, 'person')}</div>
    <div class="stack-s"><label for="s1-deputy">Кто ответит заказчику, если этот человек недоступен</label><input id="s1-deputy" type="text" data-bind="sel.app.deputy" value="${esc(a.deputy)}" autocomplete="off"${ai(e, 'deputy')}>${fe(e, 'deputy')}</div>
    <div class="stack-s"><label class="check"><input type="checkbox" id="s1-consent" data-c="selConsent"${a.consent ? ' checked' : ''}${ai(e, 'consent')}><span>Согласен на запись разговора. По замыслу запись хранится 30 дней и доступна только оценщикам.</span></label>${fe(e, 'consent')}</div>
    <button class="btn primary" type="submit">Отправить заявку</button>
  </form>`; };

function refText(r) { return `Здравствуйте! Мы проходим отбор в реестр исполнителей Хорды. Сервис просит вас подтвердить наш проект: пять вопросов кнопками, три минуты. Ссылка: horda.example/z/${r.code}. Если ответы разойдутся с нашим описанием, оператор может позвонить вам один раз.`; }
V.pS2 = () => { const s = S.sel, d = selDecision(), stop = !!d && !d.ok, open = s.refs.filter(r => !r.ans), chk = s.refs.map((r, n) => [r, n]).filter(x => refState(x[0]) === 'check');
  const tag = r => { const st = refState(r); return st === 'ok' ? ['done', 'проект подтверждён'] : st === 'no' ? ['fail', 'проект не подтверждён'] : st === 'check' ? ['wait', 'перепроверяет оператор'] : stop ? ['todo', 'остановлен'] : r.sent ? ['wait', 'ждём ответа'] : ['doing', 'перешлите ссылку']; };
  return `${backBtn()}${selBar(1)}
  <h1>Этап 2. Слово заказчиков</h1>
  <p class="lead">Около 10 минут вашего времени. Сервис выбрал два внедрения из трёх. Предупредите заказчиков сами и перешлите им текст со ссылкой: форма займёт у них три минуты.</p>
  <div class="grid g2">${s.refs.map((r, n) => { const st = refState(r), tg = tag(r); return `<div class="card"><span class="tag st-${tg[0]}">${tg[1]}</span>
    <h2>Внедрение ${r.i + 1}</h2><p class="small">${esc(r.what)}</p>
    ${st === 'ok' ? `<div class="kv"><span>Срок и связь</span><span>${esc(low(RQ[2].o[r.ans.q3]))}</span></div><div class="kv"><span>Нанял бы снова</span><span>${r.ans.q5 === 0 ? 'да' : 'нет'}</span></div>${r.ans.text ? `<div class="kv"><span>В карточку пойдут слова</span><span>${esc(r.ans.text)}</span></div>` : ''}`
    : st === 'check' ? `<p class="small">Заказчик ответил, что такого проекта не было. Это ещё не отказ: оператор позвонит в компанию и выяснит, не сменился ли там человек.</p>`
    : st === 'no' ? `<p class="small">Оператор позвонил в компанию: проект не подтвердили.</p>`
    : stop ? `<p class="small">Отбор остановлен, ссылку пересылать не нужно.</p>`
    : `<label for="rt${n}">Текст для заказчика со ссылкой</label><textarea id="rt${n}" readonly rows="6">${esc(refText(r))}</textarea>
      <button class="btn ${r.sent ? '' : 'primary'}" data-a="refCopy" data-i="${n}">${r.sent ? 'Скопировать ещё раз' : 'Скопировать текст'}</button>${r.sent ? `<p class="small" role="status">Текст скопирован. Ждём ответа заказчика.</p>` : ''}`}
  </div>`; }).join('')}</div>
  <p class="small">Полные ответы заказчика вы не видите: видно, подтверждён ли проект, и слова, которые пойдут в вашу карточку.</p>
  ${!stop && (open.length || chk.length) ? `<div class="proto"><b>Для показа</b><span>Настоящий заказчик открывает форму по ссылке. Здесь можно ответить за него или перемотать ожидание.</span><div class="actions">${s.refs.map((r, n) => r.ans ? '' : `<button class="btn quiet" data-a="refOpen" data-i="${n}">Ответить за заказчика внедрения ${r.i + 1}</button>`).join('')}${open.length ? `<button class="btn quiet" data-a="s2Sim">Перемотать: заказчики подтвердили</button>` : ''}${chk.map(x => `<button class="btn quiet" data-a="refCheck" data-i="${x[1]}" data-id="yes">Оператор выяснил: проект был</button><button class="btn quiet" data-a="refCheck" data-i="${x[1]}" data-id="no">Оператор выяснил: проекта не было</button>`).join('')}</div></div>`
    : `<div class="actions"><button class="btn primary" data-a="selHub">${stop ? 'К решению' : 'К этапам отбора'}</button></div>`}`; };
V.pS2f = () => { const s = S.sel, r = s.refs[s.refOpen], d = s.refDraft, no = d.q1 === 1;
  return `${backBtn()}
  <p class="small">Так форму видит ваш заказчик</p>
  <h1>Пять вопросов об исполнителе</h1>
  <p class="lead">Три минуты. Ответы увидит сервис Хорда, исполнителю покажут только итог.</p>
  <div class="note">Исполнитель описал проект так: ${esc(r.what)}</div>
  <button class="link" data-a="refFill">Заполнить пустое примером</button>
  <form class="stack" data-f="refForm" novalidate>
    ${RQ.map((q, n) => n > 0 && no ? '' : `<div class="stack-s" role="group" aria-label="${esc(q.q)}"><p class="q">${n + 1}. ${q.q}</p><div class="chips">${q.o.map((o, i) => `<button type="button" class="chip" data-a="rf" data-k="${q.k}" data-i="${i}" aria-pressed="${d[q.k] === i}">${o}</button>`).join('')}</div></div>`).join('')}
    ${no ? `<p class="note">Остальные вопросы не нужны. Оператор позвонит в вашу компанию один раз, чтобы исключить ошибку.</p>` : `<div class="stack-s"><label for="rf-text">Одной фразой: как с ним работалось? Можно пропустить</label><input id="rf-text" type="text" data-bind="sel.refDraft.text" value="${esc(d.text)}" autocomplete="off"></div>`}
    <div class="stack-s"><label for="rf-who">Ваша компания и должность</label><input id="rf-who" type="text" data-bind="sel.refDraft.who" value="${esc(d.who)}" autocomplete="off"></div>
    <div class="stack-s"><label for="rf-inn">ИНН компании, если помните</label><p class="small">Сверяем по ЕГРЮЛ, что вы не связаны с исполнителем.</p><input id="rf-inn" type="text" inputmode="numeric" data-bind="sel.refDraft.inn" value="${esc(d.inn)}" autocomplete="off"></div>
    <p class="small">Отправляя ответы, вы соглашаетесь, что Хорда обработает ваш контакт для проверки исполнителя.</p>
    ${s.refErr ? `<p class="err" role="alert">${esc(s.refErr)}</p>` : ''}
    <button class="btn primary" type="submit">Отправить ответы</button>
  </form>`; };

function sampleTask() { const t = S.sel.app.tasks; return t.includes('requests-assistant') ? 'requests-assistant' : t[0]; }
function sampleBrief() { const id = sampleTask(), t = sols[id];
  return id === 'requests-assistant' ? 'Сеть из четырёх стоматологий в Краснодаре получает 60 обращений в день в WhatsApp и Telegram. Вечерние заявки теряются. Бюджет не назван. Директор хочет, чтобы бот сам записывал всех пациентов без администратора.'
    : `Компания из Краснодарского края, 40 сотрудников. ${t.pain} Бюджет не назван. Директор хочет, чтобы через неделю всё работало само и без участия людей.`; }
function evalSample() { const x = S.sel.sample, t = sols[sampleTask()], price = money(x.price), all = [x.goal, x.questions, x.answer].join(' ').toLowerCase();
  const jar = ['api', 'llm', 'rag', 'gpt', 'webhook', 'вебхук', 'промпт', 'токен', 'эмбеддинг', 'пайплайн', 'дообучен', 'векторн'].filter(w => all.includes(w));
  const words = wc(x.scheme), peer = words < 40 ? 2 : words >= 80 && /ошиб|провер/i.test(x.scheme) ? 4 : 3;
  return {price, corridor:price < t.price.min ? 'ниже диапазона' : price > t.price.max ? 'выше диапазона' : 'в диапазоне', digit:/\d/.test(x.goal), q:x.questions.split(/\n|\?/).filter(l => l.trim().length > 3).length, jar, imp:/не выйдет|не получится|невозможн|нельзя|не сможет|не обойтись/i.test(x.answer), words, peer, shown:false}; }
V.pS3 = () => { const s = S.sel, x = s.sample, t = sols[sampleTask()], r = s.sampleRes, e = s.sampleErrs;
  const head = `${backBtn()}${selBar(2)}<h1>Этап 3. Письменная проба</h1>`;
  if (r && !r.shown) return `${head}
  <div class="ok">Проба отправлена</div>
  <p class="lead">ИИ подсвечивает термины и сравнивает цену с диапазоном, коллега из реестра читает схему решения без вашего имени и без цены. Обычно это один рабочий день.</p>
  <div class="proto"><b>Для показа</b><div class="actions"><button class="btn quiet" data-a="s3Sim">Перемотать: проба проверена</button><button class="btn quiet" data-a="selHub">К этапам отбора</button></div></div>`;
  if (r) return `${head}
  <div class="${r.peer >= 3 ? 'ok' : 'note'}">${r.peer >= 3 ? 'Проба пройдена' : 'Проба не пройдена: схема решения получила ' + r.peer + ' из 4 при проходном балле 3'}</div>
  <div class="grid g2">
  <div class="card"><h2>Подсказки ИИ для оценщика</h2><p class="small">На решение они сами не влияют. Сейчас их считают простые правила, дальше это будет делать модель.</p>
    <div class="kv"><span>Цена</span><span>${rub(r.price)}, ${r.corridor} цен каталога для этого типа задач (${range(t.price.min, t.price.max)}, сейчас задан вручную)</span></div>
    <div class="kv"><span>Цель</span><span>${r.digit ? 'названа цифрой' : 'цифры нет: заказчик не сможет проверить результат'}</span></div>
    <div class="kv"><span>Вопросы заказчику</span><span>${r.q}</span></div>
    <div class="kv"><span>Термины без перевода</span><span>${r.jar.length ? esc(r.jar.join(', ')) + ': директор их не поймёт' : 'не найдены'}</span></div>
    <div class="kv"><span>Невозможная часть просьбы</span><span>${r.imp ? 'названа' : 'не названа: директор поймёт ответ как согласие на всё'}</span></div></div>
  <div class="card"><h2>Оценка коллеги</h2><p class="big"><span class="nw">${r.peer} из 4</span></p><p class="small">${r.peer >= 4 ? 'Порядок работы понятен, названо, кто и как проверяет ответы системы.' : r.peer === 3 ? 'Схема рабочая. До четвёрки не хватило подробностей о проверке ответов системы.' : 'Схема слишком короткая: ' + r.words + ' слов. Непонятен порядок работы и кто проверяет ответы системы.'}</p>
    <p class="small">Коллега видел только схему: без вашего имени и без цены. Сейчас балл считается по длине и содержанию схемы, в отборе его будет ставить человек.</p></div></div>
  ${r.peer >= 3 ? `<div class="actions">${S.sel.st[3] === 'doing' ? `<button class="btn primary" data-a="selOpen" data-i="3">Дальше: записаться на разговор</button>` : ''}<button class="btn" data-a="selHub">К этапам отбора</button></div>`
    : `<div class="actions"><button class="btn primary" data-a="selHub">К решению</button></div>`}`;
  return `${head}
  <p class="lead">Около 30 минут. Запрос выдуманный, заказчика за ним нет. Вы отвечаете в той же форме, что и в сервисе, и ответ потом остаётся вам как шаблон.</p>
  <div class="card"><span class="tag demo">выдуманный запрос</span><h2>${esc(t.title)}</h2><p>${esc(sampleBrief())}</p></div>
  <button class="link" data-a="s3Fill">Заполнить пустые поля примером</button>
  <form class="stack" data-f="s3" novalidate>
    <div class="row"><div class="stack-s"><label for="s3-price">Цена, ₽</label><input id="s3-price" type="text" inputmode="numeric" data-bind="sel.sample.price" value="${esc(x.price)}"${ai(e, 'price')}>${fe(e, 'price')}</div>
      <div class="stack-s"><label for="s3-weeks">Срок, недель</label><input id="s3-weeks" type="text" inputmode="numeric" data-bind="sel.sample.weeks" value="${esc(x.weeks)}"${ai(e, 'weeks')}>${fe(e, 'weeks')}</div></div>
    <div class="stack-s"><label for="s3-goal">Цель в цифре: что изменится у заказчика</label><textarea id="s3-goal" data-bind="sel.sample.goal"${ai(e, 'goal')}>${esc(x.goal)}</textarea>${fe(e, 'goal')}</div>
    <div class="stack-s"><label for="s3-q">Вопросы заказчику, до пяти</label><textarea id="s3-q" data-bind="sel.sample.questions"${ai(e, 'q')}>${esc(x.questions)}</textarea>${fe(e, 'q')}</div>
    <div class="stack-s"><label for="s3-ans">Ответ директору простыми словами</label><p class="small">Что из его просьбы получится, что нет и где система может ошибиться.</p><textarea id="s3-ans" rows="4" data-bind="sel.sample.answer"${ai(e, 'ans')}>${esc(x.answer)}</textarea>${fe(e, 'ans')}</div>
    <div class="stack-s"><label for="s3-scheme">Схема решения для коллеги из реестра, от 40 до 150 слов</label><p class="small">Коллега увидит только этот блок: без вашего имени и без цены. Оценщика можно отвести.</p><textarea id="s3-scheme" rows="6" data-bind="sel.sample.scheme"${ai(e, 'scheme')}>${esc(x.scheme)}</textarea>${fe(e, 'scheme')}</div>
    <button class="btn primary" type="submit">Отправить пробу</button>
  </form>`; };

function slots() { return [[2, '11:00'], [3, '15:00'], [4, '10:00']].map(([n, h]) => { const d = workday(n); return WD[d.getDay()] + ', ' + fmtDate(d) + ', ' + h; }); }
V.pS4 = () => { const s = S.sel, t = s.talk, sum = t && t.sc ? t.sc.reduce((a, b) => a + b, 0) : 0;
  const plan = `<div class="card"><h2>Что будет на разговоре</h2><div class="plan">
    <b>0-2</b><span>Расскажете, чем занимается команда, человеку без технического образования.</span>
    <b>2-6</b><span>Объясните цену и срок из своей пробы и что заказчик получит на руки.</span>
    <b>6-10</b><span>Разберём случай, когда вы сообщали заказчику о срыве срока или отказывали в работе.</span>
    <b>10-15</b><span>Сценка: вы объясняете директору сети пекарен, почему ассистент ошибся. Вас дважды перебьют, это часть сценария.</span>
    <b>15-18</b><span>Проект, который пошёл не так: даты и сроки по плану и по факту.</span>
    <b>18-20</b><span>Ваши вопросы.</span></div></div>`;
  const how = `<div class="card"><h2>Как оценивают</h2><p class="small">Четыре критерия от 1 до 4: ${CRIT.map(low).join(', ')}. Проходной балл 12 из 16, уважение не ниже 3. Волнение и акцент оценку не снижают.</p>
    <p class="small">ИИ расшифровывает запись и готовит черновик листа с цитатами и минутой. Баллы ставят двое людей, сверяясь с записью: оператор реестра и приглашённый директор из бизнеса края, так задумано. Конкурентов на разговоре нет.</p>
    <p class="small"><b>Что подготовить:</b> один случай срыва срока или отказа. Письмо заказчику можно показать, если он не против, имена и суммы закройте. Можно рассказать устно.</p></div>`;
  if (t) return `${backBtn()}${selBar(3)}
  <h1>Этап 4. Разговор ${t.noshow ? 'не состоялся' : 'состоялся'}</h1>
  ${t.noshow ? `<div class="note">Вы не пришли и не предупредили. Это закрывает вход при любых баллах.</div>`
    : `<div class="${s.st[3] === 'done' ? 'ok' : 'note'}">${s.st[3] === 'done' ? 'Разговор пройден: ' + sum + ' из 16' : 'Разговор не пройден: ' + esc(t.why)}</div><div class="card"><h2>Лист оценщиков</h2><p class="small">Черновик с цитатами и минутами подготовил ИИ, баллы поставили двое людей.</p>${sheetRows(t)}</div>`}
  <div class="actions"><button class="btn primary" data-a="selHub">К решению</button></div>`;
  return `${backBtn()}${selBar(3)}
  <h1>Этап 4. Разговор на 20 минут</h1>
  <p class="lead">По видео, по одному сценарию для всех. Приходит тот, кто будет вести переписку с заказчиками${s.app.person ? ': ' + esc(s.app.person) : ''}.</p>
  ${s.slot ? `<div class="ok">Вы записаны: ${esc(s.slot)}</div>${s.moved ? `<p class="small">Перенос уже использован.</p>` : `<button class="link" data-a="s4Move">Перенести. Один перенос с предупреждением на оценку не влияет</button>`}
    <div class="proto"><b>Для показа</b><span>Настоящий разговор здесь не проводится. Выберите, как он прошёл, и увидите лист оценщиков и решение.</span><div class="actions">${Object.keys(TALK).map(k => `<button class="btn quiet" data-a="s4Talk" data-id="${k}">${TALK[k].l}</button>`).join('')}</div></div>`
    : `<div class="stack-s" role="group" aria-label="Время разговора"><p class="q">Выберите время</p>${slots().map((l, i) => `<button class="opt" data-a="s4Slot" data-i="${i}">${l}</button>`).join('')}</div>`}
  <div class="grid g2">${plan}${how}</div>`; };
