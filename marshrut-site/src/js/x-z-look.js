/* ---------- вид: значок сайта во вкладке и знаки команд ----------
   Наш файл, как x-z-api.js: файлы вёрстки не трогает, подменяет только отрисовку знака команды (gMark из x-g-offers.js).
   Значок: файлы лежат в static/ (favicon.ico, favicon.svg, apple-touch-icon.png), их кладёт deploy.sh рядом со страницей.
   Сбой здесь не роняет страницу: остаются прежние знаки. */
(function () {
  'use strict';
  const hook = (name, set) => { try { set(); } catch (e) { try { console.error('x-z-look: ' + name + ' не поставлено', e); } catch (x) {} } };

  /* ---------- 1. значок сайта ----------
     Знак из шапки (LOGO в app.js) с линиями потолще, чтобы читался в 16 px. SVG вшит в ссылку и работает даже без сервера,
     ico и значок для айфона берутся с сервера. Браузер и сам спрашивает /favicon.ico, ссылки нужны для SVG и айфона */
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" rx="8" fill="#2F4BFF"/><circle cx="14" cy="14" r="8.5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/><path d="M6 16.9L19.5 7.5" stroke="#FFC83A" stroke-width="2.8" stroke-linecap="round"/><circle cx="6" cy="16.9" r="2.7" fill="#fff"/><circle cx="19.5" cy="7.5" r="2.7" fill="#fff"/></svg>';
  hook('значок сайта', () => {
    const head = document.head; if (!head || head.querySelector('link[rel~="icon"]')) return;
    const web = location.protocol === 'http:' || location.protocol === 'https:';
    const link = (rel, href, attrs) => { const l = document.createElement('link'); l.rel = rel; l.href = href; Object.keys(attrs || {}).forEach(k => l.setAttribute(k, attrs[k])); head.appendChild(l); };
    if (web) link('icon', '/favicon.ico', {sizes:'48x48'});
    link('icon', 'data:image/svg+xml,' + encodeURIComponent(ICON), {type:'image/svg+xml'});
    if (web) link('apple-touch-icon', '/apple-touch-icon.png');
    if (!head.querySelector('meta[name="theme-color"]')) { const m = document.createElement('meta'); m.name = 'theme-color'; m.content = '#FFFFFF'; head.appendChild(m); } /* цвет полосы браузера на телефоне: как фон страницы */
  });

  /* ---------- 2. знаки команд ----------
     Знаки разных компаний, а не набор иконок: у каждой команды свой носитель и свой приём.
     Носитель: sq тёмный квадрат, ci тёмный круг, lt светлая плашка с тонкой рамкой и знаком в цвет. Блика нет.
     Приём: простая фигура от названия либо монограмма из букв названия плотным гротеском сайта.
     Поле 48 на 48, знак стоит по центру, линии от 3 единиц: читается и в 24 px. Команды демонстрационные, знаки свои */
  const F = ' fill="currentColor" stroke="none"';
  const mono = (t, size, y, extra) => `<text x="24" y="${y}" text-anchor="middle" font-size="${size}"${F}${extra || ''}>${t}</text>`;
  const MARK = {
    /* Полдень: день, разделённый пополам */
    'p-polden':   {k:'sq', b:'#84560F', s:`<circle cx="24" cy="24" r="12.5"${F}/><path d="M24 9v30" style="stroke:var(--mb)" stroke-width="3.4" stroke-linecap="butt"/>`},
    /* Третий причал: настил на трёх сваях, он же римская тройка */
    'p-prichal':  {k:'sq', b:'#17365C', s:'<path d="M12 13.5h24M16 20.5v14M24 20.5v14M32 20.5v14" stroke-width="3"/>'},
    /* Сигнал-Юг: монограмма из двух слов названия */
    'p-signal':   {k:'sq', b:'#4B2C7A', s:mono('СЮ', 18.5, 30.6, ' style="letter-spacing:-.02em"')},
    /* Белая акация: монограмма в цвет на белой плашке */
    'p-akatsiya': {k:'lt', b:'#F5F6EC', c:'#46521C', l:'rgba(70,82,28,.32)', s:mono('БА', 20, 31.1, ' style="letter-spacing:-.01em"')},
    /* Малый маяк: буква М и огонь над ней */
    'p-mayak':    {k:'ci', b:'#8A2331', s:`<circle cx="24" cy="12.9" r="3.1"${F}/>${mono('М', 23, 36.2)}`},
    /* Степной ветер: трава, которую клонит ветром */
    'p-step':     {k:'lt', b:'#F8F1E8', c:'#8A4B25', l:'rgba(138,75,37,.34)', s:'<path d="M13.5 34l7-20M22 34l5.6-16M30.5 34l4.2-12" stroke-width="4.2"/>'},
    /* Ровный счёт: знак равенства */
    'p-uchet':    {k:'ci', b:'#2A3A9B', s:'<path d="M14.5 19.5h19M14.5 28.5h19" stroke-width="4"/>'},
    /* Цех данных: пила цеховой крыши, она же пилообразный сигнал */
    'p-zavod':    {k:'sq', b:'#2F3742', s:'<path d="M11 31.5V17.5l8.7 8.6v-8.6l8.7 8.6v-8.6l8.6 8.6" stroke-width="3.6" stroke-linejoin="miter"/>'},
    /* Агросигнал: два листа от одного корня */
    'p-pole':     {k:'ci', b:'#1F5A32', s:`<path d="M23.4 35C15.6 33.4 12.2 26.2 13.2 17.6C20.6 19.6 24 26.2 23.4 35z"${F}/><path d="M25.4 35C24.8 25 28.6 16.6 35.4 13.4C37 22.6 33.2 31.8 25.4 35z"${F}/>`},
    /* Чистый контур: два угла рамки, между ними чистое поле */
    'p-kontur':   {k:'sq', b:'#0F5C60', s:'<path d="M13.5 24V13.5H24M34.5 24v10.5H24" stroke-width="4.2" stroke-linecap="butt" stroke-linejoin="miter"/>'},
    /* Высота: острая вершина */
    'p-vysota':   {k:'sq', b:'#7B2A5C', s:'<path d="M14.5 35L24 13.5L33.5 35" stroke-width="5" stroke-linecap="butt" stroke-linejoin="miter"/>'},
  };
  /* команда не из списка: тёмная плитка с первыми буквами названия */
  function letters(p) {
    let name = String((p && p.name) || '');
    try { if (typeof gName === 'function') name = gName(p).short || name; } catch (e) {}
    const w = name.split(/[\s-]+/).filter(Boolean);
    return ((w[0] || '').charAt(0) + (w[1] || '').charAt(0)).toUpperCase().replace(/[<>&"']/g, '');
  }
  function mark(p, size) {
    const m = MARK[p.id] || {k:'sq', b:'#2F3742', s:mono(letters(p), 18.5, 30.6)};
    return `<span class="gmk xz-mk xz-${m.k}" style="--mc:${m.c || '#fff'};--mb:${m.b};--ml:${m.l || 'transparent'};--ms:${size || 60}px" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${m.s}</svg></span>`;
  }
  /* gMark зовут строка команды, страница компании, панель и окно запроса цены (x-g-offers.js) и кабинет исполнителя (x-perf.js) */
  hook('gMark', () => { if (typeof gMark !== 'function') return;
    const orig = gMark;
    gMark = function (p, size) {
      try { if (p && typeof p.id === 'string') return mark(p, size); } catch (e) {}
      return orig.apply(this, arguments);
    };
  });
})();
