/* ---------- версия 12: страница Исполнителям и страница разбора с инженером ----------
   Владелец FE3. Переопределяет V.pHome и V.engineer, форму инженера, шапку этих двух экранов.
   Классы начинаются с pf- (Исполнителям), pe- (инженер), p- (общее). Чужие функции зовём через typeof. */

const P_ARR = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const P_DOWN = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const P_CHK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.4 2.4 4.8-5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const P_PLUS = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
let pCalm = false; try { pCalm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
const pFmt = n => new Intl.NumberFormat('ru-RU').format(Math.round(n));
const pGlow = () => `<div class="p-glow" aria-hidden="true"><i class="g1"></i><i class="g2"></i><i class="g3"></i><i class="g4"></i><i class="g5"></i><span class="p-shade"></span><span class="p-grain"></span></div>`;
const pScroll = id => { const el = document.getElementById(id); if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY - 76; window.scrollTo({top:Math.max(0, y), behavior:pCalm ? 'auto' : 'smooth'}); };

/* ================= страница Исполнителям ================= */
const PF_FEED = [
  ['Гостиница, Анапа', 'отправила бриф', '4 минуты назад', 'brief'],
  ['Агрохолдинг, Тимашевск', 'бюджет 300-500 тыс. ₽', '1 час назад', 'money'],
  ['Оптовый склад, Краснодар', 'открыл ваш профиль', '12 минут назад', 'eye'],
  ['Застройщик, Новороссийск', 'отправил бриф', '25 минут назад', 'brief'],
  ['Стоматология, Сочи', 'выбрала исполнителя', '2 часа назад', 'ok'],
  ['Сеть кофеен, Краснодар', 'старт в течение месяца', '3 часа назад', 'time'],
  ['Завод металлоконструкций, Армавир', 'отправил бриф', 'вчера', 'brief']];
const pfEv = (e, i) => `<span class="pf-ev-m pf-m-${e[3]}" aria-hidden="true">${esc(e[0].charAt(0))}</span><span class="pf-ev-t"><b>${esc(e[0])}</b><span>${esc(e[1])}</span></span><time>${esc(e[2])}</time>`;
const PF_SLOTS = 4;
const PF_KNOW = [['Задача словами владельца', 'Что болит и где теряются заявки'], ['Бюджет и срок старта', 'Вилка в рублях и месяц начала'],
  ['Кто принимает решение', 'С кем говорить после отклика'], ['Во сколько обходится проблема', 'Потери заказчика в месяц']];
const PF_WHY = [['Заказчик выбирает по похожим проектам', 'В бесплатном профиле он видит два ваших проекта, остальные скрыты.'],
  ['При равном совпадении вы стоите выше', 'Если две команды совпали с брифом одинаково, первой в подборе идёт команда с расширенным профилем.'],
  ['Заказчик не уходит к соседям', 'На вашей странице нет блока похожих команд.']];
let PF_EXT = false;
let PF_FEED_I = PF_SLOTS, PF_FEED_SLOT = 0;

const PF_STEPS = [['Реестры', 'ИНН и три внедрения с цифрой, реестры проверяем сами.'], ['Слово заказчиков', 'Два ваших клиента отвечают на пять вопросов по ссылке.'],
  ['Проба', 'Письменный ответ на выдуманный бриф за 30 минут.'], ['Разговор', '20 минут по видео, сценарий один для всех.']];
const PF_FAQ = [
  ['Сколько стоит участие?', 'Отбор и профиль бесплатны. Платите за отклик, ориентир 1 200 - 3 500 ₽, и за расширенный профиль, если он вам нужен.'],
  ['С кем я буду соревноваться?', 'Не больше чем с тремя командами, прошедшими тот же отбор. Остальные этот бриф не видят.'],
  ['Что если заказчик не ответит?', 'По стартовому правилу отклик без ответа за 7 дней не списывается. Окончательные условия назовём при запуске.'],
  ['Сколько брифов сейчас на площадке?', 'Площадка запускается в Краснодарском крае, первые брифы придут с первыми заказчиками. Лента на этой странице пока показана как пример.'],
  ['Что с данными заказчиков?', 'При отборе вы принимаете соглашение о конфиденциальности: бриф и данные заказчика только для оценки задачи, без передачи третьим лицам и без загрузки в сторонние нейросети без согласия заказчика. Нарушение: исключение из реестра.'],
  ['Что если я не прошёл отбор?', 'Назовём причину и покажем оценки. Подать заявку снова можно через три месяца, а с новым подтверждённым внедрением раньше.']];

/* цена отклика по совпадению: 50% и ниже 3 500 ₽, 90% и выше 1 200 ₽, между ними по прямой, шаг 100 ₽ */
const pfPrice = m => { const t = Math.max(0, Math.min(1, (m - 50) / 40)); return Math.round((3500 - t * 2300) / 100) * 100; };
const PF = {match:75, check:400000, wins:2};
const pfOthers = () => Math.max(0, MAXP - 1);
const pfCard = n => (({1:'одной', 2:'двумя', 3:'тремя', 4:'четырьмя', 5:'пятью'})[n] || n);

V.pHome = () => {
  const n = MAXP, rest = pfOthers();
  const seats = Array.from({length:n}, (_, i) => i === 0 ? `<li class="pf-seat me"><b>Вы</b><span>ваш отклик</span></li>` : `<li class="pf-seat"><b>${i + 1}</b><span>прошли отбор</span></li>`).join('');
  const crowd = Array.from({length:26}, (_, i) => `<i style="--d:${(i % 9) * 0.12}s"></i>`).join('');
  return `<div class="pf">
  <section class="pf-hero" aria-labelledby="pf-h">${pGlow()}
    <div class="pf-arcs" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="pf-hero-in">
      <p class="pf-pill">Для команд, которые внедряют ИИ</p>
      <h1 id="pf-h"><span>Бизнес края уже описал задачу.</span> <span class="pf-h2">Вам осталось назвать цену.</span></h1>
      <p class="pf-sub">Заказчик сам называет задачу, бюджет и срок старта. Вы читаете бриф целиком до отклика и спорите не больше чем с ${pfCard(rest)} ${plural(rest, 'командой', 'командами', 'командами')}.</p>
      <div class="pf-cta"><button class="pbtn pbtn-w" data-a="pSel">Пройти отбор${P_ARR}</button><button class="pbtn pbtn-g" data-a="pfToBrief">Посмотреть пример брифа</button></div>
      <p class="pf-under">Профиль бесплатный, платите только за отклик.</p>
    </div>
    <div class="pf-feed-w">
      <p class="pf-feed-l"><i></i>Пример ленты, события демонстрационные</p>
      <ul class="pf-feed" id="pf-feed" aria-label="Пример ленты событий исполнителя">${PF_FEED.slice(0, PF_SLOTS).map((e, i) => `<li class="pf-ev s${i}">${pfEv(e)}</li>`).join('')}</ul>
    </div>
  </section>

  <section class="pf-sec pf-pains p-rv" data-rv="pains" aria-labelledby="pf-pains-h"><div class="pf-in">
    <h2 id="pf-pains-h" class="p-h2">Почему заявки с бирж не окупаются</h2>
    <div class="pf-pgrid">
      <article class="pf-pain"><div class="pf-pv"><span class="pf-q">Бюджет</span><span class="pf-qv">?</span></div><h3>Заявка без бюджета</h3><p>Сколько готов потратить заказчик и кто у него решает, выясняется только на втором созвоне.</p></article>
      <article class="pf-pain"><div class="pf-pv"><span class="pf-bub">Сделайте бота</span></div><h3>Час созвона ради одной строки</h3><p>Что бот должен уметь и где работает компания, вы выясняете бесплатно и без гарантии заказа.</p></article>
      <article class="pf-pain"><div class="pf-pv"><span class="pf-big">30</span><span class="pf-q">откликов<br>на заказ</span></div><h3>Тридцать откликов на заказ</h3><p>Заказчик выбирает самого дешёвого, и сильная команда проигрывает в цене.</p></article>
    </div></div></section>

  <section class="pf-sec pf-brief p-rv" id="pf-brief" data-rv="brief" aria-labelledby="pf-brief-h"><div class="pf-in pf-bk">
    <div class="pf-bk-t">
      <h2 id="pf-brief-h" class="p-h2">Бюджет, срок и задача названы до первого созвона</h2>
      <p class="pf-bk-l">То, что обычно выясняете на двух бесплатных созвонах, заказчик пишет в брифе сам. Вы читаете бриф целиком и только потом решаете, откликаться ли.</p>
      <ul class="pf-know" aria-label="Что вы узнаёте до первого разговора">${PF_KNOW.map(k => `<li><b>${esc(k[0])}</b><span>${esc(k[1])}</span></li>`).join('')}</ul>
    </div>
    <article class="pf-bk-c" aria-label="Пример брифа, данные демонстрационные">
      <header class="pf-bk-h"><span class="pf-bc-av" aria-hidden="true">ГА</span><span class="pf-bc-who"><b>Гостиница, Анапа</b><span>60 номеров, 35 сотрудников</span></span><span class="p-demo">демо</span></header>
      <dl class="pf-bk-d">
        <div class="hl"><dt>Задача</dt><dd>Заявки идут из WhatsApp, с сайта и по телефону, около 40 в день. Вечером отвечать некому, и гости бронируют у соседей.</dd></div>
        <div class="hl two"><div><dt>Бюджет</dt><dd class="v">150-500 тыс. ₽</dd></div><div><dt>Старт</dt><dd class="v">в течение месяца</dd></div></div>
        <div class="hl"><dt>Кто решает</dt><dd>Собственник, он же на первом звонке</dd></div>
        <div class="hl"><dt>Потери по словам заказчика</dt><dd class="v">120 000 ₽ в месяц</dd></div>
        <div class="lo"><dt>Программы</dt><dd>Битрикс24, WhatsApp</dd></div>
      </dl>
      <footer class="pf-bk-f"><span>Откликов: 1 из ${n}</span><span class="pf-bc-btn" aria-hidden="true">Откликнуться</span></footer>
    </article>
  </div></section>

  <section class="pf-sec pf-four p-rv" data-rv="four" aria-labelledby="pf-four-h"><div class="pf-in pf-four-in">
    <div class="pf-four-t">
      <p class="pf-four-n" aria-hidden="true">${n}</p>
      <h2 id="pf-four-h" class="p-h2">Тридцати откликов не будет: на бриф не больше ${({3:'трёх', 4:'четырёх', 5:'пяти'})[n] || n}</h2>
      <p>Когда ${({3:'три', 4:'четыре', 5:'пять'})[n] || n} отклика набраны, бриф закрывается для остальных. Заказчик сравнивает подход и срок рядом с ценой.</p>
      <button class="pf-link" data-a="pfToSel">Как устроен отбор${P_DOWN}</button>
    </div>
    <div class="pf-four-v" aria-hidden="true">
      <ul class="pf-seats">${seats}</ul>
      <div class="pf-crowd"><div class="pf-dots">${crowd}</div><span>остальные этот бриф не видят</span></div>
    </div>
  </div></section>

  <section class="pf-sec pf-money p-rv" id="pf-money" data-rv="money" aria-labelledby="pf-money-h"><div class="pf-in">
    <h2 id="pf-money-h" class="p-h2">Подписка на биржу без заказов не нужна: платите за отклик</h2>
    <div class="pf-mgrid">
      <article class="pf-mc pf-mc-main">
        <div class="pf-mc-h"><h3>Отклик на бриф</h3><span class="p-hyp">Стартовая цена, гипотеза</span></div>
        <p class="pf-mc-p">Платите только за брифы, на которые откликаетесь. Чем точнее совпадение с вашими проектами и отраслью, тем дешевле.</p>
        <p class="pf-price"><b>1 200 - 3 500 ₽</b><span>за отклик</span></p>
        <div class="pf-scale">
          <label for="pf-m" class="pf-scale-l">Совпадение брифа с вашим опытом <output id="pf-m-o">${PF.match}%</output></label>
          <input type="range" id="pf-m" min="40" max="100" step="5" value="${PF.match}" aria-describedby="pf-m-r">
          <div class="pf-scale-ax" aria-hidden="true"><span>40%</span><span>70%</span><span>100%</span></div>
          <p class="pf-scale-r" id="pf-m-r" aria-live="polite">Отклик: <b id="pf-m-p">${pFmt(pfPrice(PF.match))} ₽</b></p>
        </div>
        <p class="pf-rule">Если заказчик не ответил за 7 дней, отклик не списывается. Стартовое правило.</p>
      </article>
      <article class="pf-mc pf-mc-sub">
        <div class="pf-mc-h"><h3>Расширенный профиль</h3></div>
        <p class="pf-mc-p">Подписка на месяц или на год.</p>
        <ul class="pf-ticks"><li>${P_CHK}<span>Кейсов без лимита, в бесплатном два</span></li><li>${P_CHK}<span>Выше в подборе при равном совпадении</span></li><li>${P_CHK}<span>Без блока конкурентов на вашей странице</span></li></ul>
        <div class="pf-cmp" aria-hidden="true"><p>Кейсы в профиле</p><div><span>Бесплатный</span><em><i></i><i></i></em></div><div class="x"><span>Расширенный</span><em>${Array.from({length:8}, (_, k) => `<i style="--k:${k}"></i>`).join('')}<b>без лимита</b></em></div></div>
        <p class="pf-soon">Цену назовём при запуске</p>
      </article>
    </div>
    <div class="pf-calc" aria-labelledby="pf-calc-h">
      <h3 id="pf-calc-h">Сколько стоит один выигранный проект</h3>
      <div class="pf-calc-in">
        <div class="pf-calc-f">
          <label for="pf-chk">Средний чек проекта <output id="pf-chk-o">${pFmt(PF.check)} ₽</output></label>
          <input type="range" id="pf-chk" min="100000" max="2000000" step="50000" value="${PF.check}">
          <label for="pf-win">Сколько откликов из десяти выигрываете <output id="pf-win-o">${PF.wins} из 10</output></label>
          <input type="range" id="pf-win" min="1" max="10" step="1" value="${PF.wins}">
        </div>
        <div class="pf-calc-r" aria-live="polite" id="pf-calc-r">${pfCalcHtml()}</div>
      </div>
      <p class="pf-calc-n">Считаем по вашим цифрам и стартовой цене. Выигрыш мы не обещаем.</p>
    </div>
  </div></section>

  <section class="pf-sec pf-sel p-rv" id="pf-sel" data-rv="sel" aria-labelledby="pf-sel-h"><div class="pf-in">
    <div class="pf-sel-h"><h2 id="pf-sel-h" class="p-h2">Против вас откликаются только команды, прошедшие тот же отбор</h2><span class="pf-sel-t">около 75 минут</span></div>
    <ol class="p-line pf-line">${PF_STEPS.map((s, i) => `<li style="--i:${i}"><i>${i + 1}</i><b>${esc(s[0])}</b><span>${esc(s[1])}</span></li>`).join('')}</ol>
    <div class="pf-sel-f"><p>Без подтверждённых внедрений отбор не пройти. Причину отказа называем.</p><button class="pbtn pbtn-d" data-a="pSel">Пройти отбор${P_ARR}</button></div>
  </div></section>

  <section class="pf-sec pf-prof p-rv" data-rv="prof" aria-labelledby="pf-prof-h"><div class="pf-in pf-prof-in">
    <div class="pf-prof-t"><h2 id="pf-prof-h" class="p-h2">Заказчик видит только два ваших проекта. Расширенный профиль показывает все</h2>
      <ul class="pf-why">${PF_WHY.map(w => `<li><b>${esc(w[0])}</b><span>${esc(w[1])}</span></li>`).join('')}</ul>
      <p class="pf-prof-p">Цену подписки назовём при запуске. Отбор и обычный профиль ничего не стоят.</p></div>
    <div class="pf-prof-v">
      <div class="pf-seg" role="group" aria-label="Какой профиль показать"><button type="button" data-a="pfTier" data-k="free" aria-pressed="${!PF_EXT}">Бесплатный</button><button type="button" data-a="pfTier" data-k="ext" aria-pressed="${PF_EXT}">Расширенный</button></div>
      <div id="pf-row" aria-live="polite">${pfRow(PF_EXT)}</div>
      <p class="pf-prof-n">Так строку команды видит заказчик в подборе. Команда и проекты демонстрационные.</p>
    </div>
  </div></section>

  <section class="pf-sec pf-faq p-rv" data-rv="faq" aria-labelledby="pf-faq-h"><div class="pf-in pf-faq-in">
    <h2 id="pf-faq-h" class="p-h2">Что спрашивают исполнители</h2>
    <div class="pf-qs">${PF_FAQ.map(q => `<details class="pf-qa"><summary><span>${esc(q[0])}</span><i aria-hidden="true">${P_PLUS}</i></summary><p>${esc(q[1])}</p></details>`).join('')}</div>
  </div></section>

  <section class="pf-end p-rv" data-rv="end" aria-labelledby="pf-end-h">${pGlow()}<div class="pf-end-in">
    <h2 id="pf-end-h">Получайте брифы, где бюджет уже назван</h2>
    <div class="pf-cta"><button class="pbtn pbtn-w" data-a="pSel">Пройти отбор${P_ARR}</button><button class="pf-link pf-link-w" data-a="pfToBrief">Посмотреть пример брифа</button></div>
    <p class="pf-under">Профиль бесплатный, платите только за отклик.</p>
  </div></section>
  </div>`;
};

function pfRow(ext) {
  const p = (typeof perf === 'object' && perf['p-polden']) || {id:'p-polden', name:'Студия Полдень', city:'Краснодар'};
  const all = (D.cases || []).filter(c => c.performer === p.id).slice(0, 5), show = ext ? all : all.slice(0, 2), hid = all.length - show.length;
  const ba = c => `<span class="gba-from">${num(c.base)} ${esc(c.unit)}</span>${typeof G_ARR === 'string' ? G_ARR : ''}<b>${num(c.fact)} ${esc(c.unit)}</b>`;
  const low = t => typeof fxLow === 'function' ? fxLow(t) : t;
  const mark = typeof gMark === 'function' ? gMark(p, 56) : '<span class="pf-mk0" aria-hidden="true"></span>';
  const first = show[0], rest = show.slice(1);
  return `<article class="pf-tr${ext ? ' ext' : ''}" aria-label="${ext ? 'Расширенный' : 'Бесплатный'} профиль: строка команды в подборе, демо">
    <div class="pf-tr-top">${mark}<div class="pf-tr-id"><h3>Полдень</h3><p>Студия, ${esc(p.city || 'Краснодар')}</p></div>
      <div class="pf-tr-m"><b>92%</b><i class="grw-bar" aria-hidden="true"><i style="width:92%"></i></i><span>совпадение с брифом</span></div></div>
    ${ext ? '<p class="pf-tr-up">Выше при равном совпадении</p>' : ''}
    ${first ? `<div class="pf-tr-pj"><p class="grw-pk">Похожий проект</p><span class="gba gba-l">${ba(first)}</span><p class="grw-pc">${esc(low(first.metric))}, ${esc(first.client)}</p></div>` : ''}
    <ul class="pf-tr-more">${rest.map((c, k) => `<li style="--k:${k}"><span class="gba">${ba(c)}</span><span class="pf-tr-c">${esc(c.title)}, ${esc(c.client)}</span></li>`).join('')}
      ${hid ? `<li class="pf-tr-hid"><span>Ещё ${({1:'один проект скрыт', 2:'два проекта скрыты', 3:'три проекта скрыты'})[hid] || hid + ' проектов скрыто'}</span></li>` : ''}</ul>
    <div class="gstg pf-tr-stg"><ol aria-label="Отбор: пройдено 4 этапа из 4">${['Реестры', 'Слово заказчиков', 'Проба', 'Разговор'].map(t => `<li><i aria-hidden="true"></i><span>${t}</span></li>`).join('')}</ol></div>
    <div class="pf-tr-f"><span class="p-demo">демо</span>${ext ? '' : '<span class="pf-tr-rv">На странице команды заказчик видит блок похожих команд</span>'}</div>
  </article>`;
}
A.pfTier = d => { PF_EXT = d.k === 'ext'; const r = document.getElementById('pf-row'); if (r) r.innerHTML = pfRow(PF_EXT);
  document.querySelectorAll('[data-a="pfTier"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === (PF_EXT ? 'ext' : 'free')))); };
function pfCalcHtml() {
  const price = pfPrice(PF.match), spend = price * 10, perWin = spend / PF.wins, share = perWin / PF.check * 100;
  const sh = share >= 10 ? Math.round(share) : Math.round(share * 10) / 10;
  return `<p class="pf-cr-k">Отклики на один выигранный проект</p>
    <p class="pf-cr-v"><b id="pf-x">${pFmt(perWin)} ₽</b></p>
    <p class="pf-cr-s">Это ${num(sh)}% от среднего чека</p>
    <ul class="pf-cr-l"><li><span>10 откликов по ${pFmt(price)} ₽</span><b>${pFmt(spend)} ₽</b></li><li><span>Выиграно проектов</span><b>${PF.wins} из 10</b></li><li><span>Средний чек</span><b>${pFmt(PF.check)} ₽</b></li></ul>`;
}
function pfSync() {
  const m = document.getElementById('pf-m-o'); if (m) m.textContent = PF.match + '%';
  const p = document.getElementById('pf-m-p'); if (p) p.textContent = pFmt(pfPrice(PF.match)) + ' ₽';
  const c = document.getElementById('pf-chk-o'); if (c) c.textContent = pFmt(PF.check) + ' ₽';
  const w = document.getElementById('pf-win-o'); if (w) w.textContent = PF.wins + ' из 10';
  const r = document.getElementById('pf-calc-r'); if (r) r.innerHTML = pfCalcHtml();
  ['pf-m', 'pf-chk', 'pf-win'].forEach(id => { const el = document.getElementById(id); if (el) el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); });
}
document.addEventListener('input', e => { const id = e.target.id;
  if (id === 'pf-m') PF.match = +e.target.value; else if (id === 'pf-chk') PF.check = +e.target.value; else if (id === 'pf-win') PF.wins = +e.target.value; else return;
  pfSync(); });
A.pfToBrief = () => pScroll('pf-brief');
A.pfToSel = () => pScroll('pf-sel');

/* лента: раз в 2,8 с одна карточка уходит, на её место встаёт следующее событие */
setInterval(() => {
  const ul = document.getElementById('pf-feed'); if (!ul || document.hidden) return;
  const li = ul.children[PF_FEED_SLOT % PF_SLOTS]; if (!li) return;
  const e = PF_FEED[PF_FEED_I % PF_FEED.length]; PF_FEED_I++; PF_FEED_SLOT++;
  if (pCalm) { li.innerHTML = pfEv(e); return; }
  li.classList.add('out');
  setTimeout(() => { li.innerHTML = pfEv(e); li.classList.remove('out'); li.classList.add('in'); setTimeout(() => li.classList.remove('in'), 700); }, 420);
}, 2800);

/* ================= страница разбора с инженером ================= */
const PE_FEARS = [
  ['Подберут не то, и деньги уйдут в игрушку', 'Инженер сначала смотрит, как работает компания, и только потом называет задачу.'],
  ['Вложусь, а оно не окупится', 'Каждую задачу он проверяет на деньги: цена внедрения и срок возврата.'],
  ['Есть вариант лучше, о котором я не знаю', 'Он сравнивает готовые сервисы с разработкой и скажет, где хватит подписки.'],
  ['Продадут лишнее', 'Инженер не продаёт внедрение. Его работа заканчивается документом, который остаётся у вас.']];
const PE_DOC = [['Карта процессов', 'Как заказ или документ проходит через компанию и где теряются часы.'], ['Задачи для автоматизации', 'Две-три задачи с прикидкой экономии и сроком возврата.'],
  ['Вилка бюджета', 'Сколько разумно заложить на каждую задачу.'], ['Подходящие исполнители', 'Готовый бриф и команды с похожими проектами.']];
const PE_STEPS = [['Звонок менеджера', 'Уточнит задачу, назовёт формат и стоимость.'], ['Встреча с инженером', 'С вами и с теми, кто делает работу руками.'], ['Итоги', 'Документ и отдельная встреча по нему.'], ['Решение за вами', 'Бриф на площадку, свой подрядчик или пауза.']];
if (!S.eng) S.eng = {company:'', name:'', phone:'', err:'', done:false};
if (typeof FOCUS === 'object' && !('engineer' in FOCUS)) FOCUS.engineer = 0;
const peSec = () => typeof curSec === 'function' ? (curSec() || '') : '';
const peChip = () => {
  if (typeof fxChip === 'function') return fxChip();
  const s = SECTORS.find(x => x.id === peSec());
  return `<p class="fchip"><span>${esc(s ? s.name : 'Отрасль не выбрана')}</span><button class="fchip-a" type="button" data-a="home">изменить</button></p>`;
};

V.engineer = () => { const e = S.eng, co = e.company.trim().replace(/^https?:\/\//, '').slice(0, 40);
  return `<div class="pe">
  <section class="pe-hero" aria-labelledby="pe-h">${pGlow()}
    <svg class="pe-chord" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="170"/><circle cx="200" cy="200" r="120" class="c2"/><path d="M62.47 299.92L339.26 102.49"/><circle cx="62.47" cy="299.92" r="7" class="d"/><circle cx="339.26" cy="102.49" r="7" class="d"/></svg>
    <div class="pe-hero-in">
      <p class="pf-pill">Разбор с инженером</p>
      <h1 id="pe-h">Сначала разбор, потом бюджет на ИИ</h1>
      <p class="pe-sub">Инженер разберёт, как устроена работа в компании, и назовёт две-три задачи, где вложения вернутся быстрее всего. Скажет и о том, где внедрять рано.</p>
      <div class="pf-cta pe-cta"><button class="pbtn pbtn-w" data-a="peToForm">Записаться на разбор${P_ARR}</button><button class="pf-link pf-link-w" data-a="peCases">Сначала посмотреть кейсы отрасли${P_ARR}</button></div>
      <p class="pf-under">Разбор платный, стоимость менеджер назовёт при первом звонке.</p>
    </div>
  </section>

  <section class="pe-sec pe-fears p-rv" data-rv="pe-fears" aria-labelledby="pe-f-h"><div class="pe-in">
    <h2 id="pe-f-h" class="p-h2">Чего опасаются перед внедрением</h2>
    <ol class="pe-chat">${PE_FEARS.map((f, i) => `<li class="pe-ms pe-ms${i}" style="--i:${i}"><div class="pe-b pe-bq"><span class="pe-who">Владелец</span><p>${esc(f[0])}</p></div><div class="pe-b pe-ba"><span class="pe-who">Инженер</span><p>${esc(f[1])}</p></div></li>`).join('')}</ol>
  </div></section>

  <section class="pe-sec pe-doc p-rv" data-rv="pe-doc" aria-labelledby="pe-d-h"><div class="pe-in pe-doc-in">
    <div class="pe-doc-t"><p class="p-eye">Итог разбора</p><h2 id="pe-d-h" class="p-h2">Что останется у вас на руках</h2>
      <p class="pe-doc-u">С документом можно идти к собственнику, на тендер или к своему подрядчику.</p></div>
    <div class="pe-stack" aria-label="Образец документа разбора">
      <span class="pe-sheet b2" aria-hidden="true"></span><span class="pe-sheet b1" aria-hidden="true"></span>
      <article class="pe-sheet top">
        <header><span class="pe-logo" aria-hidden="true">${typeof LOGO === 'string' ? LOGO : ''}</span><span>Хорда · разбор с инженером</span><span class="p-demo">образец</span></header>
        <h3>Разбор компании ${esc(co || 'Южный дом')}</h3>
        <p class="pe-sheet-m">Оглавление</p>
        <ol>${PE_DOC.map((d, i) => `<li style="--i:${i}"><span class="pe-sn">0${i + 1}</span><span class="pe-st"><b>${esc(d[0])}</b><span>${esc(d[1])}</span></span></li>`).join('')}</ol>
        <footer><span class="pe-ln" style="width:72%"></span><span class="pe-ln" style="width:54%"></span><span class="pe-ln" style="width:63%"></span></footer>
      </article>
    </div>
  </div></section>

  <section class="pe-sec pe-how p-rv" data-rv="pe-how" aria-labelledby="pe-s-h"><div class="pe-in">
    <h2 id="pe-s-h" class="p-h2">Как проходит разбор</h2>
    <ol class="p-line">${PE_STEPS.map((s, i) => `<li style="--i:${i}"><i>${i + 1}</i><b>${esc(s[0])}</b><span>${esc(s[1])}</span></li>`).join('')}</ol>
  </div></section>

  <section class="pe-form p-rv" id="eng-form" data-rv="pe-form" aria-labelledby="eg-4"><div class="pe-in pe-form-in">
    ${e.done ? `<div class="pe-done" role="status"><span class="pe-done-i" aria-hidden="true">${ICON.check}</span><h2 id="eg-4">Спасибо, ${esc(e.name.trim())}. Заявка у нас</h2>
      <p>В рабочей версии менеджер позвонит в ближайший рабочий день и договорится о встрече с инженером.</p>
      <button class="pbtn pbtn-w" data-a="peCases">Посмотреть проекты отрасли${P_ARR}</button>
      <p class="pe-proto">Заявка сохранена. В прототипе звонка не будет.</p></div>`
    : `<div class="pe-form-t"><h2 id="eg-4">Запишитесь на разбор</h2>
      <p>Разбор платный. Стоимость менеджер назовёт до встречи с инженером, заявка ни к чему не обязывает.</p></div>
    <form data-f="peEng" novalidate class="pe-card">
      ${peChip()}
      <div class="pe-ff"><label for="eng-company">Компания или сайт <span>необязательно</span></label><input id="eng-company" type="text" data-bind="eng.company" value="${esc(e.company)}" placeholder="Южный дом или yug-dom.ru" autocomplete="organization" maxlength="120"></div>
      <div class="pe-ff"><label for="eng-name">Имя</label><input id="eng-name" type="text" data-bind="eng.name" value="${esc(e.name)}" placeholder="Как к вам обращаться" autocomplete="given-name" maxlength="60"${e.err === 'name' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      <div class="pe-ff"><label for="eng-phone">Телефон</label><input id="eng-phone" type="tel" data-bind="eng.phone" value="${esc(e.phone)}" placeholder="+7" autocomplete="tel" inputmode="tel" maxlength="20"${e.err === 'phone' ? ' aria-invalid="true" aria-describedby="eng-err"' : ''}></div>
      ${e.err ? `<p class="pe-err" id="eng-err" role="alert">${e.err === 'name' ? 'Напишите, как к вам обращаться' : 'Проверьте номер: после +7 нужно 10 цифр'}</p>` : ''}
      <button class="pbtn pbtn-d pe-send" type="submit">Отправить заявку${P_ARR}</button>
      <p class="pe-proto">Это прототип: заявка сохранится, но менеджер не позвонит.</p>
    </form>`}
  </div></section>

  <section class="pe-next" aria-labelledby="pe-n-h"><div class="pe-in pe-next-in">
    <h2 id="pe-n-h">Не готовы к разбору? Посмотрите, что уже внедрили в вашей отрасли</h2>
    <button class="pbtn pbtn-d" data-a="${typeof A.n3cases === 'function' ? 'n3cases' : 'peCases'}">Смотреть кейсы отрасли${P_ARR}</button>
  </div></section>
  </div>`; };

A.peToForm = () => { pScroll('eng-form'); setTimeout(() => { const el = document.getElementById('eng-company'); if (el) el.focus({preventScroll:true}); }, pCalm ? 0 : 600); };
A.engForm = A.peToForm;
A.peCases = () => { const id = peSec(); if (typeof A.casesFor === 'function') return A.casesFor({id}); go('home', 'customer'); };
/* телефон: после +7 (или 8) десять цифр */
const pePhoneOk = p => { const d = p.replace(/\D/g, ''); return (d.length === 11 && /^[78]/.test(d)) || (d.length === 10 && !/^[78]/.test(p.trim())); };
F.peEng = () => { const e = S.eng;
  if (!e.name.trim()) { e.err = 'name'; render(); focusId('eng-name'); return; }
  if (!pePhoneOk(e.phone)) { e.err = 'phone'; render(); focusId('eng-phone'); return; }
  e.err = ''; e.done = true; render(); const h = document.getElementById('eg-4'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({preventScroll:true}); }
  pScroll('eng-form'); };
F.fxEng = F.peEng;
/* в поле телефона буквы не попадают: оставляем цифры, плюс, скобки, дефис и пробел */
document.addEventListener('input', e => { const t = e.target; if (t.id !== 'eng-phone') return;
  const v = t.value.replace(/[^\d+()\-\s]/g, ''); if (v !== t.value) { const p = t.selectionStart - (t.value.length - v.length); t.value = v; S.eng.phone = v; try { t.setSelectionRange(p, p); } catch (x) {} }
  if (S.eng.err) { S.eng.err = ''; const el = document.getElementById('eng-err'); if (el) el.remove(); t.removeAttribute('aria-invalid'); } });
document.addEventListener('input', e => { const t = e.target; if (t.id === 'eng-name' && S.eng.err) { S.eng.err = ''; const el = document.getElementById('eng-err'); if (el) el.remove(); t.removeAttribute('aria-invalid'); } });

/* ================= общее: шапка, появление блоков, живой фон ================= */
const P_TITLE = {pHome:'Хорда для исполнителей: брифы с бюджетом', engineer:'Хорда: разбор компании с инженером'};
renderNav = (orig => function () {
  orig();
  const top = document.getElementById('top'), v = S.view;
  document.body.classList.toggle('pe-on', v === 'engineer');
  document.body.classList.toggle('pf-on', v === 'pHome');
  if (v === 'engineer') { top.classList.add('pe-top'); const f = document.getElementById('foot'); if (f) { if (typeof xFoot === 'function') xFoot(); f.hidden = false; } }
  if (v !== 'pHome') return;
  top.className = 'top pf-top' + (window.scrollY > pfSolidAt() ? ' pf-solid' : '');
  top.innerHTML = `<div class="top-in pf-nav"><button class="brand" data-a="home" aria-label="Хорда, исполнителям, наверх">${LOGO}Хорда</button><span class="sp"></span>
    ${S.me ? `<button class="tlink hide-m" data-a="pInbox">Входящие</button>` : ''}<button class="tlink pf-biz" data-a="role" data-r="customer">Для бизнеса</button>
    <button class="pbtn pbtn-s" data-a="pSel">${S.sel ? 'Мой отбор' : 'Пройти отбор'}</button></div>`;
})(renderNav);
function pfSolidAt() { const h = document.querySelector('.pf-hero'); return h ? Math.max(40, h.offsetHeight - 120) : 40; }
window.addEventListener('scroll', () => { if (S.view !== 'pHome') return; const t = document.getElementById('top'); if (t) t.classList.toggle('pf-solid', window.scrollY > pfSolidAt()); }, {passive:true});

const P_SEEN = new Set();
let P_IO = null;
function pReveal() {
  const els = [...document.querySelectorAll('#app .p-rv')];
  if (!els.length) return;
  if (pCalm || typeof IntersectionObserver !== 'function') { els.forEach(el => el.classList.add('in')); return; }
  if (P_IO) P_IO.disconnect();
  P_IO = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); P_SEEN.add(x.target.dataset.rv); P_IO.unobserve(x.target); } }), {rootMargin:'0px 0px -8% 0px', threshold:0.08});
  els.forEach(el => { if (P_SEEN.has(el.dataset.rv)) el.classList.add('in', 'now'); else P_IO.observe(el); });
  peChatReveal();
}
/* FE9: сообщения переписки страхов всплывают по одной паре, каждая со своим наблюдателем, один раз */
const PE_MS_SEEN = new Set();
let PE_IO = null;
function peChatReveal() {
  const chat = document.querySelector('#app .pe-chat'); if (!chat) return;
  if (PE_IO) { PE_IO.disconnect(); PE_IO = null; }
  if (pCalm || typeof IntersectionObserver !== 'function') return;
  chat.classList.add('pe-anim');
  PE_IO = new IntersectionObserver(list => list.forEach(x => { if (!x.isIntersecting) return;
    x.target.classList.add('on'); PE_MS_SEEN.add(x.target.style.getPropertyValue('--i')); PE_IO.unobserve(x.target); }), {rootMargin:'0px 0px -12% 0px', threshold:0.35});
  chat.querySelectorAll('.pe-ms').forEach(li => { if (PE_MS_SEEN.has(li.style.getPropertyValue('--i'))) li.classList.add('on', 'now'); else PE_IO.observe(li); });
}
render = (orig => function (top) {
  orig(top);
  const v = S.view;
  if (P_TITLE[v]) document.title = P_TITLE[v];
  else if (Object.values(P_TITLE).includes(document.title)) document.title = 'Хорда: где ИИ сэкономит деньги вашему бизнесу';
  if (v === 'pHome' || v === 'engineer') { pReveal(); if (v === 'pHome') pfSync(); }
})(render);
/* живой фон откликается на курсор: светлое пятно плывёт за указателем */
document.addEventListener('pointermove', e => { if (pCalm || e.pointerType !== 'mouse') return; const g = e.target.closest && e.target.closest('.pf-hero,.pe-hero,.pf-end'); if (!g) return;
  const b = g.getBoundingClientRect(), el = g.querySelector('.p-glow'); if (!el) return;
  el.style.setProperty('--px', ((e.clientX - b.left) / b.width * 100).toFixed(1) + '%'); el.style.setProperty('--py', ((e.clientY - b.top) / b.height * 100).toFixed(1) + '%'); el.classList.add('hot'); }, {passive:true});
