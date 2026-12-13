/* ---------- плавность: помощник к x-z-smooth.css ----------
   Пока страница едет, на <html> стоит класс xz-scroll: плашки кейсов не ловят курсор, поэтому под курсором
   не запускается раскрытие каждой проезжающей плашки. Через 120 мс после остановки класс снимается.
   Нажатие, пришедшее в эти 120 мс, не теряется: оно передаётся плашке под курсором.
   Живым пятнам тёмных блоков, которых нет на экране, ставится класс xz-off: их анимация стоит на паузе.
   Файлы сайта не тронуты. */
(function () {
  const hook = (name, set) => { try { set(); } catch (e) { console.error('[x-z-smooth] ' + name, e); } };
  hook('scroll', () => {
    if (!window.matchMedia || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const root = document.documentElement, HOLD = 120;
    let last = 0, timer = 0, armed = false, px = 0, py = 0;
    const check = () => {
      const left = HOLD - (performance.now() - last);
      if (left <= 0) { timer = 0; root.classList.remove('xz-scroll'); } else timer = setTimeout(check, left + 4);
    };
    window.addEventListener('scroll', () => {
      last = performance.now();
      if (!timer) { root.classList.add('xz-scroll'); timer = setTimeout(check, HOLD + 4); }
    }, {passive: true, capture: true});
    /* нажали, пока страница ещё ехала: возвращаем плашкам курсор и запоминаем точку */
    document.addEventListener('pointerdown', e => {
      armed = root.classList.contains('xz-scroll'); if (!armed) return;
      px = e.clientX; py = e.clientY; root.classList.remove('xz-scroll');
    }, true);
    document.addEventListener('click', e => {
      if (!armed) return; armed = false;
      if (!e.isTrusted || (e.target.closest && e.target.closest('.xt')) || Math.hypot(e.clientX - px, e.clientY - py) > 8) return;
      root.classList.remove('xz-scroll');
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el && el.closest && el.closest('.xt')) el.click();
    }, true);
  });
  hook('pause', () => {
    if (!window.IntersectionObserver || !window.MutationObserver) return;
    const SEL = '.xh-bg,.xs-fbg,.p-glow';
    const io = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('xz-off', !e.isIntersecting)), {rootMargin: '160px 0px'});
    let known = new Set(), queued = false;
    /* экраны перерисовываются целиком: список блоков с пятнами сверяем после каждой перерисовки, не чаще раза в 200 мс */
    const scan = () => {
      queued = false; const now = new Set(document.querySelectorAll(SEL));
      known.forEach(el => { if (!now.has(el)) io.unobserve(el); });
      now.forEach(el => { if (!known.has(el)) io.observe(el); });
      known = now;
    };
    const start = () => {
      new MutationObserver(() => { if (!queued) { queued = true; setTimeout(scan, 200); } }).observe(document.body, {childList: true, subtree: true});
      scan();
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  });
})();
