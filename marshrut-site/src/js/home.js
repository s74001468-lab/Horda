/* ---------- экраны заказчика ---------- */
const ICON = {
  check:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  go:'<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13M11 4.5l5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  left:'<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M17 10H4M9 4.5L3.5 10 9 15.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  plus:'<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1.5v11M1.5 7h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};
const backBtn = () => `<button class="back" data-a="back">Назад</button>`;
const demoTag = () => `<span class="tag demo">демонстрационный пример</span>`;
function caseLine(c) { return `${esc(c.client)}: ${esc(low(c.metric))} ${num(c.base)} → ${num(c.fact)} ${esc(c.unit)}, ${OUT[c.outcome]}`; }
const HINTS = ['Менеджеры не успевают отвечать на заявки', 'Выбрасываем много выпечки в конце дня', 'Бухгалтер вбивает накладные руками', 'Не понимаю, почему срываются сделки по телефону'];
const QUICK = [['requests-assistant', 'Заявки в мессенджерах'], ['orders-to-1c', 'Заказы в 1С'], ['docs-recognition', 'Накладные и акты'], ['call-analytics', 'Звонки продаж']];
const AVA = ['var(--sun)', 'var(--mint)', 'var(--pink)', 'var(--sky)', 'var(--cream)', 'var(--tomato)'];
const ava = p => `<span class="ava" style="background:${AVA[D.performers.indexOf(p) % AVA.length]}" aria-hidden="true">${esc(p.name.replace(/^(Студия|Бюро|Мастерская|Агентство|Лаборатория|Команда|Инженерное бюро)\s+/, '').charAt(0))}</span>`;
const WIN_ART = `<svg viewBox="0 0 720 236" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
  <path class="route" d="M-10 58C120 14 270 78 420 42c96-23 236-22 238 52 1 40-22 62-22 62" fill="none" stroke="#FFC83A" stroke-width="9" stroke-linecap="round"/>
  <circle cx="420" cy="42" r="13" fill="#fff"/><circle cx="420" cy="42" r="5" fill="#2F4BFF"/>
  <g class="pin"><circle cx="634" cy="172" r="26" fill="#FFC83A"/><path d="M627 185v-25h10a7 7 0 010 14h-14M623 179.5h12" fill="none" stroke="#0E1326" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;

const V = {};
V.home = () => { const ex = calc('requests-assistant', 125000), s = sols['requests-assistant']; return `
  <section class="wall" aria-label="Кейсы внедрений и поиск задачи">
    <div class="win-rail"><div class="win" id="win">
      <div class="win-art">${WIN_ART}<h1>Где ИИ окупится у вас?</h1></div>
      <div class="win-body">
        <form class="find" data-f="search" role="search">
          <label class="sr" for="find">Опишите задачу своими словами</label>
          <input id="find" type="text" data-bind="phrase" value="${esc(S.phrase)}" placeholder="${HINTS[0]}" autocomplete="off"${S.err ? ' aria-invalid="true" aria-describedby="find-err"' : ''}>
          <button type="submit" aria-label="Найти задачу">${ICON.go}</button>
        </form>
        ${S.err ? `<p class="win-err" id="find-err" role="alert">${esc(S.err)}</p>` : ''}
        <div class="win-more">
          <div class="win-cta"><button class="btn white" data-a="know">Знаю, что нужно</button><button class="btn" data-a="dontknow">Не знаю, с чего начать</button></div>
          <div class="hints" role="group" aria-label="Частые задачи">${QUICK.map(q => `<button class="hint" data-a="quick" data-id="${q[0]}">${q[1]}</button>`).join('')}</div>
        </div>
      </div>
    </div></div>
    <div class="wall-cols">${wall(6)}</div>
  </section>
  <section class="sec" id="how"><div class="sec-in how">
    <div>
      <h2>От задачи до исполнителя за <mark>три шага</mark></h2>
      <ol class="steps">
        <li><span class="n">1</span><div><b>Опишите задачу</b><span>Одной фразой или тремя ответами. Сервис соберёт из этого бриф, понятный исполнителю.</span></div></li>
        <li><span class="n">2</span><div><b>Получите прогноз в рублях</b><span>Сколько денег возвращает внедрение и за сколько месяцев окупается. Считаем по проектам из базы: результат каждого подтвердил сам заказчик через месяц после запуска.</span></div></li>
        <li><span class="n">3</span><div><b>Выберите до трёх исполнителей</b><span>Каждый прошёл отбор: реестры, слово прежних заказчиков, письменная проба, разговор. Ваш контакт увидит только тот, кого выберете вы.</span></div></li>
      </ol>
      <button class="btn primary lg" data-a="know">Описать задачу</button>
    </div>
    <div class="sample" aria-label="Пример прогноза">
      <span class="tag-demo">Пример прогноза: сеть мини-отелей, заявки в мессенджерах</span>
      <div><p class="k">Компания теряет</p><p class="v">около ${rub(ex.loss)} <small>в месяц</small></p></div>
      <hr>
      <div><p class="k">Внедрение может вернуть</p><p class="v">${range(ex.ret[0], ex.ret[1])} <small>в месяц</small></p></div>
      <hr>
      <div><p class="k">Окупится за</p><p class="v">${monthsText(ex.pay[0], ex.pay[1])}</p></div>
      <p class="k">Работа стоит ${range(s.price.min, s.price.max)}. Цифры из демонстрационной базы прототипа.</p>
    </div>
  </div></section>
  <section class="sec tight"><div class="sec-in who2">
    <div><h2>Внедряете ИИ? В реестр попадают через отбор</h2><p>Четыре этапа, около 75 минут. Запросы приходят с готовым брифом, каждый получают максимум трое. Реестр по замыслу ведёт Ассоциация цифрового развития Краснодарского края.</p></div>
    <button class="btn white lg" data-a="role" data-r="performer">Я исполнитель</button>
  </div></section>`; };

