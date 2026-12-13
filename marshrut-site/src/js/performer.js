/* ---------- экраны исполнителя ---------- */
function reqRows(r) {
  const s = sols[r.task];
  return `<div class="kv first"><span>Задача</span><span>${esc(s.title)}</span></div>
    ${r.industry ? `<div class="kv"><span>Отрасль</span><span>${esc(inds[r.industry].name)}</span></div>` : ''}
    ${r.city ? `<div class="kv"><span>Город или район</span><span>${esc(r.city)}</span></div>` : ''}
    ${r.people != null ? `<div class="kv"><span>Занято этой работой</span><span>${PEOPLE[r.people].l}</span></div>` : ''}
    <div class="kv"><span>Работает в программах</span><span>${r.systems.length ? esc(r.systems.join(', ')) : 'не указано'}</span></div>
    <div class="kv"><span>Бюджет</span><span>${r.budget ? esc(r.budget) : r.sum != null ? SUM[r.sum] : 'не назван'}</span></div>
    ${r.deadline != null ? `<div class="kv"><span>Когда запускать</span><span>${DEADLINE[r.deadline]}</span></div>` : ''}
    ${r.words ? `<div class="kv"><span>Своими словами</span><span>${esc(r.words)}</span></div>` : ''}`;
}
V.pHome = () => { const ex = {task:'call-analytics', industry:'trade', people:2, systems:['Битрикс24', 'Телефония'], sum:1, words:'40 менеджеров, хотим видеть, на чём срываются сделки'}; return `
  <section class="phero"><div class="phero-in">
    <h1>Запросы от бизнеса края с <mark>готовым брифом</mark>. Каждый получают максимум ${({2:'двое', 3:'трое', 4:'четверо'})[MAXP] || MAXP}</h1>
    <p class="sub">Заказчик сам называет задачу и бюджет. Вы отвечаете ценой, сроком и целью. Размещение бесплатное: платите, только когда заказчик сам открыл ваш контакт.</p>
    <div class="cta"><button class="btn primary lg" data-a="pSel">Подать заявку в реестр</button><button class="btn lg" data-a="pInbox">Я уже в реестре</button></div>
  </div></section>
  <section class="psec"><div class="psec-in">
    <h2 class="t">Что вы получаете и как попасть в реестр</h2>
    <div class="grid g2">
      <div class="card">${demoTag()}<h2>Так выглядит запрос</h2>${reqRows(ex)}</div>
      <div class="card"><h2>Отбор: четыре этапа, около 75 минут</h2>
        <ol class="steps-list"><li><span><b>Заявка, 15 минут.</b> ИНН, до трёх типов задач, три внедрения с цифрой. Реестры сервис проверяет сам.</span></li>
        <li><span><b>Слово заказчиков, 10 минут.</b> Два ваших заказчика отвечают на пять вопросов по ссылке.</span></li>
        <li><span><b>Письменная проба, 30 минут.</b> Выдуманный запрос, ответ в форме сервиса.</span></li>
        <li><span><b>Разговор, 20 минут.</b> По видео, по одному сценарию для всех.</span></li></ol>
        <p class="small">Ещё около часа уйдёт на подготовку: найти цифры и предупредить заказчиков. Конкурентов на разговоре нет, цену в пробе коллега не видит. Ход отбора и причина любого решения видны в кабинете.</p>
        <p class="small">Реестр по замыслу ведёт Ассоциация цифрового развития Краснодарского края.</p></div>
    </div>
  </div></section>
  <section class="psec"><div class="psec-in">
    <h2 class="t">Сколько это стоит</h2>
    <p class="lead">Размещение и входящие запросы бесплатны. Вы платите только за отклик на бриф, ориентир 1 200 - 3 500 ₽.</p>
    <div class="faq" style="margin-top:20px">
      <details><summary>Какая сумма?</summary><p>Ориентир 1 200 - 3 500 ₽ за отклик: чем выше совпадение с брифом, тем дешевле. Это гипотеза команды, точную сумму назовём после разговоров с исполнителями.</p></details>
      <details><summary>Что если заказчик не вышел на связь?</summary><p>Плата возвращается.</p></details>
      <details><summary>Можно ли приводить своих клиентов?</summary><p>Да. Запросы по вашей личной ссылке приходят только вам и бесплатно.</p></details>
      <details><summary>Что если я не пройду отбор?</summary><p>Вы получите оценки по критериям и сможете вернуться через три месяца, а с новым подтверждённым внедрением раньше. Списка отказавших нигде нет, заказчики об отказе не узнают.</p></details>
      <details><summary>Я начинающий специалист</summary><p>Вход в паре с наставником из реестра: за результат перед заказчиком отвечает наставник.</p></details>
    </div>
  </div></section>`; };
function inbox() {
  const me = S.me; if (!S.demo[me.id]) S.demo[me.id] = me.solutions.slice(0, 2).map((sid, i) => ({id:'d' + i, demo:true, task:sid, industry:me.industries[i % me.industries.length], people:[1, 2][i], systems:sols[sid].systems.slice(0, 2), sum:[1, 0][i], survey:i === 1, city:null, deadline:null, to:[me.id, 'x', 'y'], offers:{}, opened:{}, declined:{}, words:'', left:['1 рабочий день', '2 рабочих дня'][i]}));
  const own = S.request && S.request.to.includes(me.id) ? [S.request] : [];
  return [...own, ...S.demo[me.id]];
}
V.pInbox = () => { const me = S.me, list = inbox(); return `${backBtn()}
  <h1>Входящие запросы</h1>
  <p class="lead">${S.sel ? 'Входящие показаны на примере исполнителя: ' : 'Вы смотрите глазами исполнителя: '}${esc(me.name)}.</p>
  <div class="grid g3">${list.map(r => `<div class="card">
    ${r.demo ? demoTag() : `<span class="tag first">ваш запрос из роли заказчика</span>`}
    ${reqRows(r)}
    <p class="small">Получателей: ${r.to.length}. ${r.declined[me.id] ? 'Вы отказались.' : r.offers[me.id] ? 'Вы ответили.' : 'Осталось на ответ: ' + (r.left || '2 рабочих дня') + '.'}${r.survey ? ' Заказчик просит сначала платный разбор.' : ''}</p>
    <button class="btn ${r.offers[me.id] || r.declined[me.id] ? '' : 'primary'}" data-a="pOpen" data-id="${r.id}">${r.offers[me.id] || r.declined[me.id] ? 'Открыть' : 'Ответить'}</button>
  </div>`).join('')}</div>
  <div class="card plain"><h2>Ваша личная ссылка</h2><p class="small">Дайте её своим клиентам: запрос по ней придёт только вам и бесплатно. Адрес демонстрационный.</p>
    <div class="row wrap-m"><label class="sr" for="my-link">Личная ссылка</label><input id="my-link" type="text" readonly value="horda.example/k/${esc(me.id.replace(/^p-/, ''))}"><button class="btn" data-a="copyLink">${S.linkCopied ? 'Скопировано' : 'Скопировать'}</button></div></div>`; };
V.pReq = () => { const me = S.me, r = inbox().find(x => x.id === S.openReq), s = sols[r.task], o = r.offers[me.id], sums = casesOf(r.task, me.id).map(c => c.sum); return `${backBtn()}
  <h1>Запрос</h1>
  <div class="card">${reqRows(r)}
    <div class="kv"><span>Контакт заказчика</span><span>скрыт до его решения</span></div></div>
  ${r.survey ? `<p class="note">Заказчик хочет сначала платный разбор задачи: назовите его цену отдельной строкой.</p>` : ''}
  ${r.declined[me.id] ? `<div class="card"><h2>Вы отказались от запроса</h2><p class="small">Заказчик увидит, что задача не по вашему профилю. На место в подборе это не влияет.</p></div>`
  : o ? `<div class="ok">Ответ отправлен: ${rub(o.price)}, ${weeksWord(o.weeks)}${o.sprice ? ', разбор ' + rub(o.sprice) : ''}.</div>
    ${r.opened[me.id] ? `<div class="card"><h2>Заказчик обменялся с вами контактами</h2><p>${esc(r.contact)}</p><p class="small">Плата берётся за отклик, ориентир 1 200 - 3 500 ₽. В прототипе ничего не списывается.</p></div>` : `<p class="small">Контакт откроется, когда заказчик нажмёт кнопку под вашим ответом.</p>`}
    ${r.outcome && r.outcomeFor === me.id ? `<div class="card"><span class="tag first">проект подтверждён заказчиком</span><p>Результат: ${OUT[r.outcome]}. Запись добавлена в ваш профиль и видна следующим заказчикам.</p></div>` : ''}
    ${r.demo ? '' : `<div class="proto"><b>Для показа</b><button class="btn quiet" data-a="toCustomer">Вернуться в роль заказчика и посмотреть ответ</button></div>`}`
  : `<form class="stack" data-f="offer">
    <h2>Ваш ответ</h2>
    <button type="button" class="link" data-a="pExample">Подставить пример</button>
    <div class="row"><div class="stack-s"><label for="o-price">Цена, ₽</label><input id="o-price" type="text" inputmode="numeric" data-bind="offer.price" value="${esc(S.offer.price)}"></div>
      <div class="stack-s"><label for="o-weeks">Срок, недель</label><input id="o-weeks" type="text" inputmode="numeric" data-bind="offer.weeks" value="${esc(S.offer.weeks)}"></div></div>
    <p class="small">${sums.length ? 'Ваши подтверждённые проекты этого типа стоили ' + range(Math.min(...sums), Math.max(...sums)) + '.' : 'Ориентир каталога: ' + range(s.price.min, s.price.max) + '.'}</p>
    <div class="stack-s"><label for="o-goal">Что берётесь достичь</label><textarea id="o-goal" data-bind="offer.goal" placeholder="Например: ${esc(low(s.metric))} ${s.dir === 'decrease' ? 'ниже' : 'выше'} на ${s.pct}%">${esc(S.offer.goal)}</textarea></div>
    ${r.survey ? `<div class="stack-s"><label for="o-sprice">Разбор задачи, ₽</label><input id="o-sprice" type="text" inputmode="numeric" data-bind="offer.sprice" value="${esc(S.offer.sprice)}"></div>
      <div class="stack-s"><label for="o-sterm">Что входит в разбор и срок</label><input id="o-sterm" type="text" data-bind="offer.sterm" value="${esc(S.offer.sterm)}"></div>
      <label class="check"><input type="checkbox" data-c="credit"${S.offer.credit ? ' checked' : ''}><span>Засчитаю эту сумму в цену внедрения</span></label>` : ''}
    <div class="stack-s"><label for="o-q">Вопросы заказчику, если без них цену не назвать</label><textarea id="o-q" data-bind="offer.questions">${esc(S.offer.questions)}</textarea></div>
    ${S.offerErr ? `<p class="err" role="alert">${esc(S.offerErr)}</p>` : ''}
    <button class="btn primary" type="submit">Отправить ответ</button>
    <p class="small">Цену заказчик увидит рядом с вашими подтверждёнными результатами. Соперников по запросу не больше трёх.</p>
    ${S.declineAsk ? `<div class="pdecl" role="group" aria-label="Подтвердите отказ"><p>Отказаться от этого запроса? Он уйдёт из входящих, и вернуться к нему будет нельзя.</p><span class="pdecl-b"><button type="button" class="btn" data-a="pDeclineOk">Да, отказаться</button><button type="button" class="link" data-a="pDeclineNo">Остаться</button></span></div>` : `<button type="button" class="link" data-a="pDecline">Отказаться: задача не по моему профилю</button>`}
  </form>`}`; };

