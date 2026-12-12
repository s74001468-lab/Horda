/* ---------- Хорда, версия 13, FE4: картины обложек кейсов ----------
   Договор: /home/claude/work/agents/scenes-contract.md. Сцена рисует SVG на поле 800 на 600, небо и нижнее затемнение рисует движок.

   Реестр и вызов:
     SCN.имя = function (c) { return '<g>...</g>'; }      сцена; c = {r, P, u, v, W, H}
     sceneSvg(x, o)                                       строка <svg class="sc">; x = кейс {id, sector}; o.cls добавочный класс
     scOf(x)                                              {s, v, pal} по таблице SCENE_OF или запасная сцена по отрасли
     SCPAL                                                палитры: dusk, dawn, day, night, snow, sea, golden, overcast

   Общие помощники (ими пользуется и x-c-scenes2.js):
     scN(v)                              округление до десятых для разметки
     scR(x, y, w, h)                     прямоугольник как кусок пути d
     scMix(a, b, t)                      смесь двух цветов #rrggbb, t от 0 до 1
     scGrad(c, stops, dir)               линейный градиент в <defs>; stops [[смещение, цвет, непрозрачность]], dir 'v' сверху вниз или 'h' слева направо; возвращает [id, defs]
     scRidgePts(c, o)                    точки волнистой гряды по зерну; o = {y, amp, step, x0, x1, smooth, sharp}
     scRidge(c, o)                       гряда залитым путём до низа поля; o как выше плюс fill, op, base
     scHaze(c, y, h, color)              полоса дымки: прозрачно, цвет, прозрачно
     scSun(c, x, y, r, color, glow)      диск светила со свечением через радиальный градиент; glow во сколько раз свечение шире диска
     scWindows(c, o)                     сетка окон: o = {x, y, cols, rows, w, h, gx, gy, frac, lit, dim, op}; горит доля frac
     scReflect(c, o)                     отражение в воде полосками: o = {x0, x1, y0, y1, color, n, op, w}
     scSpruce(c, pts, h, color)          ели вдоль точек [[x, y], ...] одним путём, h высота
     scCrowns(c, pts, r, color)          круглые кроны деревьев одним путём
     scTruss(x1, y1, x2, y2, w, n)       ферма: два пояса и раскосы, кусок пути d для обводки
*/
const SCN = {};
let SCN_N = 0;
const SCPAL = {
  dusk:{sky:['#1E2648', '#4D4470', '#B9707A', '#F0B183'], sun:'#FFE2B0', far:'#8C7894', mid:'#574B6E', near:'#2E2843', ink:'#17142A', lit:'#FFC56E', acc:'#FF8A5B', fog:'rgba(244,176,150,.38)'},
  dawn:{sky:['#7E9AC4', '#B9B8D3', '#EDC8BC', '#FBE4CB'], sun:'#FFF3DA', far:'#A9AAC2', mid:'#7A7C9B', near:'#474A66', ink:'#262840', lit:'#FFD38D', acc:'#E48E6E', fog:'rgba(252,228,214,.5)'},
  day:{sky:['#4F86C2', '#82AFD9', '#BCD6EA', '#E8EFF2'], sun:'#FFFDF0', far:'#A6BBCC', mid:'#6D879D', near:'#3A4F62', ink:'#1C2936', lit:'#FFE3A6', acc:'#D6A23C', fog:'rgba(236,243,247,.55)'},
  night:{sky:['#050A1C', '#0D1A3C', '#1C3263', '#3A4E7E'], sun:'#E6ECFB', far:'#22345B', mid:'#152345', near:'#0B152F', ink:'#050B1B', lit:'#FFC25E', acc:'#FF6A48', fog:'rgba(84,112,172,.28)'},
  snow:{sky:['#222C4C', '#46567E', '#8D9ABB', '#CBD1E2'], sun:'#F6E7D3', far:'#9DA8C4', mid:'#6B7798', near:'#384261', ink:'#1A2036', lit:'#FFC873', acc:'#EEF2FA', fog:'rgba(218,224,242,.42)'},
  sea:{sky:['#6E9CC2', '#A3C2DA', '#D7E2E6', '#F3E8D6'], sun:'#FFF5DE', far:'#9DB2C3', mid:'#5D7B92', near:'#2E4558', ink:'#172735', lit:'#FFD690', acc:'#C9674A', fog:'rgba(232,239,241,.55)'},
  golden:{sky:['#56739E', '#BC9E82', '#EFC07E', '#FDE2A6'], sun:'#FFF2C4', far:'#BBA383', mid:'#8A6F4C', near:'#4C3A25', ink:'#2A1F13', lit:'#FFE2A2', acc:'#DFA53B', fog:'rgba(255,222,165,.38)'},
  overcast:{sky:['#545B67', '#7D838D', '#A8ABAF', '#CAC7C0'], sun:'#F4EBD9', far:'#8E9297', mid:'#62676F', near:'#3A3E46', ink:'#1D2026', lit:'#FFB45E', acc:'#E0662F', fog:'rgba(204,201,195,.48)'}
};
/* кейс -> сцена, вариант, палитра */
const SCENE_OF = {
  'agro-1':{s:'field', v:'tractor', pal:'dawn'}, 'agro-2':{s:'field', v:'plots', pal:'day'}, 'agro-3':{s:'field', v:'combine', pal:'golden'},
  'agro-4':{s:'farm', v:'', pal:'dawn'}, 'agro-5':{s:'greenhouse', v:'', pal:'day'},
  'construction-1':{s:'towers', v:'new', pal:'golden'}, 'construction-2':{s:'towers', v:'cranes', pal:'dusk'}, 'construction-3':{s:'towers', v:'cranes2', pal:'day'},
  'construction-4':{s:'north', v:'', pal:'snow'}, 'construction-5':{s:'towers', v:'yard', pal:'dawn'},
  'tourism-1':{s:'mountains', v:'ski', pal:'day'}, 'tourism-2':{s:'street', v:'pizza', pal:'dusk'}, 'tourism-3':{s:'hotel', v:'city', pal:'night'},
  'tourism-4':{s:'street', v:'lanterns', pal:'dusk'}, 'tourism-5':{s:'hotel', v:'sea', pal:'sea'},
  'logistics-1':{s:'port', v:'', pal:'sea'}, 'logistics-2':{s:'road', v:'trucks', pal:'golden'}, 'logistics-3':{s:'road', v:'bus', pal:'snow'},
  'logistics-4':{s:'warehouse', v:'racks', pal:'overcast'}, 'logistics-5':{s:'warehouse', v:'dock', pal:'dusk'},
  'industry-1':{s:'sea', v:'', pal:'dawn'}, 'industry-2':{s:'plant', v:'tanks', pal:'day'}, 'industry-3':{s:'vineyard', v:'', pal:'golden'},
  'industry-4':{s:'plant', v:'cement', pal:'golden'}, 'industry-5':{s:'plant', v:'steel', pal:'night'},
  'medicine-1':{s:'clinic', v:'', pal:'day'}, 'medicine-2':{s:'clinic', v:'campus', pal:'day'}, 'medicine-3':{s:'clinic', v:'evening', pal:'dusk'},
  'medicine-4':{s:'clinic', v:'glass', pal:'dawn'}, 'medicine-5':{s:'clinic', v:'campus2', pal:'snow'},
  'it-1':{s:'city', v:'bank', pal:'dusk'}, 'it-2':{s:'city', v:'pylons', pal:'golden'}, 'it-3':{s:'city', v:'roofs', pal:'dawn'},
  'it-4':{s:'city', v:'evening', pal:'night'}, 'it-5':{s:'city', v:'office', pal:'day'},
  'trade-1':{s:'aisle', v:'', pal:'day'}, 'trade-2':{s:'aisle', v:'wide', pal:'dawn'}, 'trade-3':{s:'warehouse', v:'store', pal:'day'},
  'trade-4':{s:'street', v:'shop', pal:'dusk'}, 'trade-5':{s:'street', v:'cars', pal:'dusk'}
};
/* запасная сцена по отрасли: у демонстрационных проектов и пока сцены второго файла нет */
const SCFALL = {agro:['field', 'tractor', 'dawn'], construction:['towers', 'new', 'golden'], tourism:['mountains', 'ski', 'day'], logistics:['port', '', 'sea'],
  industry:['plant', 'tanks', 'day'], medicine:['clinic', '', 'dawn'], it:['city', 'office', 'day'], trade:['aisle', '', 'day']};
const SCPALS = Object.keys(SCPAL);
/* пока сцены второго файла нет: ближайшая своя по смыслу */
const SCALT = {farm:['field', 'plots'], greenhouse:['field', 'plots'], vineyard:['field', 'plots'], north:['towers', 'yard'], street:['city', 'evening'],
  hotel:['city', 'office'], road:['city', 'pylons'], warehouse:['plant', 'tanks'], sea:['port', '']};

function scRng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
  let a = h >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const scN = v => Math.round(v * 10) / 10;
const scR = (x, y, w, h) => `M${scN(x)} ${scN(y)}h${scN(w)}v${scN(h)}h${scN(-w)}z`;
const scHex = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
function scMix(a, b, t) { const A = scHex(a), B = scHex(b); return '#' + A.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i] - v) * t))).toString(16).padStart(2, '0')).join(''); }
function scGrad(c, stops, dir) {
  const id = c.u + 'g' + (c.k = (c.k || 0) + 1), h = dir === 'h';
  return [id, `<linearGradient id="${id}" x1="0" y1="0" x2="${h ? 1 : 0}" y2="${h ? 0 : 1}">${stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] != null && s[2] !== 1 ? ` stop-opacity="${s[2]}"` : ''}/>`).join('')}</linearGradient>`];
}
function scRidgePts(c, o) {
  const st = o.step || 24, x0 = o.x0 == null ? -40 : o.x0, x1 = o.x1 == null ? 840 : o.x1, n = Math.max(2, Math.ceil((x1 - x0) / st));
  let ys = []; for (let i = 0; i <= n; i++) ys.push(c.r());
  for (let p = 0; p < (o.smooth == null ? 2 : o.smooth); p++) ys = ys.map((v, i) => ((ys[i - 1] == null ? v : ys[i - 1]) + v * 2 + (ys[i + 1] == null ? v : ys[i + 1])) / 4);
  const mn = Math.min(...ys), mx = Math.max(...ys);
  return ys.map((v, i) => [x0 + i * (x1 - x0) / n, o.y - ((v - mn) / (mx - mn || 1) - .5) * 2 * o.amp]);
}
function scLine(pts, sharp) {
  if (sharp) return pts.map((p, i) => (i ? 'L' : 'M') + scN(p[0]) + ' ' + scN(p[1])).join('');
  let d = `M${scN(pts[0][0])} ${scN(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; d += `Q${scN(pts[i][0])} ${scN(pts[i][1])} ${scN(m[0])} ${scN(m[1])}`; }
  const l = pts[pts.length - 1]; return d + `L${scN(l[0])} ${scN(l[1])}`;
}
function scRidge(c, o) {
  const pts = o.pts || scRidgePts(c, o), base = o.base || 600;
  const d = scLine(pts, o.sharp) + `L${scN(pts[pts.length - 1][0])} ${base}L${scN(pts[0][0])} ${base}z`;
  return `<path d="${d}" fill="${o.fill}"${o.op ? ` opacity="${o.op}"` : ''}/>`;
}
function scHaze(c, y, h, color) {
  const [id, df] = scGrad(c, [[0, color, 0], [.5, color, 1], [1, color, 0]]);
  return `<defs>${df}</defs><rect x="-40" y="${scN(y)}" width="880" height="${scN(h)}" fill="url(#${id})"/>`;
}
function scSun(c, x, y, r, color, glow) {
  const id = c.u + 's' + (c.k = (c.k || 0) + 1), g = glow || 5;
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".22" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`
    + `<circle cx="${scN(x)}" cy="${scN(y)}" r="${scN(r * g)}" fill="url(#${id})"/><circle cx="${scN(x)}" cy="${scN(y)}" r="${scN(r)}" fill="${color}"/>`;
}
function scWindows(c, o) {
  let lit = '', dim = '';
  for (let j = 0; j < o.rows; j++) for (let i = 0; i < o.cols; i++) {
    const x = o.x + i * (o.w + o.gx), y = o.y + j * (o.h + o.gy);
    if (c.r() < (o.frac == null ? .4 : o.frac)) lit += scR(x, y, o.w, o.h); else if (o.dim) dim += scR(x, y, o.w, o.h);
  }
  return (dim ? `<path d="${dim}" fill="${o.dim}"/>` : '') + (lit ? `<path d="${lit}" fill="${o.lit}"${o.op ? ` opacity="${o.op}"` : ''}/>` : '');
}
function scReflect(c, o) {
  let d = ''; const n = o.n || 14;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = o.y0 + (o.y1 - o.y0) * Math.pow(t, 1.25), w = (o.w || 40) * (1 - t * .5) * (.4 + c.r() * .9), x = o.x0 + c.r() * Math.max(0, o.x1 - o.x0 - w);
    d += scR(x, y, w, 1.2 + t * 2.4);
  }
  return `<path d="${d}" fill="${o.color}" opacity="${o.op == null ? .5 : o.op}"/>`;
}
function scSpruce(c, pts, h, color) {
  let d = '';
  pts.forEach(([x, y]) => { const hh = h * (.7 + c.r() * .6), w = hh * .26;
    d += `M${scN(x - w)} ${scN(y)}L${scN(x)} ${scN(y - hh)}L${scN(x + w)} ${scN(y)}z`;
    d += `M${scN(x - w * .8)} ${scN(y - hh * .32)}L${scN(x)} ${scN(y - hh * 1.02)}L${scN(x + w * .8)} ${scN(y - hh * .32)}z`; });
  return `<path d="${d}" fill="${color}"/>`;
}
function scCrowns(c, pts, r, color) {
  let d = '';
  pts.forEach(([x, y]) => { const R = r * (.75 + c.r() * .5);
    [[0, -R * .9, R], [-R * .6, -R * .45, R * .72], [R * .62, -R * .5, R * .7]].forEach(([dx, dy, rr]) => { d += `M${scN(x + dx - rr)} ${scN(y + dy)}a${scN(rr)} ${scN(rr)} 0 1 0 ${scN(rr * 2)} 0a${scN(rr)} ${scN(rr)} 0 1 0 ${scN(-rr * 2)} 0`; }); });
  return `<path d="${d}" fill="${color}"/>`;
}
function scTruss(x1, y1, x2, y2, w, n) {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L * w / 2, ny = (x2 - x1) / L * w / 2;
  let d = `M${scN(x1 + nx)} ${scN(y1 + ny)}L${scN(x2 + nx)} ${scN(y2 + ny)}M${scN(x1 - nx)} ${scN(y1 - ny)}L${scN(x2 - nx)} ${scN(y2 - ny)}`;
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, s = i % 2 ? 1 : -1;
    d += `M${scN(x1 + (x2 - x1) * a + nx * s)} ${scN(y1 + (y2 - y1) * a + ny * s)}L${scN(x1 + (x2 - x1) * b - nx * s)} ${scN(y1 + (y2 - y1) * b - ny * s)}`; }
  return d;
}
/* земля: градиент от светлого у горизонта к тёмному внизу */
function scGround(c, y, top, bot, mid) {
  const [id, df] = scGrad(c, mid ? [[0, top], [.35, mid], [1, bot]] : [[0, top], [1, bot]]);
  return `<defs>${df}</defs><rect x="-40" y="${scN(y)}" width="880" height="${scN(620 - y)}" fill="url(#${id})"/>`;
}
/* вода: градиент и блики от светила */
function scWater(c, y, top, bot, sx, sun) {
  const [id, df] = scGrad(c, [[0, top], [1, bot]]);
  let s = `<defs>${df}</defs><rect x="-40" y="${scN(y)}" width="880" height="${scN(620 - y)}" fill="url(#${id})"/>`;
  if (sun) s += scReflect(c, {x0:sx - 70, x1:sx + 70, y0:y + 2, y1:600, color:sun, n:20, op:.5, w:70});
  return s;
}

/* ---------- поле ---------- */
SCN.field = function (c) {
  const P = c.P, v = c.v, r = c.r, hz = v === 'plots' ? 312 : v === 'combine' ? 336 : 326;
  let s = '';
  const sx = v === 'combine' ? 250 : v === 'plots' ? 610 : 560;
  s += scSun(c, sx, hz - (v === 'plots' ? 170 : 34), v === 'plots' ? 20 : 30, P.sun, v === 'plots' ? 7 : 6);
  s += scRidge(c, {y:hz - 14, amp:10, step:60, fill:scMix(P.far, P.sky[3], .45)});
  s += scHaze(c, hz - 40, 60, P.fog);
  const belt = scRidgePts(c, {y:hz - 6, amp:5, step:9, smooth:1});
  s += scRidge(c, {pts:belt, fill:scMix(P.far, P.mid, .5)});
  if (v === 'plots') {
    /* участки разного цвета в перспективе, лесополосы по межам */
    const cols = ['#7E9A4E', '#A9B467', '#5F7F3E', '#C4B56E', '#8FA65A', '#6E8C45', '#B8A95E'].map(k => scMix(k, P.sky[3], .12));
    const rows = [hz, hz + 16, hz + 40, hz + 76, hz + 130, hz + 210, 640], vx = 420;
    const X = (k, y) => vx + (k * 120) * ((y - hz + 30) / 60);
    for (let j = 0; j < rows.length - 1; j++) for (let k = -6; k <= 5; k++) {
      const y0 = rows[j], y1 = rows[j + 1], off = (j % 2) * .45, a = k + off, b = k + 1 + off;
      const col = scMix(cols[Math.floor(r() * cols.length)], P.near, j * .05);
      s += `<path d="M${scN(X(a, y0))} ${y0}L${scN(X(b, y0))} ${y0}L${scN(X(b, y1))} ${y1}L${scN(X(a, y1))} ${y1}z" fill="${col}"/>`;
    }
    let st = ''; for (let j = 2; j < rows.length - 1; j++) for (let k = -6; k <= 5; k++) { const y0 = rows[j], y1 = rows[j + 1], off = (j % 2) * .45; for (let q = 1; q < 4; q++) { const a = k + off + q / 4; st += `M${scN(X(a, y0))} ${y0}L${scN(X(a, y1))} ${y1}`; } }
    s += `<path d="${st}" stroke="${P.near}" stroke-opacity=".18" stroke-width="1.2" fill="none"/>`;
    [2, 3, 4].forEach(j => { const y = rows[j]; const pts = []; for (let x = -40; x < 840; x += 7 + j * 2) pts.push([x, y + 1]); s += scCrowns(c, pts, 2.6 + j * 1.6, scMix(P.near, '#20301a', .35)); });
    /* хутор на дальней меже */
    s += `<path d="${scR(470, hz + 3, 26, 9)}M468 ${hz + 3}l15 -7l15 7z${scR(505, hz + 1, 14, 11)}M520 ${hz + 12}v-34h4v34z" fill="${scMix(P.mid, P.far, .3)}"/>`;
    s += scHaze(c, hz - 6, 30, P.fog);
    return s;
  }
  /* пашня или хлеб: полосы к точке схода */
  const crop = v === 'combine' ? ['#E7C27A', '#B98A3F', '#6B4C22'] : ['#B8A486', '#8A6E55', '#4A3A2E'];
  s += scGround(c, hz, scMix(crop[0], P.sky[3], .35), scMix(crop[2], P.ink, .2), crop[1]);
  const vx = v === 'combine' ? 520 : 300; let d = '';
  for (let i = -30; i < 30; i += 2) { const a = vx + i * 22, b = vx + (i + 1) * 22; d += `M${vx + i * 1.2} ${hz}L${scN(vx + (a - vx) * 14)} 640L${scN(vx + (b - vx) * 14)} 640L${vx + (i + 1) * 1.2} ${hz}z`; }
  s += `<path d="${d}" fill="${P.ink}" opacity="${v === 'combine' ? .09 : .14}"/>`;
  if (v === 'combine') {
    /* убранная полоса и стена хлеба впереди */
    s += `<path d="M-40 ${hz + 70}C200 ${hz + 60} 420 ${hz + 50} 840 ${hz + 46}V640H-40z" fill="${scMix('#C89A4C', P.near, .25)}"/>`;
    let st = ''; for (let i = 0; i < 120; i++) { const x = -20 + i * 7 + r() * 4, y = hz + 92 + r() * 6; st += `M${scN(x)} 640L${scN(x + (r() - .5) * 6)} ${scN(y)}`; }
    s += `<path d="${st}" stroke="${scMix('#F2D08A', P.lit, .3)}" stroke-width="2" opacity=".55" fill="none"/>`;
    s += `<path d="M-40 ${hz + 98}C200 ${hz + 92} 500 ${hz + 96} 840 ${hz + 90}V640H-40z" fill="${scMix('#9A7234', P.ink, .2)}" opacity=".85"/>`;
    /* комбайн */
    const x = 360, y = hz + 66, k = P.ink, g = scMix(P.lit, '#fff', .2);
    s += scHaze(c, y - 70, 70, 'rgba(255,214,150,.5)');
    s += `<g fill="${k}"><path d="M${x - 40} ${y - 18}h170v-58q0 -12 -12 -12h-110l-18 -24h-30z"/>`
      + `<path d="M${x + 6} ${y - 112}h52v34h-58z" fill="${scMix(k, P.sky[2], .25)}"/><path d="M${x + 10} ${y - 108}h44v24h-48z" fill="${g}" opacity=".55"/>`
      + `<path d="M${x - 118} ${y - 30}h96v16h-96z"/><path d="M${x - 124} ${y - 40}h108v6h-108z" opacity=".8"/>`
      + `<path d="M${x + 60} ${y - 118}l120 -40l4 8l-118 42z"/>`
      + `<circle cx="${x + 20}" cy="${y - 10}" r="26"/><circle cx="${x + 112}" cy="${y - 4}" r="16"/></g>`
      + `<circle cx="${x + 20}" cy="${y - 10}" r="10" fill="${scMix(k, P.mid, .4)}"/><circle cx="${x + 112}" cy="${y - 4}" r="6" fill="${scMix(k, P.mid, .4)}"/>`
      + `<circle cx="${x + 8}" cy="${y - 98}" r="2.4" fill="#fff"/><circle cx="${x + 54}" cy="${y - 98}" r="2.4" fill="#fff"/>`;
    /* грузовик под выгрузку */
    s += `<g fill="${scMix(k, P.mid, .25)}"><path d="M${x + 170} ${y - 70}h96v40h-96z"/><path d="M${x + 268} ${y - 62}h30l10 16v16h-40z"/><circle cx="${x + 190}" cy="${y - 26}" r="10"/><circle cx="${x + 248}" cy="${y - 26}" r="10"/><circle cx="${x + 292}" cy="${y - 26}" r="10"/></g>`;
    s += `<path d="M${x + 180} ${y - 160}q8 30 20 88" stroke="${scMix('#E8C27A', '#fff', .2)}" stroke-width="7" opacity=".55" fill="none" stroke-linecap="round"/>`;
    return s;
  }
  /* трактор с опрыскивателем, след пыли, антенна навигации */
  const x = 400, y = hz + 104, k = P.ink;
  s += `<path d="M${x - 330} ${y + 4}L${x - 60} ${y - 4}L${x - 60} ${y + 8}L${x - 330} ${y + 30}z" fill="${P.lit}" opacity=".08"/>`;
  s += scHaze(c, y - 46, 50, P.fog);
  s += `<g transform="translate(${x} ${y}) scale(1.3) translate(${-x} ${-y})">`;
  s += `<path d="M${x - 250} ${y - 36}h240v3h-240zM${x - 250} ${y - 36}v18M${x - 190} ${y - 36}v18M${x - 130} ${y - 36}v18M${x - 70} ${y - 36}v18" stroke="${k}" stroke-width="2.4" fill="${k}"/>`;
  let mist = ''; for (let i = 0; i < 26; i++) { const xx = x - 250 + i * 9.4; mist += `M${scN(xx)} ${y - 18}l-5 18h10z`; }
  s += `<path d="${mist}" fill="#fff" opacity=".16"/>`;
  s += `<g fill="${k}"><path d="M${x - 40} ${y - 48}h30v14h-30z"/><path d="M${x - 14} ${y - 70}h28l6 -36h-44z"/><path d="M${x - 22} ${y - 110}h54v6h-54z"/>`
    + `<path d="M${x + 12} ${y - 66}h70q8 0 10 8l4 22h-84z"/><path d="M${x + 62} ${y - 92}h4v26h-4z"/><path d="M${x - 2} ${y - 122}h3v12h-3z"/>`
    + `<circle cx="${x}" cy="${y - 22}" r="30"/><circle cx="${x + 80}" cy="${y - 14}" r="18"/></g>`
    + `<path d="M${x - 10} ${y - 104}h36l-5 32h-26z" fill="${scMix(P.sky[2], '#fff', .2)}" opacity=".5"/>`
    + `<circle cx="${x}" cy="${y - 22}" r="12" fill="${scMix(k, P.mid, .45)}"/><circle cx="${x + 80}" cy="${y - 14}" r="7" fill="${scMix(k, P.mid, .45)}"/>`
    + `<circle cx="${x + 97}" cy="${y - 50}" r="2.6" fill="${P.lit}"/><circle cx="${x + 1}" cy="${y - 124}" r="3.4" fill="${P.acc}"/></g>`;
  return s;
};

/* ---------- дома и стройка ---------- */
function scBlock(c, o) {
  /* корпус: фасад, тёмный торец, окна, парапет */
  const {x, y, w, h, col, P} = o, side = o.side || 0, fl = o.fl || 11, cols = o.cols || Math.max(3, Math.round(w / 15));
  let s = `<path d="${scR(x, y - h, w, h)}" fill="${col}"/>`;
  if (side) s += `<path d="M${x + w} ${y - h}l${side} ${-side * .35}v${h}l${-side} ${side * .35}z" fill="${scMix(col, P.ink, .35)}"/>`;
  const gx = w / cols, rows = Math.floor((h - 10) / fl);
  s += scWindows(c, {x:x + gx * .28, y:y - h + 8, cols, rows, w:gx * .44, h:fl * .48, gx:gx * .56, gy:fl * .52, frac:o.frac == null ? .3 : o.frac, lit:o.lit || P.lit, dim:o.dim || scMix(col, P.sky[1], .25)});
  s += `<path d="${scR(x - 1, y - h - 4, w + 2, 4)}" fill="${scMix(col, P.ink, .2)}"/>`;
  return s;
}
function scCrane(c, o) {
  const {x, y, h, jib, cj, col} = o, dir = o.dir || 1, top = y - h, k = `stroke="${col}" fill="none"`;
  let d = scTruss(x, y, x, top, 9, Math.round(h / 12));
  d += scTruss(x - dir * cj, top, x + dir * jib, top, 6, Math.round((jib + cj) / 10));
  d += `M${x} ${top - 26}L${x + dir * jib * .62} ${top - 3}M${x} ${top - 26}L${x - dir * cj} ${top - 3}M${x - 4} ${top - 3}L${x} ${top - 26}L${x + 4} ${top - 3}`;
  const hx = x + dir * (o.hook || jib * .7), hy = o.hy || top + h * .45;
  let s = `<path d="${d}" ${k} stroke-width="1.5" stroke-linejoin="round"/>`;
  s += `<path d="M${hx} ${top + 3}V${hy}" stroke="${col}" stroke-width=".9"/><path d="${scR(x - dir * cj - (dir > 0 ? 0 : -6), top + 2, 22 * (dir > 0 ? 1 : -1), 12)}${scR(x - 6, top + 2, 12, 10)}" fill="${col}"/>`;
  if (o.load) s += `<path d="${scR(hx - 16, hy, 32, 7)}" fill="${col}"/>`;
  if (o.lit) s += `<circle cx="${x + dir * jib}" cy="${top}" r="3" fill="${o.lit}"/><circle cx="${x}" cy="${top - 27}" r="3" fill="${o.lit}"/>`;
  return s;
}
SCN.towers = function (c) {
  const P = c.P, v = c.v, r = c.r;
  let s = '';
  if (v === 'cranes') {
    s += scSun(c, 520, 352, 30, P.sun, 6);
    s += scRidge(c, {y:352, amp:16, step:28, fill:scMix(P.far, P.sky[3], .25), sharp:true, smooth:0});
    s += scHaze(c, 320, 60, P.fog);
    const fr = scMix(P.near, P.mid, .3), base = 600;
    /* каркас: нижние этажи с окнами, верхние открыты */
    [[250, 170, 330, 7], [430, 140, 250, 6]].forEach(([x, w, h, op]) => {
      s += `<path d="${scR(x, base - h + 70, w, h - 70)}" fill="${fr}"/>`;
      s += scWindows(c, {x:x + 6, y:base - h + 78, cols:Math.round(w / 14), rows:Math.floor((h - 80) / 13), w:7, h:6, gx:7, gy:7, frac:.12, lit:P.lit, dim:scMix(fr, P.sky[1], .2)});
      let sl = ''; for (let j = 0; j < op; j++) { const y = base - h + j * 10; sl += scR(x, y, w, 3); for (let i = 0; i <= 6; i++) sl += scR(x + i * (w - 3) / 6, y, 3, 10); }
      s += `<path d="${sl}" fill="${fr}"/>`;
    });
    s += scCrane(c, {x:300, y:600, h:400, jib:300, cj:90, col:P.ink, lit:P.acc, hy:360, load:true});
    s += scCrane(c, {x:520, y:600, h:330, jib:210, cj:70, dir:-1, col:scMix(P.ink, P.near, .4), lit:P.acc, hy:330});
    s += scCrowns(c, [[120, 600], [170, 604], [640, 602], [700, 598]], 26, P.ink);
    return s;
  }
  if (v === 'cranes2') {
    s += scSun(c, 640, 120, 22, P.sun, 8);
    s += scRidge(c, {y:388, amp:14, step:40, fill:scMix(P.far, P.sky[3], .4)});
    for (let i = 0; i < 9; i++) { const w = 30 + r() * 40, h = 30 + r() * 70, x = -20 + i * 100 + r() * 30; s += `<path d="${scR(x, 392 - h, w, h + 10)}" fill="${scMix(P.far, P.sky[3], .25)}"/>`; }
    s += scHaze(c, 340, 80, P.fog);
    /* монолитный каркас с опалубкой и лесами */
    const x0 = 200, w = 340, base = 560, fl = 22, n = 12, fr = scMix(P.mid, P.far, .25);
    let sl = '', col = '', glass = '';
    for (let j = 0; j < n; j++) { const y = base - j * fl; sl += scR(x0 - 6, y - 4, w + 12, 4); for (let i = 0; i <= 8; i++) col += scR(x0 + i * (w - 5) / 8, y - fl, 5, fl); if (j < 6) glass += scR(x0, y - fl, w, fl - 4); }
    s += `<path d="${glass}" fill="${scMix(P.near, P.sky[1], .35)}"/><path d="${col}" fill="${fr}"/><path d="${sl}" fill="${scMix(fr, '#fff', .25)}"/>`;
    s += scWindows(c, {x:x0 + 6, y:base - 6 * fl + 3, cols:16, rows:6, w:14, h:12, gx:7, gy:fl - 12, frac:.5, lit:scMix(P.sky[2], '#fff', .45), op:.55});
    let sc = ''; for (let i = 0; i <= 10; i++) sc += `M${x0 + w + 8 + (i % 2) * 0} ${base - i * fl * 1.1}h22`; sc += `M${x0 + w + 8} ${base}V${base - n * fl}M${x0 + w + 30} ${base}V${base - n * fl}`;
    s += `<path d="${sc}" stroke="${P.near}" stroke-width="1.4" fill="none"/>`;
    s += `<path d="M${x0 + 40} ${base - n * fl - 4}h120v-14h-120z" fill="${scMix(P.acc, P.mid, .3)}"/>`;
    s += scCrane(c, {x:610, y:600, h:470, jib:330, cj:100, dir:-1, col:P.ink, hy:250, hook:180, load:true});
    s += `<path d="M-40 560h880v60h-880z" fill="${scMix(P.near, P.mid, .2)}"/>`;
    return s;
  }
  if (v === 'yard') {
    /* двор между секциями: дома с лоджиями, деревья, площадка, фонари */
    s += scSun(c, 420, 330, 30, P.sun, 6);
    for (let i = 0; i < 9; i++) { const w = 40 + r() * 50, h = 30 + r() * 80, x = -30 + i * 96; s += `<path d="${scR(x, 360 - h, w, h + 10)}" fill="${scMix(P.far, P.sky[3], .3)}"/>`; }
    s += scHaze(c, 300, 80, P.fog);
    const a = scMix(P.mid, P.near, .15), b = scMix(P.mid, P.far, .35), lg = (x, y, w, h, col, f) => { let d = ''; for (let k = 0; k < Math.floor(w / f); k += 2) d += scR(x + k * f + 2, y - h + 6, f - 4, h - 10); return `<path d="${d}" fill="${scMix(col, '#fff', .12)}"/>`; };
    s += scBlock(c, {x:260, y:470, w:280, h:200, col:b, P, frac:.3, fl:16, cols:18});
    s += scBlock(c, {x:-20, y:500, w:250, h:300, col:a, P, side:26, frac:.35, fl:17, cols:12}) + lg(-20, 500, 250, 300, a, 21);
    s += scBlock(c, {x:560, y:500, w:270, h:280, col:a, P, frac:.35, fl:17, cols:13}) + lg(560, 500, 270, 280, a, 21);
    s += `<path d="M-40 470h880v150h-880z" fill="${scMix(P.near, P.mid, .35)}"/><path d="M240 470h320l60 130H180z" fill="${scMix(P.mid, P.far, .2)}" opacity=".55"/>`;
    s += scCrowns(c, [[250, 476], [300, 480], [500, 478], [550, 474], [150, 496], [650, 492], [90, 520], [720, 516]], 22, scMix(P.near, '#34503F', .35));
    s += `<path d="M360 540l40 -36h12v36M412 504l28 36M318 540v-32h36v32M318 508l18 -14 18 14" stroke="${P.ink}" stroke-width="3" fill="none"/>`;
    [230, 570].forEach(x => { s += `<path d="M${x} 560v-84h14" stroke="${P.ink}" stroke-width="2.4" fill="none"/>` + scSun(c, x + 14, 478, 3, P.lit, 5); });
    return s;
  }
  /* new: готовый квартал на закате */
  s += scSun(c, 600, 330, 36, P.sun, 6);
  s += scRidge(c, {y:360, amp:12, step:50, fill:scMix(P.far, P.sky[3], .35)});
  for (let i = 0; i < 10; i++) { const w = 28 + r() * 30, h = 20 + r() * 50, x = -30 + i * 90 + r() * 20; s += `<path d="${scR(x, 372 - h, w, h + 10)}" fill="${scMix(P.far, P.sky[3], .2)}"/>`; }
  s += scHaze(c, 330, 70, P.fog);
  const A = scMix(P.mid, P.far, .25), B = scMix(P.mid, P.near, .25), C = P.near;
  s += scBlock(c, {x:180, y:560, w:90, h:300, col:A, P, side:14, frac:.35, fl:12});
  s += scBlock(c, {x:480, y:560, w:96, h:330, col:A, P, side:14, frac:.35, fl:12});
  s += scBlock(c, {x:330, y:570, w:110, h:390, col:B, P, side:18, frac:.42, fl:12});
  s += scBlock(c, {x:60, y:590, w:120, h:190, col:C, P, side:12, frac:.45, fl:12});
  s += scBlock(c, {x:600, y:590, w:150, h:210, col:C, P, side:0, frac:.45, fl:12});
  /* закатный свет на гранях */
  s += `<path d="${scR(330, 180, 3, 390)}${scR(180, 260, 3, 300)}${scR(480, 230, 3, 330)}" fill="${P.sun}" opacity=".55"/>`;
  s += scCrowns(c, [[40, 604], [110, 598], [280, 600], [360, 606], [450, 600], [560, 604], [700, 600], [780, 606]], 22, P.ink);
  return s;
};

/* ---------- горы: курорт, канатная дорога ---------- */
SCN.mountains = function (c) {
  const P = c.P, r = c.r;
  let s = scSun(c, 620, 120, 20, P.sun, 8);
  const snow = '#F4F7FB', shade = scMix(P.sky[1], P.mid, .35);
  /* дальние вершины: освещённые и теневые грани */
  const peaks = (y0, amp, n, x0, x1) => { const pts = [[x0, y0 + 40]]; for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * (x1 - x0) / n + (r() - .5) * 30, top = y0 - amp * (.55 + r() * .45); pts.push([x, top]); pts.push([x + (x1 - x0) / n * .5, y0 - amp * (.1 + r() * .25)]); } pts.push([x1, y0 + 40]); return pts; };
  const jag = (p, q, n, amp) => { let pts = [p, q]; for (let k = 0; k < n; k++) { const nx = [pts[0]]; for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], B = pts[i], L = Math.hypot(B[0] - A[0], B[1] - A[1]); nx.push([(A[0] + B[0]) / 2 + (r() - .5) * L * .12, (A[1] + B[1]) / 2 + (r() - .5) * L * amp]); nx.push(B); } pts = nx; } return pts; };
  [[300, 150, 4, scMix(snow, P.sky[2], .5), scMix(shade, P.sky[2], .5)], [356, 150, 5, snow, shade]].forEach(([y0, amp, n, lc, sc]) => {
    const key = peaks(y0, amp, n, -60, 860); let out = [key[0]], sh = '';
    for (let i = 1; i < key.length; i++) { const seg = jag(key[i - 1], key[i], 3, .3); out = out.concat(seg.slice(1));
      if (i % 2 === 0 && i < key.length - 1) { /* теневая грань: от вершины по контуру до седла и обратно по внутреннему ребру */
        const pk = key[i - 1], vl = key[i], back = jag([vl[0] - 10, vl[1] + 90], pk, 3, .25);
        sh += scLine(seg, true) + back.map(p => `L${scN(p[0])} ${scN(p[1])}`).join('') + 'z'; } }
    s += `<path d="${scLine(out, true)}L860 620L-60 620z" fill="${lc}"/><path d="${sh}" fill="${sc}" opacity=".9"/>`;
    s += scHaze(c, y0 - 10, 70, 'rgba(240,246,252,.55)');
  });
  /* лесистый склон и ели */
  const mid = scRidgePts(c, {y:420, amp:24, step:30, smooth:2});
  s += scRidge(c, {pts:mid, fill:scMix(P.near, '#2E4A44', .4)});
  const tr = []; mid.forEach(([x, y]) => { for (let k = 0; k < 3; k++) tr.push([x + r() * 30, y + 4 + r() * 10]); });
  s += scSpruce(c, tr, 30, scMix(P.ink, '#1F3A33', .4));
  /* ближний склон с трассой */
  s += `<path d="M-40 470C200 440 420 400 840 380V620H-40z" fill="${snow}"/>`;
  s += `<path d="M560 395C520 430 600 460 470 500C360 540 420 580 300 620H160C300 580 250 540 360 500C470 460 420 430 500 400z" fill="#FFFFFF"/>`;
  s += `<path d="M-40 470C200 440 420 400 840 380" stroke="${scMix(shade, '#fff', .3)}" stroke-width="3" fill="none"/>`;
  const fl = [], fr = []; for (let i = 0; i < 26; i++) { fl.push([-30 + i * 11 + r() * 8, 490 + r() * 120]); fr.push([560 + i * 10 + r() * 8, 420 + r() * 180]); }
  s += scSpruce(c, fl.concat(fr), 46, P.ink);
  /* канатная дорога: опоры, два троса, кабины */
  const X0 = 120, Y0 = 560, X1 = 700, Y1 = 250, at = t => [X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t + Math.sin(t * Math.PI) * 26];
  let cab = `M${X0} ${Y0}`; for (let i = 1; i <= 20; i++) { const p = at(i / 20); cab += `L${scN(p[0])} ${scN(p[1])}`; }
  s += `<path d="${cab}" stroke="${P.ink}" stroke-width="1.4" fill="none"/><path d="${cab}" transform="translate(10 8)" stroke="${P.ink}" stroke-width="1.2" fill="none"/>`;
  [.3, .62, .9].forEach(t => { const [x, y] = at(t); s += `<path d="M${scN(x + 3)} ${scN(y - 4)}v${scN(70 + (1 - t) * 40)}M${scN(x - 6)} ${scN(y - 4)}h20" stroke="${P.ink}" stroke-width="4" fill="none"/>`; });
  [.18, .47, .76].forEach((t, i) => { const [x, y] = at(t), dx = i % 2 ? 10 : 0, dy = i % 2 ? 8 : 0;
    s += `<path d="M${scN(x + dx)} ${scN(y + dy)}v14" stroke="${P.ink}" stroke-width="1.6"/><path d="M${scN(x + dx - 11)} ${scN(y + dy + 14)}h22q3 0 3 3v16q0 4 -4 4h-20q-4 0 -4 -4v-16q0 -3 3 -3z" fill="${scMix(P.acc, P.ink, .2)}"/><path d="${scR(x + dx - 9, y + dy + 18, 18, 7)}" fill="${scMix(P.sky[2], '#fff', .3)}" opacity=".85"/>`; });
  return s;
};

/* ---------- порт: силосы, портальные краны, судно ---------- */
SCN.port = function (c) {
  const P = c.P, r = c.r, hz = 360, wl = 446;
  let s = scSun(c, 600, 300, 26, P.sun, 7);
  s += scRidge(c, {y:hz - 18, amp:22, step:40, fill:scMix(P.far, P.sky[3], .35)});
  s += scHaze(c, hz - 40, 60, P.fog);
  s += scWater(c, hz, scMix(P.sky[2], P.far, .3), scMix(P.mid, P.near, .3), 600, P.sun);
  const sil = scMix(P.mid, P.far, .35), sil2 = scMix(sil, P.ink, .2), qy = 426;
  /* причал */
  s += `<path d="${scR(-40, qy, 880, 14)}" fill="${scMix(P.near, P.mid, .2)}"/>`;
  /* элеватор: батарея силосов и рабочая башня */
  let sd = '', sh = ''; for (let i = 0; i < 7; i++) { const x = 70 + i * 26; sd += scR(x, qy - 140, 24, 140); sh += scR(x + 15, qy - 140, 9, 140); }
  s += `<path d="${sd}" fill="${sil}"/><path d="${sh}" fill="${sil2}" opacity=".5"/><path d="${scR(66, qy - 148, 186, 8)}${scR(40, qy - 220, 34, 220)}${scR(46, qy - 236, 22, 16)}" fill="${sil2}"/>`;
  s += scWindows(c, {x:46, y:qy - 210, cols:2, rows:8, w:5, h:7, gx:10, gy:16, frac:.6, lit:scMix(P.lit, '#fff', .3), dim:scMix(sil2, P.sky[1], .25)});
  /* галерея к судопогрузчику */
  s += `<path d="${scTruss(250, qy - 132, 430, qy - 150, 8, 14)}" stroke="${sil2}" stroke-width="1.6" fill="none"/><path d="M430 ${qy - 150}l60 40M430 ${qy}V${qy - 160}M440 ${qy}V${qy - 160}" stroke="${sil2}" stroke-width="3"/>`;
  /* судно */
  const sx0 = 380, sx1 = 780, hull = scMix(P.near, P.ink, .4);
  s += `<path d="M${sx0} ${wl - 40}H${sx1}l-14 40H${sx0 + 18}z" fill="${hull}"/><path d="M${sx0 + 18} ${wl - 6}H${sx1 - 12}l-2 6H${sx0 + 20}z" fill="${scMix(P.acc, P.ink, .25)}"/>`;
  let hat = ''; for (let i = 0; i < 6; i++) hat += scR(sx0 + 20 + i * 46, wl - 50, 36, 10); s += `<path d="${hat}" fill="${scMix(hull, P.mid, .3)}"/>`;
  s += `<path d="${scR(sx1 - 92, wl - 110, 66, 70)}${scR(sx1 - 82, wl - 128, 40, 18)}${scR(sx1 - 66, wl - 150, 8, 22)}" fill="${scMix('#E9ECEE', P.sky[2], .35)}"/>`;
  s += scWindows(c, {x:sx1 - 88, y:wl - 104, cols:6, rows:4, w:6, h:5, gx:4, gy:10, frac:.5, lit:P.lit, dim:scMix('#5D6B78', P.sky[1], .3)});
  [sx0 + 64, sx0 + 156, sx0 + 248].forEach(x => { s += `<path d="M${x} ${wl - 50}V${wl - 96}M${x} ${wl - 92}l46 -26" stroke="${hull}" stroke-width="4" fill="none"/>`; });
  /* портальные краны */
  [[180, 170, 36], [300, 150, 52]].forEach(([x, L, a]) => {
    const k = P.near, rad = a * Math.PI / 180, bx = scN(x + 6 + Math.cos(rad) * L), by = scN(qy - 76 - Math.sin(rad) * L);
    s += `<path d="M${x - 24} ${qy}L${x - 12} ${qy - 56}H${x + 12}L${x + 24} ${qy}M${x - 20} ${qy - 20}H${x + 20}M${x - 16} ${qy - 40}L${x + 16} ${qy - 20}" stroke="${k}" stroke-width="4" fill="none"/>`;
    s += `<path d="M${x - 16} ${qy - 56}h34v-26h-6v-12h-22v12h-6z" fill="${k}"/><path d="${scR(x - 10, qy - 88, 9, 6)}" fill="${scMix(P.sky[2], '#fff', .3)}" opacity=".8"/>`;
    s += `<path d="${scTruss(x + 6, qy - 76, bx, by, 6, 12)}M${bx} ${by}l26 10M${x + 4} ${qy - 94}L${bx} ${by}" stroke="${k}" stroke-width="1.5" fill="none"/>`;
    s += `<path d="M${scN(bx + 26)} ${scN(by + 10)}V${scN(by + 80)}" stroke="${k}" stroke-width=".9"/><path d="${scR(bx + 20, by + 80, 12, 8)}" fill="${k}"/>`;
  });
  /* отражение */
  s += `<path d="M${sx0} ${wl}H${sx1}l-14 30H${sx0 + 18}z" fill="${hull}" opacity=".35"/>`;
  s += scReflect(c, {x0:40, x1:260, y0:qy + 16, y1:560, color:sil, n:16, op:.4, w:90});
  s += scReflect(c, {x0:sx0, x1:sx1, y0:wl + 4, y1:600, color:scMix(P.sky[3], '#fff', .3), n:16, op:.35, w:110});
  s += `<path d="M520 180q6 -6 12 0q6 -6 12 0M570 200q5 -5 10 0q5 -5 10 0" stroke="${P.near}" stroke-width="1.6" fill="none"/>`;
  return s;
};

/* ---------- торговый зал в перспективе ---------- */
SCN.aisle = function (c) {
  const P = c.P, r = c.r, wide = c.v === 'wide', vx = 400, vy = wide ? 300 : 290;
  const wall = scMix(P.sky[3], '#FFFFFF', .5), ceil = scMix(P.sky[1], '#2A2F3A', .55), floor0 = scMix(P.sky[3], '#D9D6CF', .5);
  const prod = ['#E9E2D2', '#D9A35B', '#9FB57A', '#6E93B8', '#C9675A', '#F2CD70', '#8C6F9E', '#FFFFFF', '#5E7F6A'].map(k => scMix(scMix(k, '#A7A39C', .28), P.sky[2], .1));
  let s = `<rect x="-40" y="-20" width="880" height="${vy + 20}" fill="${ceil}"/>`;
  s += scGround(c, vy, scMix(floor0, '#fff', .3), scMix(floor0, P.mid, .35));
  /* дальний конец: светлый проём */
  const fw = wide ? 110 : 60, fh = wide ? 70 : 60;
  s += `<path d="${scR(vx - fw, vy - fh, fw * 2, fh + 6)}" fill="${wall}"/>`;
  s += scSun(c, vx, vy - fh * .4, 10, '#FFFFFF', 7);
  /* потолочные светильники к точке схода */
  let lt = '';
  for (let j = 0; j < 9; j++) { const z0 = Math.pow(.72, j), z1 = z0 * .8; [-1, 1].concat(wide ? [-2.6, 2.6] : []).forEach(sx => {
    const y0 = vy - 300 * z0, y1 = vy - 300 * z1, x0 = vx + sx * 60 * z0, x1 = vx + sx * 60 * z1, w0 = 14 * z0, w1 = 14 * z1;
    lt += `M${scN(x0 - w0)} ${scN(y0)}L${scN(x0 + w0)} ${scN(y0)}L${scN(x1 + w1)} ${scN(y1)}L${scN(x1 - w1)} ${scN(y1)}z`; }); }
  s += `<path d="${lt}" fill="#FFFDF4"/>`;
  if (wide) { let bm = ''; for (let j = 0; j < 7; j++) { const z = Math.pow(.7, j), y = vy - 300 * z; bm += `M-40 ${scN(y)}H840`; } for (let i = -6; i <= 6; i++) bm += `M${vx + i * 4} ${vy - 2}L${vx + i * 160} -20`; s += `<path d="${bm}" stroke="${scMix(ceil, '#fff', .2)}" stroke-width="1.2" opacity=".5" fill="none"/>`; }
  /* блики светильников на полу */
  let gl = ''; for (let j = 0; j < 8; j++) { const z = Math.pow(.72, j), y = vy + 300 * z * .9, w = 22 * z; [-1, 1].forEach(sx => { gl += `M${scN(vx + sx * 60 * z - w)} ${scN(y)}h${scN(w * 2)}l${scN(-w * .3)} ${scN(-14 * z)}h${scN(-w * 1.4)}z`; }); }
  s += `<path d="${gl}" fill="#FFFFFF" opacity=".55"/>`;
  /* стеллажи по сторонам: полки, товары разных цветов */
  const H = wide ? 200 : 290, top = vy - (wide ? 90 : 150);
  [-1, 1].forEach(side => {
    const nearX = vx + side * (wide ? 380 : 270), P0 = (t, yy) => [vx + (nearX - vx) * t, vy + (yy - vy) * t];
    const yT = wide ? vy - 130 : vy - (vy - top) * 3.2, yB = vy + (wide ? 200 : 280);
    const sh = scMix('#3A3F49', P.mid, .3), a = P0(1, yT), b = P0(.06, yT), cc = P0(.06, yB), d = P0(1, yB);
    s += `<path d="M${scN(a[0])} ${scN(a[1])}L${scN(b[0])} ${scN(b[1])}L${scN(cc[0])} ${scN(cc[1])}L${scN(d[0])} ${scN(d[1])}z" fill="${sh}"/>`;
    const bands = wide ? 4 : 6, paths = new Array(prod.length * 3).fill('');
    for (let bnd = 0; bnd < bands; bnd++) {
      const ya = yT + (yB - yT) * (bnd + .12) / bands, yb = yT + (yB - yT) * (bnd + .92) / bands;
      let t = 1; while (t > .07) { const t2 = t * (.84 + r() * .08), k = Math.floor(r() * prod.length), h = .55 + r() * .45;
        const p1 = P0(t, yb), p2 = P0(t2, yb), p3 = P0(t2, yb - (yb - ya) * h), p4 = P0(t, yb - (yb - ya) * h);
        paths[k * 3 + (t > .5 ? 0 : t > .22 ? 1 : 2)] += `M${scN(p1[0])} ${scN(p1[1])}L${scN(p2[0])} ${scN(p2[1])}L${scN(p3[0])} ${scN(p3[1])}L${scN(p4[0])} ${scN(p4[1])}z`; t = t2 * .985; }
    }
    s += paths.map((d0, k) => d0 ? `<path d="${d0}" fill="${scMix(prod[Math.floor(k / 3)], wall, (k % 3) * .22)}"/>` : '').join('');
    let sv = ''; for (let bnd = 0; bnd <= bands; bnd++) { const y = yT + (yB - yT) * (bnd + .92) / bands, p = P0(1, y), q = P0(.06, y); sv += `M${scN(p[0])} ${scN(p[1])}L${scN(q[0])} ${scN(q[1])}L${scN(q[0])} ${scN(q[1] + 3 * .06)}L${scN(p[0])} ${scN(p[1] + 6)}z`; }
    s += `<path d="${sv}" fill="${scMix('#F4F2EC', P.sky[3], .3)}"/>`;
    if (wide) { /* торцы гондол поперёк зала */
      let ends = ''; [.55, .32, .19].forEach(t => { const p = P0(t, yB), q = P0(t, yT * .6 + vy * .4); ends += scR(Math.min(p[0], p[0] + side * 40 * t), q[1], 40 * t, p[1] - q[1]); });
      s += `<path d="${ends}" fill="${scMix('#E2DED4', P.mid, .2)}"/>`;
    }
  });
  /* подвесные таблички без надписей */
  if (wide) { let tb = ''; [.62, .38, .24].forEach(t => { tb += scR(vx - 70 * t, vy - 260 * t, 140 * t, 34 * t); }); s += `<path d="${tb}" fill="${scMix(P.acc, '#fff', .2)}" opacity=".9"/>`; }
  return s;
};

/* ---------- клиника ---------- */
SCN.clinic = function (c) {
  const P = c.P, v = c.v, r = c.r;
  let s = '';
  const facade = v === 'evening' ? scMix(P.mid, P.near, .3) : scMix('#E9E6DF', P.sky[2], .3), glass = scMix(P.sky[1], P.near, .25), face2 = scMix('#D2CABD', P.mid, .4);
  if (v === 'glass') {
    s += scSun(c, 250, 200, 24, P.sun, 8);
    s += scRidge(c, {y:420, amp:14, step:40, fill:scMix(P.far, P.sky[3], .35)});
    s += scHaze(c, 380, 70, P.fog);
    const [gid, gdf] = scGrad(c, [[0, scMix(P.sky[0], P.near, .2)], [.5, scMix(P.sky[2], '#fff', .2)], [1, scMix(P.mid, P.near, .3)]], 'h');
    s += `<defs>${gdf}</defs><path d="M250 560V160l220 -40v440z" fill="url(#${gid})"/><path d="M470 120l90 30v410h-90z" fill="${scMix(P.near, P.sky[1], .25)}"/>`;
    let mul = ''; for (let i = 1; i < 10; i++) mul += `M${250 + i * 22} ${160 - i * 4}V560`; for (let j = 1; j < 26; j++) mul += `M250 ${160 + j * 15.4}L470 ${120 + j * 16.9}`;
    for (let j = 1; j < 26; j++) mul += `M470 ${120 + j * 16.9}L560 ${150 + j * 15.6}`;
    s += `<path d="${mul}" stroke="${scMix(P.near, P.ink, .3)}" stroke-width="1" opacity=".55" fill="none"/>`;
    s += `<path d="M300 560L470 300V560z" fill="${P.sun}" opacity=".12"/>`;
    s += `<path d="${scR(180, 520, 440, 40)}" fill="${scMix(facade, P.mid, .2)}"/><path d="${scR(320, 530, 120, 30)}" fill="${P.lit}" opacity=".7"/><path d="M300 520h160v-8h-160z" fill="${P.near}"/>`;
    s += scCrowns(c, [[150, 580], [200, 584], [640, 582], [700, 578]], 26, scMix(P.near, '#27403A', .3));
    s += `<path d="M-40 580h880v40h-880z" fill="${P.near}"/>`;
    return s;
  }
  if (v === 'campus2') {
    /* снежный вечер, кирпичные корпуса, голые деревья */
    s += scSun(c, 600, 330, 16, P.sun, 9);
    s += scHaze(c, 300, 80, P.fog);
    const brick = scMix('#8A5A4A', P.mid, .5);
    s += scBlock(c, {x:120, y:520, w:330, h:170, col:brick, P, frac:.55, fl:20, cols:16});
    s += scBlock(c, {x:450, y:520, w:220, h:130, col:scMix(brick, P.far, .3), P, frac:.45, fl:20, cols:11});
    s += `<path d="M116 ${520 - 174}h338l-12 -12h-314zM446 ${520 - 134}h228l-10 -10h-208z" fill="${P.acc}"/>`;
    s += `<path d="M-40 520C200 510 600 512 840 518V620H-40z" fill="${scMix(P.acc, P.sky[2], .15)}"/>`;
    let br = ''; [[90, 530, 90], [520, 540, 110], [700, 535, 80]].forEach(([x, y, h]) => { br += `M${x} ${y}V${y - h}`; for (let i = 0; i < 7; i++) { const yy = y - h * (.3 + i * .1), d = (i % 2 ? 1 : -1) * (14 + r() * 18); br += `M${x} ${scN(yy)}l${scN(d)} ${scN(-14 - r() * 14)}l${scN(d * .3)} -8`; } });
    s += `<path d="${br}" stroke="${P.ink}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    [260, 380, 600].forEach(x => { s += `<path d="M${x} 560v-70" stroke="${P.ink}" stroke-width="2"/>` + scSun(c, x, 488, 3, P.lit, 6); });
    let sn = ''; for (let i = 0; i < 60; i++) sn += `M${scN(r() * 800)} ${scN(r() * 560)}h1.6v1.6h-1.6z`; s += `<path d="${sn}" fill="#fff" opacity=".7"/>`;
    return s;
  }
  if (v === 'campus') {
    s += scSun(c, 160, 140, 20, P.sun, 8);
    s += scRidge(c, {y:430, amp:14, step:40, fill:scMix(P.far, P.sky[3], .4)});
    s += scHaze(c, 390, 70, P.fog);
    const w1 = scMix('#ECEAE4', P.sky[2], .25), w2 = scMix(w1, P.mid, .25);
    s += scBlock(c, {x:60, y:540, w:200, h:150, col:w2, P, frac:.15, fl:16, lit:scMix(P.sky[1], '#fff', .3), dim:scMix(glass, w2, .3)});
    s += scBlock(c, {x:540, y:540, w:220, h:170, col:w2, P, frac:.15, fl:16, lit:scMix(P.sky[1], '#fff', .3), dim:scMix(glass, w2, .3)});
    s += scBlock(c, {x:270, y:550, w:260, h:330, col:w1, P, side:20, frac:.2, fl:18, cols:12, lit:scMix(P.sky[1], '#fff', .35), dim:glass});
    s += `<ellipse cx="400" cy="214" rx="70" ry="9" fill="${scMix(w1, P.mid, .3)}"/><path d="M386 210v-6h4v2h20v-2h4v6z" fill="${P.near}"/>`;
    s += `<path d="${scR(360, 498, 80, 52)}" fill="${scMix(P.lit, '#fff', .3)}"/><path d="M340 496h120v-8h-120z" fill="${P.near}"/>`;
    s += `<path d="${scR(476, 232, 22, 6)}${scR(484, 224, 6, 22)}" fill="${scMix(P.acc, '#2F8F86', .7)}"/>`;
    s += scCrowns(c, [[30, 580], [100, 588], [200, 584], [600, 586], [690, 580], [770, 588]], 26, scMix(P.near, '#2C4636', .35));
    s += `<path d="M-40 580h880v40h-880z" fill="${P.near}"/>`;
    return s;
  }
  const eve = v === 'evening';
  s += scSun(c, eve ? 640 : 560, eve ? 380 : 330, eve ? 26 : 32, P.sun, 6);
  s += scRidge(c, {y:410, amp:16, step:40, fill:scMix(P.far, P.sky[3], .35)});
  s += scHaze(c, 360, 70, P.fog);
  /* корпус с лентами окон и стеклянным входом */
  const x0 = 180, x1 = 600, base = 530, fl = 42, n = 6, fc = eve ? facade : face2;
  s += `<path d="${scR(x0, base - n * fl, x1 - x0, n * fl)}" fill="${fc}"/><path d="M${x1} ${base - n * fl}l46 -12v${n * fl}l-46 12z" fill="${scMix(fc, P.ink, .35)}"/><path d="${scR(x0 - 4, base - n * fl - 6, x1 - x0 + 8, 6)}" fill="${scMix(fc, P.ink, .25)}"/>`;
  const [gid, gdf] = scGrad(c, [[0, scMix(P.sky[2], '#fff', .15)], [.5, glass], [1, scMix(glass, P.ink, .35)]], 'h');
  let band = ''; for (let j = 0; j < n; j++) band += scR(x0 + 10, base - (j + 1) * fl + 12, x1 - x0 - 20, fl - 24);
  s += `<defs>${gdf}</defs><path d="${band}" fill="url(#${gid})"/>`;
  let mul = ''; for (let j = 0; j < n; j++) for (let i = 1; i < 18; i++) mul += `M${x0 + 10 + i * (x1 - x0 - 20) / 18} ${base - (j + 1) * fl + 12}v${fl - 24}`;
  s += `<path d="${mul}" stroke="${scMix(fc, P.ink, .4)}" stroke-width="1.2" opacity=".6"/>`;
  if (eve) s += scWindows(c, {x:x0 + 12, y:base - n * fl + 14, cols:18, rows:n, w:22, h:fl - 28, gx:2.9, gy:28, frac:.45, lit:P.lit, op:.85});
  s += `<path d="${scR(350, base - 46, 110, 46)}" fill="${eve ? P.lit : scMix(P.lit, '#fff', .4)}"/><path d="M330 ${base - 50}h150v-8h-150z" fill="${P.near}"/>`;
  s += `<path d="${scR(x1 - 60, base - n * fl + 16, 22, 6)}${scR(x1 - 52, base - n * fl + 8, 6, 22)}" fill="${scMix(P.acc, '#2F8F86', .7)}"/>`;
  s += scCrowns(c, [[110, 564], [170, 570], [250, 566], [560, 570], [630, 566], [720, 572]], 30, scMix(P.near, '#2C4636', eve ? 0 : .35));
  s += `<path d="M-40 566h880v54h-880z" fill="${P.near}"/>`;
  if (eve) [140, 300, 520, 700].forEach(x => { s += `<path d="M${x} 580v-80" stroke="${P.ink}" stroke-width="2"/>` + scSun(c, x, 498, 3, P.lit, 6); });
  return s;
};

/* ---------- город ---------- */
function scPylon(x, y, h, col) {
  const w = h * .26, wa = h * .34;
  return `<path d="M${x - w / 2} ${y}L${x - 3} ${y - h}M${x + w / 2} ${y}L${x + 3} ${y - h}${scTruss(x, y - h * .1, x, y - h, w * .25, 12).replace(/M[^M]*$/, '')}M${x - wa} ${y - h * .72}H${x + wa}M${x - wa * .8} ${y - h * .9}H${x + wa * .8}M${x - wa} ${y - h * .72}L${x - 3} ${y - h * .62}M${x + wa} ${y - h * .72}L${x + 3} ${y - h * .62}M${x - wa * .8} ${y - h * .9}L${x} ${y - h * .82}L${x + wa * .8} ${y - h * .9}M${x - w / 2} ${y}L${x + w * .3} ${y - h * .3}M${x + w / 2} ${y}L${x - w * .3} ${y - h * .3}" stroke="${col}" fill="none"/>`;
}
SCN.city = function (c) {
  const P = c.P, v = c.v, r = c.r;
  let s = '';
  if (v === 'pylons') {
    s += scSun(c, 520, 368, 40, P.sun, 6);
    s += scRidge(c, {y:384, amp:8, step:30, fill:scMix(P.far, P.sky[3], .3)});
    s += scHaze(c, 350, 60, P.fog);
    s += scGround(c, 386, scMix(P.mid, P.sky[3], .4), P.ink, scMix(P.near, P.mid, .3));
    let rows = ''; for (let i = 0; i < 12; i++) { const y = 392 + Math.pow(i, 1.7) * 4; rows += `M-40 ${scN(y)}L840 ${scN(y + 2)}`; }
    s += `<path d="${rows}" stroke="${P.lit}" stroke-opacity=".12" stroke-width="1.4"/>`;
    const tw = [[700, 640, 330], [420, 462, 150], [270, 412, 70], [180, 396, 36], [126, 390, 18]];
    let wires = ''; [-1, 1, 0].forEach((sd, k) => { for (let i = 0; i < tw.length - 1; i++) { const [xa, ya, ha] = tw[i], [xb, yb, hb] = tw[i + 1];
      const pa = [xa + sd * ha * .34 * (k === 2 ? .8 : 1), ya - ha * (k === 2 ? .9 : .72)], pb = [xb + sd * hb * .34 * (k === 2 ? .8 : 1), yb - hb * (k === 2 ? .9 : .72)];
      wires += `M${scN(pa[0])} ${scN(pa[1] + 4)}Q${scN((pa[0] + pb[0]) / 2)} ${scN((pa[1] + pb[1]) / 2 + ha * .2)} ${scN(pb[0])} ${scN(pb[1] + 4)}`; }
      wires += `M${scN(tw[0][0] + sd * tw[0][2] * .34)} ${scN(tw[0][1] - tw[0][2] * .72 + 4)}Q${900} ${scN(tw[0][1] - tw[0][2] * .2)} 920 ${scN(tw[0][1] - tw[0][2] * .1)}`; });
    s += `<path d="${wires}" stroke="${P.ink}" stroke-width="1.1" fill="none" opacity=".85"/>`;
    tw.forEach(([x, y, h]) => { s += scPylon(x, y, h, P.ink).replace('stroke="', `stroke-width="${scN(Math.max(.8, h / 110))}" stroke="`); });
    return s;
  }
  if (v === 'roofs') {
    /* старый город у реки ночью: ровная линия карнизов, купол, шпиль, отражения */
    s += scSun(c, 640, 110, 14, P.sun, 9);
    const hz = 430, bld = scMix(P.mid, P.far, .25);
    const gold = scMix(P.lit, '#C8913A', .35);
    s += `<path d="${scR(362, hz - 150, 76, 44)}" fill="${bld}"/>`;
    let drm = ''; for (let i = 0; i < 9; i++) drm += scR(365 + i * 8.4, hz - 146, 3, 36); s += `<path d="${drm}" fill="${scMix(bld, P.lit, .25)}"/>`;
    s += `<path d="${scR(356, hz - 156, 88, 7)}" fill="${scMix(bld, P.lit, .15)}"/>`;
    s += `<path d="M358 ${hz - 156}C358 ${hz - 214} 380 ${hz - 228} 400 ${hz - 230}C420 ${hz - 228} 442 ${hz - 214} 442 ${hz - 156}z" fill="${gold}"/><path d="M400 ${hz - 230}C384 ${hz - 226} 368 ${hz - 206} 366 ${hz - 156}h12C380 ${hz - 200} 390 ${hz - 222} 400 ${hz - 230}z" fill="#FFE7B0" opacity=".45"/>`;
    s += `<path d="${scR(392, hz - 252, 16, 24)}" fill="${bld}"/><path d="M391 ${hz - 252}q9 -14 18 0zM399 ${hz - 262}h2v-16h-2z" fill="${gold}"/>`;
    s += `<path d="M178 ${hz - 70}V${hz - 140}h12V${hz - 70}zM180 ${hz - 140}l4 -110l4 110z" fill="${scMix(bld, P.lit, .2)}"/><path d="M183 ${hz - 250}l1 -6l1 6z" fill="${gold}"/>`;
    let roof = '', x = -40; while (x < 840) { const w = 60 + r() * 60, h = 70 + r() * 18; roof += scR(x, hz - h, w + 1, h); x += w; }
    s += `<path d="${roof}" fill="${bld}"/>`;
    x = -40; let lit = '', dim = ''; while (x < 820) { const y = hz - 84 + r() * 6; for (let j = 0; j < 4; j++) { const yy = y + j * 18 + 10; if (r() < .45) lit += scR(x + 6, yy, 6, 9); else dim += scR(x + 6, yy, 6, 9); } x += 16; }
    s += `<path d="${dim}" fill="${scMix(bld, P.sky[1], .3)}"/><path d="${lit}" fill="${P.lit}"/>`;
    s += `<path d="${scR(-40, hz, 880, 10)}" fill="${scMix(P.mid, P.lit, .15)}"/>`;
    let lamps = ''; for (let i = 0; i < 12; i++) lamps += `<circle cx="${-10 + i * 72}" cy="${hz - 6}" r="2.2" fill="${P.lit}"/>`; s += lamps;
    s += scWater(c, hz + 10, scMix(P.sky[2], P.ink, .5), P.ink);
    s += scReflect(c, {x0:340, x1:460, y0:hz + 14, y1:600, color:P.lit, n:18, op:.55, w:60});
    s += scReflect(c, {x0:-40, x1:840, y0:hz + 14, y1:560, color:P.lit, n:30, op:.4, w:30});
    return s;
  }
  if (v === 'evening') {
    /* панельные дома крупно, окна разного тёплого света */
    s += scSun(c, 150, 120, 12, P.sun, 8);
    s += scRidge(c, {y:470, amp:20, step:30, fill:P.far, sharp:true, smooth:0});
    const wb = (x, y, w, h, col, frac, f, side) => { let t = `<path d="${scR(x, y - h, w, h)}" fill="${col}"/>`; if (side) t += `<path d="M${x + w} ${y - h}l${side} ${-side * .3}v${h}l${-side} ${side * .3}z" fill="${scMix(col, P.ink, .4)}"/>`;
      const cols = Math.floor(w / f), rows = Math.floor(h / f); let a = '', b = '', d = '';
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) { const q = r(), rr = scR(x + i * f + f * .2, y - h + j * f + f * .5, f * .55, f * .45); if (q < frac * .6) a += rr; else if (q < frac) b += rr; else d += rr; }
      return t + `<path d="${d}" fill="${scMix(col, P.sky[2], .2)}"/><path d="${a}" fill="${P.lit}"/><path d="${b}" fill="${scMix(P.lit, '#FF9F6B', .5)}"/>`; };
    s += wb(-20, 600, 300, 380, P.mid, .5, 22, 30);
    s += wb(340, 600, 260, 290, scMix(P.mid, P.far, .3), .45, 18, 22);
    s += wb(640, 600, 200, 420, P.near, .55, 24, 0);
    return s;
  }
  if (v === 'office') {
    s += scSun(c, 560, 150, 26, P.sun, 8);
    s += scRidge(c, {y:470, amp:14, step:40, fill:scMix(P.far, P.sky[3], .45)});
    s += scHaze(c, 420, 80, P.fog);
    const tw = [[140, 470, 90, 230, .55], [600, 480, 100, 260, .55], [250, 520, 110, 380, .25], [470, 520, 100, 440, .15], [360, 540, 90, 300, .3]];
    tw.forEach(([x, y, w, h, m], i) => {
      const [gid, gdf] = scGrad(c, [[0, scMix(P.sky[2], '#fff', .3)], [.4, scMix(P.sky[1], P.mid, m)], [1, scMix(P.mid, P.near, m)]], 'h');
      const tip = i === 3 ? `M${x} ${y - h}L${x + w / 2} ${y - h - 40}L${x + w} ${y - h}z` : i === 2 ? `M${x} ${y - h}L${x + w} ${y - h - 24}V${y - h}z` : '';
      s += `<defs>${gdf}</defs><path d="${scR(x, y - h, w, h)}${tip}" fill="url(#${gid})"/>`;
      let ln = ''; for (let j = 1; j < h / 9; j++) ln += `M${x} ${y - h + j * 9}h${w}`; for (let k = 1; k < 6; k++) ln += `M${x + k * w / 6} ${y - h}V${y}`;
      s += `<path d="${ln}" stroke="${scMix(P.near, P.mid, .4)}" stroke-width=".8" opacity=".35"/>`;
      s += `<path d="M${x + w * .55} ${y - h}h${w * .12}l${-w * .4} ${h}h${-w * .12}z" fill="#fff" opacity=".18"/>`;
    });
    s += `<path d="M-40 540h880v80h-880z" fill="${scMix(P.near, P.mid, .2)}"/>`;
    s += scCrowns(c, [[60, 560], [130, 566], [220, 560], [560, 562], [650, 566], [740, 560]], 20, P.near);
    return s;
  }
  /* bank: здание с колоннами среди города на закате */
  s += scSun(c, 590, 340, 32, P.sun, 6);
  for (let i = 0; i < 12; i++) { const w = 40 + r() * 40, h = 60 + r() * 150, x = -40 + i * 74; s += `<path d="${scR(x, 420 - h, w, h + 30)}" fill="${scMix(P.far, P.sky[3], .15)}"/>`; }
  s += scHaze(c, 360, 70, P.fog);
  const st = scMix('#E6DCCB', P.mid, .35), sh = scMix(st, P.ink, .35);
  s += scBlock(c, {x:-20, y:560, w:200, h:280, col:P.near, P, frac:.4, fl:14});
  s += scBlock(c, {x:620, y:560, w:220, h:300, col:P.near, P, frac:.4, fl:14});
  s += `<path d="${scR(200, 330, 400, 230)}" fill="${scMix(st, P.mid, .3)}"/><path d="M180 330L400 250L620 330z" fill="${st}"/><path d="M216 322L400 262L584 322z" fill="${sh}"/>`;
  s += `<path d="${scR(190, 330, 420, 14)}${scR(190, 520, 420, 12)}${scR(170, 532, 460, 10)}${scR(150, 542, 500, 10)}" fill="${st}"/>`;
  let cl = '', cs = ''; for (let i = 0; i < 8; i++) { const x = 222 + i * 48; cl += scR(x, 344, 18, 176) + scR(x - 4, 344, 26, 8) + scR(x - 4, 512, 26, 8); cs += scR(x + 12, 352, 6, 160); }
  s += `<path d="${scR(210, 344, 380, 176)}" fill="${scMix(sh, P.ink, .4)}"/>`;
  s += scWindows(c, {x:250, y:370, cols:7, rows:2, w:14, h:40, gx:34, gy:44, frac:.8, lit:P.lit});
  s += `<path d="${cl}" fill="${st}"/><path d="${cs}" fill="${sh}" opacity=".6"/>`;
  s += `<path d="${scR(186, 300, 6, 30)}" fill="${P.sun}" opacity=".5"/>`;
  [120, 680].forEach(x => { s += `<path d="M${x} 600v-90" stroke="${P.ink}" stroke-width="2.4"/>` + scSun(c, x, 508, 3.4, P.lit, 6); });
  s += `<path d="M-40 580h880v40h-880z" fill="${P.ink}"/>`;
  return s;
};

/* ---------- завод ---------- */
function scTank(c, x, y, w, h, P, base) {
  const [gid, gdf] = scGrad(c, [[0, scMix(base, P.ink, .35)], [.32, scMix(base, '#fff', .35)], [.55, base], [1, scMix(base, P.ink, .45)]], 'h');
  return `<defs>${gdf}</defs><path d="M${x} ${y}V${y - h}q${w / 2} ${-w * .28} ${w} 0V${y}z" fill="url(#${gid})"/><path d="M${x + w * .78} ${y}V${y - h - 4}" stroke="${P.ink}" stroke-width="1.2" opacity=".5"/>`;
}
SCN.plant = function (c) {
  const P = c.P, v = c.v, r = c.r;
  let s = '';
  if (v === 'steel') {
    s += scSun(c, 160, 110, 14, P.sun, 8);
    s += scRidge(c, {y:470, amp:22, step:40, fill:P.far});
    s += scSun(c, 400, 520, 60, '#FF8A3D', 4.4);
    const k = P.ink, gl = '#FF9A4A';
    /* дымы, подсвеченные снизу */
    let sm = ''; [[250, 210], [560, 170]].forEach(([x, y]) => { for (let i = 0; i < 6; i++) sm += `M${scN(x + i * 22 - 30)} ${scN(y - i * 16)}a${30 + i * 8} ${18 + i * 4} 0 1 0 ${60 + i * 16} 0a${30 + i * 8} ${18 + i * 4} 0 1 0 ${-60 - i * 16} 0`; });
    s += `<path d="${sm}" fill="${scMix(P.far, gl, .25)}" opacity=".45"/>`;
    s += `<path d="M240 560V220h18v340zM550 560V180h20v380z" fill="${k}"/><path d="M238 226h22v6h-22zM548 190h24v6h-24z" fill="${P.acc}"/>`;
    /* доменная печь: шахта, колошник, газоотводы; воздухонагреватели */
    s += `<path d="M370 560L384 330h52L450 560z" fill="${k}"/><path d="${scR(372, 300, 76, 30)}${scR(394, 230, 32, 70)}" fill="${k}"/><path d="M404 230V170h12v60zM394 246L330 190h-10v12h6l64 56zM426 246L500 196h10v12h-6l-74 52z" fill="${k}"/>`;
    s += `<path d="${scTruss(300, 560, 384, 300, 12, 16)}${scTruss(520, 560, 446, 300, 12, 16)}" stroke="${k}" stroke-width="1.6" fill="none"/>`;
    let st = ''; [470, 504, 538, 572].forEach(x => { st += `M${x} 560V360q14 -20 28 0V560z`; }); s += `<path d="${st}" fill="${scMix(k, P.near, .3)}"/>`;
    s += `<path d="M120 560V440h110v120zM620 560V420h180v140z" fill="${k}"/>`;
    s += `<path d="${scR(330, 520, 160, 40)}" fill="${gl}" opacity=".55"/><path d="M360 530h100v12H360z" fill="#FFE0A0"/>`;
    let sp = ''; for (let i = 0; i < 40; i++) { const a = r() * Math.PI, d = 10 + r() * 60; sp += scR(410 + Math.cos(a) * d, 520 - Math.sin(a) * d * .8, 1.6, 1.6); }
    s += `<path d="${sp}" fill="#FFD27A"/>`;
    s += scWindows(c, {x:630, y:440, cols:12, rows:3, w:8, h:6, gx:6, gy:12, frac:.4, lit:gl});
    s += `<path d="M-40 560h880v60h-880z" fill="${k}"/>`;
    return s;
  }
  if (v === 'cement') {
    s += scSun(c, 600, 200, 18, P.sun, 7);
    s += scRidge(c, {y:430, amp:26, step:50, fill:scMix(P.far, P.sky[3], .3)});
    s += scHaze(c, 380, 80, P.fog);
    const k = scMix(P.near, P.mid, .2), k2 = scMix(P.mid, P.far, .3);
    /* силосы, циклонный теплообменник, вращающаяся печь, галерея конвейера, труба */
    s += scTank(c, 80, 540, 46, 210, P, scMix('#C9C7C0', P.mid, .3)) + scTank(c, 128, 540, 46, 230, P, scMix('#C9C7C0', P.mid, .3)) + scTank(c, 176, 540, 46, 200, P, scMix('#C9C7C0', P.mid, .3));
    s += `<path d="${scR(330, 160, 110, 380)}" fill="${k2}"/>`;
    let cy = ''; for (let j = 0; j < 4; j++) { const y = 190 + j * 86; cy += `M342 ${y}h40v28l-14 26h-12l-14 -26zM392 ${y + 40}h38v28l-12 24h-14l-12 -24z`; }
    s += `<path d="${cy}" fill="${k}"/><path d="${scTruss(330, 540, 330, 160, 6, 30)}${scTruss(440, 540, 440, 160, 6, 30)}" stroke="${k}" stroke-width="1.2" fill="none"/>`;
    s += `<path d="M440 470L780 520l-2 16L440 488z" fill="${k}"/><path d="${scR(520, 494, 14, 46)}${scR(620, 508, 14, 32)}${scR(720, 522, 14, 18)}" fill="${k}"/>`;
    let ring = ''; [480, 580, 680].forEach(x => { ring += scR(x, 470 + (x - 440) * .147 - 3, 8, 24); }); s += `<path d="${ring}" fill="${scMix(k, P.ink, .4)}"/>`;
    s += `<path d="${scTruss(220, 340, 330, 230, 10, 10)}" stroke="${k}" stroke-width="1.4" fill="none"/>`;
    s += `<path d="M560 540V120h22v420z" fill="${k}"/><path d="M558 128h26v6h-26z" fill="${P.acc}"/>`;
    let sm = ''; for (let i = 0; i < 6; i++) sm += `M${scN(560 + i * 30)} ${scN(110 - i * 10)}a${26 + i * 7} ${14 + i * 3} 0 1 0 ${52 + i * 14} 0a${26 + i * 7} ${14 + i * 3} 0 1 0 ${-52 - i * 14} 0`;
    s += `<path d="${sm}" fill="${scMix(P.sky[3], '#fff', .3)}" opacity=".55"/>`;
    s += scHaze(c, 450, 80, P.fog);
    s += `<path d="M-40 540h880v80h-880z" fill="${scMix(k, P.ink, .2)}"/>`;
    return s;
  }
  /* tanks: молочный завод с ёмкостями из нержавейки */
  s += scSun(c, 640, 140, 22, P.sun, 8);
  s += scRidge(c, {y:440, amp:16, step:40, fill:scMix(P.far, P.sky[3], .35)});
  s += scHaze(c, 400, 70, P.fog);
  const steel = scMix('#C8D0D8', P.sky[2], .3), wall = scMix('#F1F0EC', P.sky[2], .2);
  s += `<path d="${scR(90, 400, 260, 150)}" fill="${wall}"/><path d="M90 400l130 -40l130 40z" fill="${scMix(wall, P.mid, .2)}"/>`;
  s += scWindows(c, {x:104, y:440, cols:8, rows:2, w:22, h:16, gx:9, gy:24, frac:.25, lit:P.lit, dim:scMix(P.sky[1], P.mid, .3)});
  const tk = [[360, 300], [412, 330], [464, 300], [516, 330], [568, 300], [620, 330]];
  tk.forEach(([x, h]) => { s += scTank(c, x, 550, 48, h, P, steel); });
  let lad = ''; tk.forEach(([x, h]) => { lad += `M${x + 8} 550V${550 - h}M${x + 14} 550V${550 - h}`; for (let y = 550; y > 550 - h; y -= 9) lad += `M${x + 8} ${y}h6`; });
  s += `<path d="${lad}" stroke="${P.near}" stroke-width=".9" opacity=".6"/>`;
  s += `<path d="${scR(350, 236, 330, 4)}" fill="${P.near}"/><path d="M350 236v-14M680 236v-14M350 224h330" stroke="${P.near}" stroke-width="1.2"/>`;
  s += `<path d="M320 470h380M320 480h380" stroke="${scMix(steel, P.near, .4)}" stroke-width="5"/>`;
  /* молоковоз */
  s += `<path d="M120 548q0 -36 36 -36h150q24 0 24 24v12z" fill="${steel}"/><path d="M330 548v-40h40l18 20v20z" fill="${P.near}"/><path d="M348 512h18l12 14h-30z" fill="${scMix(P.sky[1], '#fff', .3)}"/>`;
  s += `<circle cx="160" cy="552" r="12" fill="${P.ink}"/><circle cx="200" cy="552" r="12" fill="${P.ink}"/><circle cx="356" cy="552" r="12" fill="${P.ink}"/>`;
  s += `<path d="M-40 560h880v60h-880z" fill="${scMix(P.near, P.mid, .2)}"/>`;
  return s;
};

/* ---------- движок ---------- */
function scOf(x) {
  const m = SCENE_OF[x.id];
  if (m && SCN[m.s]) return m;
  if (m && SCALT[m.s] && SCN[SCALT[m.s][0]]) return {s:m.s === 'warehouse' && m.v === 'store' ? 'aisle' : SCALT[m.s][0], v:m.s === 'warehouse' && m.v === 'store' ? 'wide' : SCALT[m.s][1], pal:m.pal, alt:1};
  const f = SCFALL[x.sector] || SCFALL.it, h = typeof xHash === 'function' ? xHash(x.id) : 0;
  return {s:f[0], v:f[1], pal:m ? m.pal : (x.kind === 'demo' ? SCPALS[h % SCPALS.length] : f[2])};
}
function sceneSvg(x, o) {
  o = o || {}; const m = scOf(x), P = SCPAL[m.pal] || SCPAL.day, u = 'sc' + (++SCN_N) + '_';
  const c = {r:scRng(x.id + '|' + m.s + m.v), P, u, v:m.v || '', W:800, H:600, k:0};
  let body = ''; try { body = SCN[m.s](c); } catch (e) { body = ''; }
  const sky = P.sky.map((col, i) => `<stop offset="${(i / (P.sky.length - 1)).toFixed(2)}" stop-color="${col}"/>`).join('');
  return `<svg class="sc${o.cls ? ' ' + o.cls : ''}" viewBox="0 0 800 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">`
    + `<defs><linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">${sky}</linearGradient>`
    + `<linearGradient id="${u}shd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ink}" stop-opacity="0"/><stop offset="1" stop-color="${P.ink}" stop-opacity=".55"/></linearGradient></defs>`
    + `<rect x="-400" y="-400" width="1600" height="1100" fill="url(#${u}sky)"/>${body}<rect x="-400" y="400" width="1600" height="220" fill="url(#${u}shd)"/></svg>`;
}
/* зерно: маленький шум на canvas один раз при запуске, в CSS-переменную */
(function scGrain() {
  try {
    const n = 96, cv = document.createElement('canvas'); cv.width = n; cv.height = n; const g = cv.getContext('2d'); if (!g) return;
    const im = g.createImageData(n, n), d = im.data, rr = scRng('grain');
    for (let i = 0; i < n * n; i++) { const v = rr() * 255 | 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); document.documentElement.style.setProperty('--x-sgrain', `url(${cv.toDataURL('image/png')})`);
  } catch (e) {}
})();
