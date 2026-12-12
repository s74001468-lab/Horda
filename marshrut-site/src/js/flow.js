/* ---------- вопросы ---------- */
const taskPre = () => `<p class="pre">${S.guessed ? 'Поняли так: ' : 'Задача: '}${esc(low(sols[S.task].short))}<button class="link" data-a="changeTask">${S.guessed ? 'Не та задача' : 'Изменить'}</button></p>`;
function optRow(name, value, cur, text, sub) {
  return `<label class="opt-row"><input type="radio" name="${name}" value="${value}" data-c="ans" data-id="${value}"${String(cur) === String(value) ? ' checked' : ''}><span class="t">${text}${sub ? `<small>${sub}</small>` : ''}</span><i class="dot"></i></label>`;
}
function ownRow(name, cur, text) {
  return `<label class="opt-row own"><input type="radio" name="${name}" value="own" data-c="ans" data-id="own"${cur === 'own' ? ' checked' : ''}><span class="t">${text}</span><span class="plus">${ICON.plus}</span></label>`;
}
const nextBtn = (action, text, off) => `<div class="q-actions"><button class="btn primary" id="next" data-a="${action}"${off ? ' disabled' : ''}>${text}</button></div>`;
const errLine = id => S.err ? `<p class="err" id="${id}" role="alert">${esc(S.err)}</p>` : '';

V.describe = () => `
  <div class="q-grid"><div class="q-main">
    <h1>Опишите <mark>задачу</mark> своими словами</h1>
    <form data-f="describe" novalidate>
      <div class="q-body big-area">
        <label class="sr" for="desc">Описание задачи</label>
        <textarea id="desc" data-bind="form.words" data-count="desc-n" maxlength="1000" placeholder="Что сейчас делают вручную, сколько людей этим занято, что из-за этого теряете"${S.err ? ' aria-invalid="true" aria-describedby="desc-err"' : ''}>${esc(S.form.words)}</textarea>
        <div class="under"><span>Хватит пары предложений</span><span id="desc-n">${S.form.words.length}/1000</span></div>
        ${errLine('desc-err')}
      </div>
      <div class="q-actions"><button class="link" type="button" data-a="dontknow">Выбрать из списка</button><span class="grow"></span><button class="btn primary" type="submit">Дальше</button></div>
    </form>
  </div>
  <aside class="tip"><p class="k">Подсказка</p><h2>Пишите как сотруднику</h2><p>Сервис сам найдёт похожую задачу и покажет тех, кто её уже решал. Полезнее всего четыре вещи.</p>
    <ul class="tip-list"><li><b>Что делают вручную</b><span>Отвечают на заявки, переносят заказы, вбивают накладные</span></li><li><b>Сколько людей занято</b><span>Двое менеджеров, бухгалтер, весь отдел</span></li><li><b>Что вы теряете</b><span>Клиентов, часы, деньги на штрафах</span></li><li><b>В каких программах работаете</b><span>1С, Битрикс24, WhatsApp, Excel</span></li></ul></aside></div>`;

V.pain = () => { const all = S.painAll || (S.painPick && S.painPick !== 'own' && !PAIN_TOP.includes(S.painPick)), list = all ? D.solutions : PAIN_TOP.map(id => sols[id]); return `
  <div class="one-col">
  <h1>Где бизнес <mark>теряет</mark> больше всего?</h1>
  <p class="lead">${S.note ? esc(S.note) : 'Выберите самое больное место. Остальное добавите позже.'}</p>
  <div class="q-body" role="radiogroup" aria-label="Задачи">
    ${list.map(s => optRow('painPick', s.id, S.painPick, esc(PAIN[s.id]))).join('')}
    ${all ? '' : `<button class="opt-row" data-a="painAll"><span class="t">Показать ещё пять задач</span><span class="plus"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 5l4.5 4.5L11.5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>`}
    ${ownRow('painPick', S.painPick, 'Своя задача: опишу словами')}
  </div>
  ${nextBtn('painNext', 'Дальше', !S.painPick)}
  </div>`; };

V.scan = () => { const cs = wallCases(), row = (list, cls) => `<div class="row-run ${cls}">${[...list, ...list].map(c => `<div class="mini"><div class="h"><span class="sw ${COLORS[c.solution][0]}">${ART[c.solution]()}</span>${esc(c.client)}</div><div class="m">${esc(sols[c.solution].short)}</div><div class="f">${num(c.base)} → ${num(c.fact)} ${esc(c.unit)}</div></div>`).join('')}</div>`;
  return `
  <div class="scan-head"><span class="spin" aria-hidden="true"></span><h1 id="scan-text" aria-live="polite">${S.task ? 'Смотрим, кто уже решал похожее' : 'Читаем ваше описание'}</h1></div>
  <div class="rows" aria-hidden="true"><span class="beam"></span>${row(cs.slice(0, 11), '')}${row(cs.slice(11, 22), 'rev')}${row(cs.slice(22), 'slow')}</div>
  <p class="scan-note">В настоящем сервисе описание разбирает языковая модель. В прототипе задача ищется по ключевым словам, проекты в рядах демонстрационные.</p>`; };

V.loss = () => { const own = S.lossPick === 'own'; return `
  <div class="q-grid"><div class="q-main">
    ${taskPre()}
    <h1>Сколько это <mark>стоит вам</mark> в месяц?</h1>
    <p class="lead">Упущенные клиенты, лишние часы сотрудников, штрафы, брак. Достаточно порядка суммы.</p>
    <div class="q-body" role="radiogroup" aria-label="Потери в месяц">
      ${LOSS.map((o, i) => optRow('lossPick', i, S.lossPick, o.l)).join('')}
      ${optRow('lossPick', 'x', S.lossPick, 'Не знаю')}
      ${ownRow('lossPick', S.lossPick, 'Назову точную сумму')}
      ${own ? `<div class="own-field"><label class="sr" for="own-input">Сумма потерь в месяц, ₽</label><input id="own-input" type="text" inputmode="numeric" data-bind="lossOwn" value="${esc(S.lossOwn)}" placeholder="Например: 120 000"${S.err ? ' aria-invalid="true" aria-describedby="own-err"' : ''}></div>` : ''}
      ${errLine('own-err')}
    </div>
    ${nextBtn('lossNext', 'Дальше', S.lossPick === null)}
  </div>
  <aside class="tip"><p class="k">Зачем спрашиваем</p><h2>По этой сумме считаем окупаемость</h2><p>Для диапазона берём середину. Если не знаете цифру, выберите Не знаю: покажем цену и срок работ, а рубли выдумывать не станем.</p><p>Эту цифру видите только вы. Исполнителям она не уходит.</p></aside></div>`; };

function budgetBars() { const bars = histogram(), max = Math.max(...bars), b = S.budget, n = bars.length;
  return bars.map((v, i) => `<i class="${(i + 1) * 100 / n > b.lo && i * 100 / n < b.hi ? 'on' : ''}" style="height:${v ? 14 + Math.round(v / max * 86) : 4}%"></i>`).join(''); }
V.budget = () => { const b = S.budget, s = sols[S.task], cs = casesOf(S.task).filter(c => c.outcome !== 'missed').slice(0, 3); return `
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
    ${nextBtn('budgetNext', 'Собрать бриф', b.mode === null)}
  </div>
  <aside class="tip"><p class="k">Для ориентира</p><h2>Во что обходятся такие работы</h2><p>${esc(s.title)}: по каталогу ${range(s.price.min, s.price.max)}, срок ${weeksRange(s)}.</p>
    ${cs.length ? `<ul class="tip-list">${cs.map(c => `<li><div class="sum"><b>${esc(c.client)}</b><b>${rub(c.sum)}</b></div><span>${c.days} ${plural(c.days, 'день', 'дня', 'дней')}, ${OUT[c.outcome]}</span></li>`).join('')}</ul>` : ''}
    <p>Окупаемость считаем по цене исполнителя, поэтому здесь можно ошибиться. Проекты в списке демонстрационные.</p></aside></div>`; };

/* ---------- бриф готов ---------- */
function shareText(s) { const sh = s.share; return sh.n ? `По ${sh.n} ${plural(sh.n, 'подтверждённому проекту', 'подтверждённым проектам', 'подтверждённым проектам')} этого типа результат улучшался на ${sh.min === sh.max ? sh.min : sh.min + '-' + sh.max}% (${low(s.metric)}).${sh.n === 1 ? ' Проект пока один, поэтому точность оценки низкая.' : ''}` : `Ориентир каталога: результат улучшается на ${s.pct}% (${low(s.metric)}).`; }
function editor(k) { const b = S.brief, s = sols[S.task];
  if (k === 'industry') return `<div class="ed"><div class="chips" role="group" aria-label="Отрасль">${D.industries.map(i => `<button class="chip" data-a="setInd" data-id="${i.id}" aria-pressed="${b.industry === i.id}">${esc(i.name)}</button>`).join('')}</div></div>`;
  if (k === 'deadline') return `<div class="ed"><div class="chips" role="group" aria-label="Когда запускать">${DEADLINE.map((l, i) => `<button class="chip" data-a="setDl" data-i="${i}" aria-pressed="${b.deadline === i}">${l}</button>`).join('')}</div></div>`;
  if (k === 'systems') return `<div class="ed"><div class="chips" role="group" aria-label="Программы в работе">${[...s.systems, 'Excel', 'Другое'].filter((x, i, a) => a.indexOf(x) === i).map(l => `<button class="chip" data-a="tglSys" data-i="${esc(l)}" aria-pressed="${b.systems.includes(l)}">${esc(l)}</button>`).join('')}</div><button class="btn sm primary" data-a="editDone" style="align-self:flex-start">Готово</button></div>`;
  if (k === 'city') return `<form class="ed" data-f="editDone"><div class="line"><label class="sr" for="ed-in">Город или район</label><input id="ed-in" type="text" data-bind="brief.city" value="${esc(b.city)}" placeholder="Например: Краснодар"><button class="btn sm primary" type="submit">Сохранить</button></div></form>`;
  if (k === 'comment') return `<form class="ed" data-f="editDone"><label class="sr" for="ed-in">Своими словами</label><textarea id="ed-in" data-bind="brief.comment" placeholder="Например: 40 менеджеров, звонки идут через Битрикс24">${esc(b.comment)}</textarea><button class="btn sm primary" type="submit" style="align-self:flex-start">Сохранить</button></form>`;
  if (k === 'loss') return `<form class="ed" data-f="saveLoss"><div class="line"><label class="sr" for="ed-in">Потери в месяц, ₽</label><input id="ed-in" type="text" inputmode="numeric" data-bind="lossDraft" value="${esc(S.lossDraft)}" placeholder="Например: 120 000"><button class="btn sm primary" type="submit">Посчитать</button></div>${errLine('loss-err')}</form>`;
  return ''; }
function forecast() { const s = sols[S.task], c = calc(S.task, S.loss);
  return `<section class="pan" aria-label="Прогноз"><h2>Прогноз</h2>
    ${c.loss != null ? `
      <div><p class="k">Внедрение может вернуть</p><p class="v">${c.ret[0] === c.ret[1] ? 'около ' : ''}${range(c.ret[0], c.ret[1])} <small>в месяц</small></p></div>
      <hr>
      <div class="two"><div><p class="k">Окупится за</p><b>${monthsText(c.pay[0], c.pay[1])}</b></div><div><p class="k">Срок работ</p><b>${weeksRange(s)}</b></div></div>
      <div class="two stack-m"><div><p class="k">Работа стоит</p><b>${rangeShort(s.price.min, s.price.max)}</b></div><div><p class="k">Потери в расчёте</p><b>${LOSS[S.lossPick] ? 'около ' : ''}${rub(c.loss)}</b></div></div>
      <hr>
      <p class="base">${shareText(s)} Считаем, что потери уходят в той же доле: это оценка сверху. Свою цену и цель назовёт исполнитель.</p>`
    : `
      <div><p class="k">Что обычно меняется</p><p class="v">на ${s.share.min === s.share.max ? s.share.min : s.share.min + '-' + s.share.max}%</p><p class="base">${esc(s.metric)}. ${shareText(s)}</p></div>
      <hr>
      <div class="two stack-m"><div><p class="k">Работа стоит</p><b>${rangeShort(s.price.min, s.price.max)}</b></div><div><p class="k">Срок работ</p><b>${weeksRange(s)}</b></div></div>
      <hr>
      <p class="base">Рублей в прогнозе нет: вы не назвали потери, а выдумывать цифру за вас мы не станем.</p>
      ${S.edit === 'loss' ? '' : `<button class="btn sm" data-a="edit" data-k="loss" style="align-self:flex-start">Назвать потери и посчитать</button>`}`}
    <p class="base">Цены и доли взяты из демонстрационной базы прототипа.</p></section>`; }
V.ready = () => { const fs = briefFields(), n = fs.filter(f => f.v).length, all = market(), done = all.filter(p => casesOf(S.task, p.id).length), top = (done.length ? done : all).slice(0, 3), C = 138.23;
  const word = n <= 3 ? `Минимум есть, можно отправлять: ${n} из 8` : n < 8 ? `Бриф заполнен на ${n} из 8` : 'Бриф заполнен целиком';
  const hint = n <= 3 ? 'Заполните ещё пару полей, и исполнители точнее назовут цену.' : n < 8 ? 'Чем полнее бриф, тем точнее цена в ответе.' : 'Исполнителю не придётся ничего переспрашивать.';
  return `
  <div class="ready-head"><h1>Бриф готов. Осталось <mark>выбрать исполнителей</mark></h1>
    <ol class="stepper" aria-label="Шаги"><li class="done"><span class="c">${ICON.check}</span><div><b>Описали задачу</b><span>Ответы собраны в бриф</span></div></li><li class="now" aria-current="step"><span class="c">2</span><div><b>Проверьте бриф и прогноз</b><span>Можно добавить детали</span></div></li><li><span class="c">3</span><div><b>Выберите до трёх исполнителей</b><span>Бриф уйдёт только им</span></div></li></ol></div>
  <div class="ready-grid">
    <div>
      <section class="sheet" aria-label="Ваш бриф"><h2>Ваш бриф</h2>
        <div class="sheet-rows">${fs.map(f => `<div class="srow"><span class="k">${f.l}</span><span class="v${f.v ? '' : ' empty'}">${f.v ? esc(f.v) : 'не указано'}${f.v && f.auto ? '<small class="auto">сервис взял из вашего описания</small>' : ''}</span>${S.edit === f.k ? '' : `<button class="link" data-a="edit" data-k="${f.k}" aria-label="${f.v ? 'Изменить' : 'Добавить'}: ${low(f.l)}">${f.v ? 'Изменить' : 'Добавить'}</button>`}${S.edit === f.k ? editor(f.k) : ''}</div>`).join('')}</div>
      </section>
      <section class="cast" aria-label="Исполнители под задачу"><h2>${done.length ? (top.length === 1 ? 'Уже делал такую задачу' : 'Уже делали такую задачу') : 'Берутся за такую задачу'}</h2>
        <ul class="cast-list">${top.map(p => { const cs = casesOf(S.task, p.id), c = cs.find(x => x.outcome === 'full') || cs[0];
          return `<li>${ava(p)}<div><b>${esc(p.name)}</b><span>${esc(p.city)}. ${c ? `${esc(c.client)}: ${esc(low(c.metric))} ${num(c.base)} → ${num(c.fact)} ${esc(c.unit)}` : 'Пока без проектов в этой задаче'}</span></div><span class="f">${c ? rub(c.sum) : 'от ' + rub(sols[S.task].price.min)}</span></li>`; }).join('')}</ul>
        <p class="small">На бирже под эту задачу ${all.length} ${plural(all.length, 'исполнитель', 'исполнителя', 'исполнителей')}, подтверждённый проект в ней есть у ${done.length}. Исполнители демонстрационные.</p>
      </section>
    </div>
    <div class="side">${forecast()}</div>
  </div>
  <div class="dock"><div class="dock-in">
    <div class="ring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="22"/><circle class="fg" cx="26" cy="26" r="22" stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - n / 8)).toFixed(1)}"/></svg>${n}/8</div>
    <div class="txt"><b>${word}</b><span>${hint}</span></div>
    <button class="btn primary" data-a="toMarket">Перейти на биржу</button>
  </div></div>`; };

/* ---------- биржа ---------- */
V.market = () => { const s = sols[S.task], list = market(), c0 = calc(S.task, S.loss), n = S.picks.length;
  return `
  <div class="market-head"><h1>Биржа: исполнители под <mark>вашу задачу</mark></h1>
    <p class="lead">${esc(s.title)}. ${list.filter(p => casesOf(S.task, p.id).length).length === 1 ? 'Подтверждённый проект в этой задаче пока есть у одного исполнителя, он и отмечен. Можно добавить ещё двоих.' : 'Отмечены те, у кого есть подтверждённый проект в этой задаче. Состав можно поменять.'} Бриф получат только отмеченные, не больше трёх.</p></div>
  <ul class="plist">${list.map(p => { const cs = casesOf(S.task, p.id), c = cs.find(x => x.outcome === 'full') || cs[0], sums = cs.map(x => x.sum), on = S.picks.includes(p.id);
    const lo = sums.length ? Math.min(...sums) : s.price.min, hi = sums.length ? Math.max(...sums) : s.price.max;
    const third = c0.ret ? `<b>${monthsText(months(lo / c0.ret[1]), months(hi / c0.ret[0]))}</b><span>окупится у вас по вашей цифре потерь</span>` : cs.length ? `<b>${Math.round(cs.reduce((a, x) => a + x.days, 0) / cs.length)} дн.</b><span>в среднем шёл такой проект</span>` : `<b>${s.weeks.min}-${s.weeks.max} нед.</b><span>срок по каталогу</span>`;
    return `<li class="pcard${on ? ' on' : ''}">
      <div class="id">${ava(p)}<div><h2>${esc(p.name)}</h2><p class="sub">${KIND[p.kind]}, ${esc(p.city)}. ${esc(p.about)}</p></div></div>
      <div class="figs"><div><b>${cs.length}</b><span>${plural(cs.length, 'проект', 'проекта', 'проектов')} в этой задаче</span></div>
        <div><b>${sums.length ? (lo === hi ? short(lo) : rangeShort(lo, hi)) : 'от ' + short(lo)}</b><span>${sums.length ? 'стоили такие проекты' : 'цена по каталогу'}</span></div><div>${third}</div></div>
      <label class="pick"><input type="checkbox" data-c="pick" data-id="${p.id}" aria-label="${on ? 'Выбран' : 'Выбрать'}: ${esc(p.name)}"${on ? ' checked' : ''}><span>${on ? ICON.check + 'Выбран' : 'Выбрать'}</span></label>
      <p class="proof">${c ? `<b>${esc(c.client)}:</b> ${esc(low(c.metric))} было ${num(c.base)}, цель ${num(c.target)}, стало ${num(c.fact)} ${esc(c.unit)}. ${OUT[c.outcome].charAt(0).toUpperCase() + OUT[c.outcome].slice(1)}. ` : 'Проектов в этой задаче пока нет. '}Проверка по реестрам: ${p.clean ? 'судов и долгов нет' : 'есть замечания'}, на рынке ${p.years} ${plural(p.years, 'год', 'года', 'лет')}.</p>
    </li>`; }).join('')}</ul>
  <p class="small" style="margin-top:20px;max-width:46em">Порядок по открытому правилу: опыт в задаче, подтверждённые результаты, отрасль. Звёзд и отзывов нет. Исполнители и цифры демонстрационные.</p>
  <div class="dock"><div class="dock-in">
    <div class="ring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="22"/><circle class="fg" cx="26" cy="26" r="22" stroke-dasharray="138.23" stroke-dashoffset="${(138.23 * (1 - n / 3)).toFixed(1)}"/></svg>${n}/3</div>
    <div class="txt" role="status"><b>${S.pickNote ? esc(S.pickNote) : n ? 'Выбрано ' + n + ' из 3' : 'Отметьте хотя бы одного'}</b><span>Контакт спросим на следующем шаге. Его увидит только тот, с кем вы решите им обменяться.</span></div>
    <button class="btn primary" data-a="toContact"${n ? '' : ' disabled'}>${n ? 'Отправить бриф ' + ['', 'одному исполнителю', 'двум исполнителям', 'трём исполнителям'][n] : 'Отправить бриф'}</button>
  </div></div>`; };

V.contact = () => { const to = S.picks.map(id => perf[id]); return `
  <div class="q-grid"><div class="q-main">
    <h1>Куда исполнителям <mark>ответить</mark>?</h1>
    <p class="lead">Звонить не будут: исполнители отвечают письменно. Контакт увидит только тот, с кем вы сами решите им обменяться.</p>
    ${S.request ? `<p class="note" style="margin-top:20px">У вас уже есть отправленный запрос. В прототипе хранится один: новый заменит прежний.</p>` : ''}
    <form data-f="send" novalidate>
      <div class="q-body"><label class="sr" for="contact">Телефон или почта</label>
        <input id="contact" type="text" data-bind="form.contact" value="${esc(S.form.contact)}" placeholder="Телефон или почта" autocomplete="off"${S.formErr ? ' aria-invalid="true" aria-describedby="contact-err"' : ''}>
        ${S.formErr ? `<p class="err" id="contact-err" role="alert">${esc(S.formErr)}</p>` : ''}</div>
      <div class="q-actions"><button class="btn primary" type="submit">Отправить бриф</button></div>
    </form>
  </div>
  <aside class="tip"><p class="k">Ваш бриф</p><h2>Уйдёт ${['', 'одному исполнителю', 'двум исполнителям', 'трём исполнителям'][to.length]}</h2>
    <ul class="tip-list">${to.map(p => `<li><b>${esc(p.name)}</b><span>${KIND[p.kind]}, ${esc(p.city)}</span></li>`).join('')}</ul>
    <p>Ответят письменно, ${dueText()}. ${S.loss != null ? 'Ваша цифра потерь остаётся у вас: в бриф она не попадает.' : ''}</p></aside></div>`; };

V.sent = () => { const r = S.request; return `
  <div class="q-grid"><div class="q-main">
    <div class="done-mark" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="#0E1326" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <h1>Бриф отправлен. Ответы придут ${r.due}</h1>
    <p class="lead">Когда ответит первый исполнитель, пришлём ссылку на страницу запроса на ${esc(r.contact)}.</p>
    <ol class="next-list"><li><span class="n">1</span><span>Исполнители ответят письменно: цена, срок и цель, которую они берутся достичь.</span></li>
      <li><span class="n">2</span><span>Вы сравните ответы на странице запроса. Она всегда под рукой: кнопка Мой запрос вверху страницы.</span></li>
      <li><span class="n">3</span><span>С тем, кто подошёл, обменяетесь контактами. До этого вам никто не звонит.</span></li></ol>
    <div class="q-actions" style="justify-content:flex-start"><button class="btn primary" data-a="myRequest">Открыть мой запрос</button></div>
  </div>
  <aside class="tip"><p class="k">Бриф получили</p><h2>${['', 'Один исполнитель', 'Двое исполнителей', 'Трое исполнителей'][r.to.length]}</h2>
    <ul class="tip-list sent-list">${r.to.map(id => `<li>${ava(perf[id])}<div><b>${esc(perf[id].name)}</b><span>${KIND[perf[id].kind]}, ${esc(perf[id].city)}</span></div></li>`).join('')}</ul>
    <p>Только в прототипе: чтобы не ждать два дня, посмотрите ответы сразу или ответьте сами за исполнителя.</p>
    <div class="acts" style="display:flex;flex-direction:column;gap:8px"><button class="btn sm" data-a="simulate">Показать ответы исполнителей</button><button class="btn sm" data-a="asPerformer">Ответить самому за исполнителя</button></div>
  </aside></div>`; };

V.request = () => { const r = S.request, s = sols[r.task], anyOpen = Object.keys(r.opened).length > 0;
  const next = D.solutions.find(x => x.id !== r.task && (x.industries.length === 0 || !r.industry || x.industries.includes(r.industry)));
  return `${backBtn()}
  <h1>Ваш запрос</h1>
  <div class="card"><div class="kv first"><span>Задача</span><span>${esc(s.title)}</span></div>
    ${r.budget ? `<div class="kv"><span>Бюджет</span><span>${esc(r.budget)}</span></div>` : ''}
    <div class="kv"><span>Ответ придёт на</span><span>${esc(r.contact)}</span></div></div>
  <div class="grid g3">${r.to.map(id => { const p = perf[id], o = r.offers[id];
    if (r.declined[id]) return `<div class="card"><h2>${esc(p.name)}</h2><p class="small">Отказался от запроса: задача не по его профилю.</p></div>`;
    if (!o) return `<div class="card"><h2>${esc(p.name)}</h2><p class="small">Ждём ответа. Ответит ${r.due}.</p></div>`;
    const pay = r.calc && r.calc.ret ? monthsText(months(o.price / r.calc.ret[1]), months(o.price / r.calc.ret[0])) : null;
    return `<div class="card"><h2>${esc(p.name)}</h2>
      <p class="big"><span class="nw">${rub(o.price)}</span></p>
      <div class="kv"><span>Срок</span><span>${weeksWord(o.weeks)}</span></div>
      <div class="kv"><span>Берётся достичь</span><span>${esc(o.goal)}</span></div>
      ${pay ? `<div class="kv"><span>Окупится за</span><span>${pay}</span></div>` : ''}
      ${o.questions ? `<div class="kv"><span>Вопросы к вам</span><span>${esc(o.questions)}</span></div>` : ''}
      ${o.sprice ? `<div class="note"><b>Разбор задачи: ${rub(o.sprice)}</b>, ${esc(o.sterm)}. ${o.credit ? 'Эту сумму исполнитель засчитает в цену внедрения.' : 'В цену внедрения не засчитывается.'}</div>` : ''}
      ${r.opened[id] ? `<div class="ok">Вы обменялись контактами. ${esc(p.name)}: +7 (000) 000-00-00, это демонстрационный номер. Исполнитель видит ваш контакт: ${esc(r.contact)}.</div>`
      : `<button class="btn primary" data-a="open" data-id="${id}">Обменяться контактами</button><p class="small">Ни к чему не обязывает. Исполнитель увидит ваш контакт, вы получите его телефон. Остальные ваш контакт не увидят.</p>`}
    </div>`; }).join('')}</div>
  ${Object.keys(r.offers).length + Object.keys(r.declined).length < r.to.length ? `<div class="proto"><b>Только в прототипе</b><div class="actions"><button class="btn sm quiet" data-a="simulate">Показать ответы исполнителей</button><button class="btn sm quiet" data-a="asPerformer">Ответить самому за исполнителя</button></div></div>` : ''}
  ${anyOpen && !r.later ? `<div class="proto"><b>Только в прототипе</b><span>Через месяц после запуска сервис сам спросит, что получилось.</span><div class="actions"><button class="btn sm quiet" data-a="later">Перемотать на месяц вперёд</button></div></div>` : ''}
  ${r.later && !r.outcome ? `<div class="card"><h2>Прошёл месяц. ${esc(perf[r.outcomeFor].name)}: цель достигнута?</h2><p class="small">Ваш ответ попадёт в карточку исполнителя как подтверждённый результат. Так следующие заказчики видят факты вместо отзывов.</p>
    <div class="actions"><button class="btn" data-a="outcome" data-id="full">Да, достигнута</button><button class="btn" data-a="outcome" data-id="partial">Частично</button><button class="btn" data-a="outcome" data-id="missed">Нет</button></div></div>` : ''}
  ${r.outcome ? `<div class="ok">Спасибо. Результат записан: ${OUT[r.outcome]}. Он появится в карточке исполнителя.</div>
    ${r.outcome === 'full' ? (next ? `<div class="card"><span class="tag first">Что внедрить следующим</span><h2>${esc(next.title)}</h2><p class="small">${esc(next.pain)} Работа стоит от ${rub(next.price.min)}, окупаемость посчитаем за два вопроса.</p><div class="actions"><button class="btn primary" data-a="nextTask" data-id="${next.id}">Посчитать окупаемость</button></div></div>` : '')
    : `<div class="card"><h2>Вышло иначе, чем планировали?</h2><p class="small">Покажем других проверенных исполнителей под эту же задачу. Ваш ответ уже учтён в карточке прежнего исполнителя.</p><div class="actions"><button class="btn primary" data-a="retryTask">Подобрать другого исполнителя</button></div></div>`}` : ''}
  <button class="link" data-a="restart">Описать другую задачу</button>`; };
