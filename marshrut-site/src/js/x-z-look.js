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
     Одна семья: тёмная плитка своего глубокого цвета, белый знак тонкой линией, поле 48 на 48, знак занимает середину.
     Каждый знак идёт от названия команды. Команды демонстрационные, знаки свои, не чужие бренды */
  const O = ' fill="#fff" stroke="none"';
  const MARK = {
    /* Полдень: солнце в верхней точке своего круга */
    'p-polden':   ['#84560F', '<circle cx="24" cy="24.5" r="11"/><circle cx="24" cy="13.5" r="4.2" fill="#fff" style="stroke:var(--mb)" stroke-width="2.2"/>'],
    /* Третий причал: настил на трёх сваях, он же римская тройка */
    'p-prichal':  ['#17365C', '<path d="M12 14.5h24M16 21v14.5M24 21v14.5M32 21v14.5"/>'],
    /* Сигнал-Юг: сигнал расходится вниз, на юг */
    'p-signal':   ['#4B2C7A', `<circle cx="24" cy="17" r="3"${O}/><path d="M18.34 22.66A8 8 0 0 0 29.66 22.66M13.39 27.61A15 15 0 0 0 34.61 27.61"/>`],
    /* Белая акация: перистый лист */
    'p-akatsiya': ['#4C5820', '<g transform="translate(-1.4 .8)"><path d="M14.5 35.6L32.6 13.5" stroke-width="2.1"/><path d="M21.74 30.56L26.59 32.2M18.02 27.52L15.45 23.08M26.24 25.06L31.09 26.7M22.52 22.02L19.95 17.58M30.74 19.56L35.59 21.2M27.02 16.52L24.45 12.08" stroke-width="3.5"/></g>'],
    /* Малый маяк: башня и луч */
    'p-mayak':    ['#8A2331', `<g transform="translate(-2.2 0)"><path d="M20.5 36L22 19.5h4L27.5 36z"${O}/><path d="M21.2 13.6h5.6v3.9h-5.6zM20.2 13.6h7.6L24 9.8z"${O}/><path d="M16.5 36h15"/><path d="M30 14.3l7-2.4M30 16.9l7 2.4" stroke-width="2.1" stroke-opacity=".72"/></g>`],
    /* Степной ветер: потоки ветра с завитком */
    'p-step':     ['#7A4526', '<path d="M12 20h14.5a3.8 3.8 0 1 0-3.8-3.8M12 26.5h20.5a3.8 3.8 0 1 1-3.8 3.8M12 33h9.5"/>'],
    /* Ровный счёт: знак равенства */
    'p-uchet':    ['#2A3A9B', '<path d="M13.5 20h21M13.5 28h21" stroke-width="3.1"/>'],
    /* Цех данных: цех с пилой крыши, внутри ячейки данных */
    'p-zavod':    ['#2F3742', `<path d="M12 33.5V21.5l8-5.5v5.5l8-5.5v5.5l8-5.5v17.5z" stroke-width="2.4"/><path d="M16.4 26.2h3.2v3.2h-3.2zM22.4 26.2h3.2v3.2h-3.2zM28.4 26.2h3.2v3.2h-3.2z"${O}/>`],
    /* Агросигнал: росток */
    'p-pole':     ['#1F5A32', `<path d="M24 36V21"/><path d="M24 27.5C17.5 27.5 14.5 24 14.5 19C20.5 19 24 22 24 27.5z" fill="#fff" fill-opacity=".58" stroke="none"/><path d="M24 22.5C24 17 27.5 14 33.5 14C33.5 19.5 30 22.5 24 22.5z"${O}/>`],
    /* Чистый контур: рамка наведения и точка */
    'p-kontur':   ['#0F5C60', `<path d="M13 20v-4.5a2.5 2.5 0 0 1 2.5-2.5H20M28 13h4.5a2.5 2.5 0 0 1 2.5 2.5V20M35 28v4.5a2.5 2.5 0 0 1-2.5 2.5H28M20 35h-4.5a2.5 2.5 0 0 1-2.5-2.5V28"/><circle cx="24" cy="24" r="3.6"${O}/>`],
    /* Высота: отметка уровня и подъём */
    'p-vysota':   ['#7B2A5C', '<path d="M17 13h14M14 26.5l10-9 10 9M14 35l10-9 10 9"/>']
  };
  /* команда не из списка: тёмная плитка с первыми буквами названия */
  function letters(p) {
    let name = String((p && p.name) || '');
    try { if (typeof gName === 'function') name = gName(p).short || name; } catch (e) {}
    const w = name.split(/[\s-]+/).filter(Boolean);
    return ((w[0] || '').charAt(0) + (w[1] || '').charAt(0)).toUpperCase().replace(/[<>&"']/g, '');
  }
  function mark(p, size) {
    const m = MARK[p.id], body = m ? m[1] : `<text x="24" y="24.5" text-anchor="middle" dominant-baseline="central" font-family="var(--display)" font-weight="700" font-size="17" fill="#fff" stroke="none">${letters(p)}</text>`;
    return `<span class="gmk xz-mk" style="--mc:#fff;--mb:${m ? m[0] : '#2F3742'};--ms:${size || 60}px" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg></span>`;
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
