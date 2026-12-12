/* Хорда, версия 13. Сцены обложек FE5: road, warehouse, sea, vineyard, hotel, street, farm, greenhouse, north.
   Каждая сцена: SCN.имя = function (c) -> строка SVG для поля 800x600. Небо и нижнее затемнение рисует движок. */
/* реестр SCN объявлен в x-b-scenes.js */

/* ---------- общие помощники ---------- */
function s2Hex(h) {
  h = String(h).replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
}
function s2Ok(a) { return /^#[0-9a-fA-F]{3,6}$/.test(String(a)); }
function s2Mix(a, b, t) {
  if (!s2Ok(a)) return a; if (!s2Ok(b)) return a;
  var x = s2Hex(a), y = s2Hex(b), o = '#';
  for (var i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
  return o;
}
function s2Lum(a) { if (!s2Ok(a)) return 0.5; var x = s2Hex(a); return (0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]) / 255; }
/* 0 днём, 1 глубокой ночью */
function s2Night(c) { var a = 0, k = c.P.sky; for (var i = 0; i < k.length; i++) a += s2Lum(k[i]); a /= k.length; return Math.max(0, Math.min(1, (0.62 - a) / 0.4)); }
/* доля горящих окон: днём мало, ночью много */
function s2Lit(c, k) { return (0.06 + 0.6 * s2Night(c)) * (k || 1); }
function s2N(v) { return Math.round(v * 10) / 10; }
function s2Pt(p) { return s2N(p[0]) + ' ' + s2N(p[1]); }
function s2Poly(pts) { var s = 'M' + s2Pt(pts[0]); for (var i = 1; i < pts.length; i++) s += 'L' + s2Pt(pts[i]); return s + 'Z'; }
function s2Rect(x, y, w, h) { return 'M' + s2N(x) + ' ' + s2N(y) + 'h' + s2N(w) + 'v' + s2N(h) + 'h' + s2N(-w) + 'z'; }
function s2Path(d, fill, extra) { return d ? '<path d="' + d + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>' : ''; }
function s2Line(d, stroke, w, extra) { return d ? '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '"' + (extra ? ' ' + extra : '') + '/>' : ''; }
function s2Lin(id, x1, y1, x2, y2, stops) {
  var s = '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">';
  for (var i = 0; i < stops.length; i++) s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '" stop-opacity="' + (stops[i][2] === undefined ? 1 : stops[i][2]) + '"/>';
  return s + '</linearGradient>';
}
function s2Rad(id, stops, cx, cy, r) {
  var s = '<radialGradient id="' + id + '"' + (cx !== undefined ? ' cx="' + cx + '" cy="' + cy + '" r="' + r + '"' : '') + '>';
  for (var i = 0; i < stops.length; i++) s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '" stop-opacity="' + (stops[i][2] === undefined ? 1 : stops[i][2]) + '"/>';
  return s + '</radialGradient>';
}
/* сборщик сцены: defs и слои */
function s2B(c) {
  var b = { c: c, d: [], s: [], n: 0 };
  b.id = function (k) { return c.u + 's2' + k; };
  b.url = function (k) { return 'url(#' + b.id(k) + ')'; };
  b.def = function (x) { b.d.push(x); };
  b.add = function (x) { if (x) b.s.push(x); };
  b.out = function () { return '<g><defs>' + b.d.join('') + '</defs>' + b.s.join('') + '</g>'; };
  return b;
}
/* светило с ореолом; ночью ореол слабее */
function s2Sun(b, x, y, r, glowR, k) {
  var c = b.c, n = s2Night(c), g = (k === undefined ? 1 : k);
  b.def(s2Rad(b.id('sg'), [[0, c.P.sun, (0.75 - 0.45 * n) * g], [0.25, c.P.sun, (0.32 - 0.2 * n) * g], [1, c.P.sun, 0]]));
  b.add('<circle cx="' + x + '" cy="' + y + '" r="' + glowR + '" fill="' + b.url('sg') + '"/>');
  b.add('<circle cx="' + x + '" cy="' + y + '" r="' + (r * (1 - 0.35 * n)) + '" fill="' + c.P.sun + '" opacity="' + (0.95 - 0.1 * n) + '"/>');
}
/* хребет: сумма синусов со случайными фазами */
function s2RidgeD(c, y0, amp, bottom, fr) {
  var p1 = c.r() * 6.28, p2 = c.r() * 6.28, p3 = c.r() * 6.28, f = fr || 1, d = 'M-20 ' + bottom;
  for (var x = -20; x <= 820; x += 10) {
    var y = y0 - amp * (0.5 + 0.28 * Math.sin(x * 0.006 * f + p1) + 0.16 * Math.sin(x * 0.017 * f + p2) + 0.06 * Math.sin(x * 0.05 * f + p3));
    d += 'L' + x + ' ' + s2N(y);
  }
  return d + 'L820 ' + bottom + 'Z';
}
/* полоса дымки */
function s2Fog(b, k, y, h, op) {
  var c = b.c;
  b.def(s2Lin(b.id(k), 0, 0, 0, 1, [[0, '#000', 0], [0.5, '#000', 0], [1, '#000', 0]]).replace(/#000/g, 'FOGC'));
  b.d[b.d.length - 1] = s2Lin(b.id(k), 0, 0, 0, 1, [[0, s2FogC(c), 0], [0.55, s2FogC(c), op], [1, s2FogC(c), 0]]);
  b.add('<rect x="-20" y="' + y + '" width="840" height="' + h + '" fill="' + b.url(k) + '"/>');
}
function s2FogC(c) {
  var m = String(c.P.fog).match(/rgba?\(([^)]+)\)/);
  if (m) { var p = m[1].split(','); var h = '#'; for (var i = 0; i < 3; i++) { var v = Math.max(0, Math.min(255, parseInt(p[i], 10))); h += (v < 16 ? '0' : '') + v.toString(16); } return h; }
  return s2Ok(c.P.fog) ? c.P.fog : c.P.sky[c.P.sky.length - 1];
}
/* зерно: два пути из мелких точек */
function s2Grain(b, n) {
  var c = b.c, d1 = '', d2 = '';
  for (var i = 0; i < n; i++) {
    var x = s2N(c.r() * 800), y = s2N(120 + c.r() * 480), d = 'M' + x + ' ' + y + 'h1.1v1.1h-1.1z';
    if (i % 2) d1 += d; else d2 += d;
  }
  b.add(s2Path(d1, c.P.ink, 'opacity=".16"'));
  b.add(s2Path(d2, '#ffffff', 'opacity=".07"'));
}
/* проекция: камера в точке (0, cam, 0), смотрит вдоль z */
function s2Proj(K, HZ, cam, cx) {
  return function (x, y, z) { return [(cx || 400) + x * K / z, HZ + (cam - y) * K / z]; };
}
/* коробка в проекции: ближняя грань z0, дальняя z1; возвращает строки путей граней */
function s2Box(P, x0, x1, y0, y1, z0, z1, cam) {
  var o = {};
  o.front = s2Poly([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)]);
  o.top = cam > y1 ? s2Poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)]) : '';
  if (x0 > 0) o.side = s2Poly([P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)]);
  else if (x1 < 0) o.side = s2Poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)]);
  else o.side = '';
  return o;
}
/* сетка окон: возвращает пути горящих и тёмных окон */
function s2Windows(c, x, y, cols, rows, w, h, gx, gy, pLit) {
  var lit = '', dark = '';
  for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
    var d = s2Rect(x + i * (w + gx), y + j * (h + gy), w, h);
    if (c.r() < pLit) lit += d; else dark += d;
  }
  return { lit: lit, dark: dark };
}
/* фонарь с ореолом */
function s2Lamp(b, x, y, r, k) {
  var c = b.c;
  if (!b.lampDef) { b.lampDef = 1; b.def(s2Rad(b.id('lg'), [[0, c.P.lit, 0.85], [0.3, c.P.lit, 0.25], [1, c.P.lit, 0]])); }
  b.add('<circle cx="' + s2N(x) + '" cy="' + s2N(y) + '" r="' + s2N(r * 7 * (k || 1)) + '" fill="' + b.url('lg') + '"/>');
  b.add('<circle cx="' + s2N(x) + '" cy="' + s2N(y) + '" r="' + s2N(Math.max(0.8, r)) + '" fill="#fff6e0"/>');
}
/* рябь: короткие горизонтальные штрихи */
function s2Ripples(c, y0, y1, n, x0, x1, len) {
  var d = '';
  for (var i = 0; i < n; i++) {
    var t = c.r(), y = y0 + (y1 - y0) * t * t, x = x0 + (x1 - x0) * c.r(), l = len * (0.3 + t) * (0.5 + c.r());
    d += 'M' + s2N(x) + ' ' + s2N(y) + 'h' + s2N(l) + 'v' + s2N(0.6 + t * 1.6) + 'h' + s2N(-l) + 'z';
  }
  return d;
}
/* дерево-кипарис */
function s2Cypress(x, yb, h, w) {
  return 'M' + s2N(x) + ' ' + s2N(yb - h) + 'C' + s2N(x + w * 0.9) + ' ' + s2N(yb - h * 0.7) + ' ' + s2N(x + w * 0.7) + ' ' + s2N(yb - h * 0.15) + ' ' + s2N(x + w * 0.25) + ' ' + s2N(yb) + 'L' + s2N(x - w * 0.25) + ' ' + s2N(yb) + 'C' + s2N(x - w * 0.7) + ' ' + s2N(yb - h * 0.15) + ' ' + s2N(x - w * 0.9) + ' ' + s2N(yb - h * 0.7) + ' ' + s2N(x) + ' ' + s2N(yb - h) + 'Z';
}
/* пальма */
function s2Palm(c, x, yb, h) {
  var tx = x + (c.r() - 0.5) * h * 0.25, ty = yb - h, d = 'M' + s2N(x - 2.2) + ' ' + yb + 'Q' + s2N(x + (tx - x) * 0.2) + ' ' + s2N(yb - h * 0.5) + ' ' + s2N(tx - 1) + ' ' + s2N(ty) + 'L' + s2N(tx + 1) + ' ' + s2N(ty) + 'Q' + s2N(x + (tx - x) * 0.2 + 2) + ' ' + s2N(yb - h * 0.5) + ' ' + s2N(x + 2.2) + ' ' + yb + 'Z';
  for (var i = 0; i < 8; i++) {
    var a = -Math.PI * (0.05 + 0.9 * i / 7) + (c.r() - 0.5) * 0.2, L = h * (0.32 + c.r() * 0.1);
    var ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.55 + L * 0.35;
    var mx = tx + Math.cos(a) * L * 0.5, my = ty + Math.sin(a) * L * 0.6 - L * 0.05;
    d += 'M' + s2N(tx) + ' ' + s2N(ty) + 'Q' + s2N(mx) + ' ' + s2N(my - 3) + ' ' + s2N(ex) + ' ' + s2N(ey) + 'Q' + s2N(mx) + ' ' + s2N(my + 2) + ' ' + s2N(tx) + ' ' + s2N(ty + 2) + 'Z';
  }
  return d;
}

/* ---------- 1. road ---------- */
SCN.road = function (c) {
  var b = s2B(c), P = c.P, v = c.v || 'trucks', n = s2Night(c);
  var HZ = 360, K = 150, cam = 1.6, Pr = s2Proj(K, HZ, cam, 400);
  s2Sun(b, 318, 336, 20, 330);
  b.add(s2Path(s2RidgeD(c, 352, 46, HZ + 2, 0.8), s2Mix(P.far, s2FogC(c), 0.35)));
  if (v === 'bus') {
    var cd = '', cw = '', x = 180;
    while (x < 640) {
      var w = 10 + c.r() * 22, h = 10 + c.r() * 34 * (1 - Math.abs(x - 410) / 400);
      if (Math.abs(x - 470) < 40) h += 26;
      cd += s2Rect(x, HZ - h, w, h + 2);
      for (var yy = HZ - h + 3; yy < HZ - 3; yy += 3.4) for (var xx = x + 2; xx < x + w - 2; xx += 3) if (c.r() < 0.18 + 0.4 * n) cw += s2Rect(xx, yy, 1.3, 1.4);
      x += w + c.r() * 3;
    }
    b.add(s2Path(cd, s2Mix(P.far, P.mid, 0.45)));
    b.add(s2Path(cw, P.lit, 'opacity="' + (0.45 + 0.5 * n) + '"'));
  }
  b.add(s2Path(s2RidgeD(c, HZ + 1, 7, HZ + 6, 3), s2Mix(P.mid, P.far, 0.3)));
  s2Fog(b, 'fg', HZ - 40, 60, 0.7);
  b.def(s2Lin(b.id('gr'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.4)], [0.3, P.mid], [1, P.near]]));
  b.add('<rect x="-20" y="' + (HZ + 2) + '" width="840" height="' + (600 - HZ) + '" fill="' + b.url('gr') + '"/>');
  var fd = '';
  for (var i = 0; i < 26; i++) { var zz = 3 + i * i * 0.9; fd += s2Poly([Pr(-400, 0, zz), Pr(-9, 0, zz), Pr(-9, 0, zz + 0.25 + zz * 0.01), Pr(-400, 0, zz + 0.25 + zz * 0.01)]); fd += s2Poly([Pr(9, 0, zz), Pr(400, 0, zz), Pr(400, 0, zz + 0.25 + zz * 0.01), Pr(9, 0, zz + 0.25 + zz * 0.01)]); }
  b.add(s2Path(fd, P.near, 'opacity=".35"'));
  b.def(s2Lin(b.id('rd'), 0, 0, 0, 1, [[0, s2Mix(P.far, P.sun, 0.25)], [0.12, s2Mix(P.mid, P.far, 0.2)], [1, s2Mix(P.ink, P.near, 0.5)]]));
  b.add(s2Path(s2Poly([Pr(-7.5, 0, 900), Pr(7.5, 0, 900), Pr(7.5, 0, 0.7), Pr(-7.5, 0, 0.7)]), b.url('rd')));
  b.def(s2Lin(b.id('rs'), 0, 0, 0, 1, [[0, P.sun, 0.55 - 0.3 * n], [0.4, P.sun, 0.12], [1, P.sun, 0]]));
  b.add(s2Path(s2Poly([Pr(-0.4, 0, 900), Pr(0.4, 0, 900), Pr(4, 0, 2), Pr(-4, 0, 2)]), b.url('rs')));
  var md = '', ed = '';
  for (var z = 2; z < 400; z += 9) {
    var l = 3; md += s2Poly([Pr(-3.6, 0, z), Pr(-3.4, 0, z), Pr(-3.4, 0, z + l), Pr(-3.6, 0, z + l)]); md += s2Poly([Pr(3.4, 0, z), Pr(3.6, 0, z), Pr(3.6, 0, z + l), Pr(3.4, 0, z + l)]);
  }
  ed += s2Poly([Pr(-0.25, 0, 900), Pr(-0.1, 0, 900), Pr(-0.1, 0, 1), Pr(-0.25, 0, 1)]) + s2Poly([Pr(0.1, 0, 900), Pr(0.25, 0, 900), Pr(0.25, 0, 1), Pr(0.1, 0, 1)]);
  ed += s2Poly([Pr(-7.1, 0, 900), Pr(-6.95, 0, 900), Pr(-6.95, 0, 1), Pr(-7.1, 0, 1)]) + s2Poly([Pr(6.95, 0, 900), Pr(7.1, 0, 900), Pr(7.1, 0, 1), Pr(6.95, 0, 1)]);
  var mk = s2Mix(P.sky[P.sky.length - 1], '#ffffff', 0.5);
  b.add(s2Path(md, mk, 'opacity=".55"'));
  b.add(s2Path(ed, s2Mix(mk, P.lit, 0.5), 'opacity=".6"'));
  /* отбойники */
  var gd = '', pd = '';
  [-7.9, 7.9].forEach(function (gx) {
    gd += s2Poly([Pr(gx, 0.55, 900), Pr(gx, 0.85, 900), Pr(gx, 0.85, 1.1), Pr(gx, 0.55, 1.1)]);
    for (var z2 = 1.5; z2 < 240; z2 += 4) pd += s2Poly([Pr(gx - 0.05, 0, z2), Pr(gx + 0.05, 0, z2), Pr(gx + 0.05, 0.6, z2), Pr(gx - 0.05, 0.6, z2)]);
  });
  b.add(s2Path(pd, P.ink, 'opacity=".75"'));
  b.add(s2Path(gd, s2Mix(P.mid, P.sun, 0.25)));
  b.add(s2Path(s2Poly([Pr(-7.9, 0.82, 900), Pr(-7.9, 0.86, 900), Pr(-7.9, 0.86, 1.1), Pr(-7.9, 0.82, 1.1)]) + s2Poly([Pr(7.9, 0.82, 900), Pr(7.9, 0.86, 900), Pr(7.9, 0.86, 1.1), Pr(7.9, 0.82, 1.1)]), P.sun, 'opacity=".5"'));
  /* фонари */
  var ld = '', heads = [];
  for (var k2 = 0; k2 < 7; k2++) {
    var zl = 6 + k2 * k2 * 4.2 + k2 * 6;
    [-10, 10].forEach(function (lx) {
      var s = lx > 0 ? 1 : -1, a = Pr(lx, 0, zl), t = Pr(lx, 10, zl), e = Pr(lx - s * 2.6, 10.3, zl), w = Math.max(0.6, 0.12 * K / zl);
      ld += s2Poly([[a[0] - w, a[1]], [a[0] + w, a[1]], [t[0] + w * 0.6, t[1]], [t[0] - w * 0.6, t[1]]]);
      ld += 'M' + s2Pt(t) + 'Q' + s2N((t[0] + e[0]) / 2) + ' ' + s2N(e[1] - 2 * K / zl * 0.1) + ' ' + s2Pt(e) + 'L' + s2N(e[0]) + ' ' + s2N(e[1] + w * 0.9) + 'Q' + s2N((t[0] + e[0]) / 2) + ' ' + s2N(e[1]) + ' ' + s2N(t[0]) + ' ' + s2N(t[1] + w) + 'Z';
      heads.push([e[0], e[1] + w, 0.25 * K / zl]);
    });
  }
  b.add(s2Path(ld, P.ink));
  var lk = 0.35 + 0.65 * n;
  heads.forEach(function (h) { s2Lamp(b, h[0], h[1], h[2], lk); });
  /* машины */
  var sideC = s2Mix(P.near, P.mid, 0.35), rearC = s2Mix(P.ink, P.near, 0.6), rim = s2Mix(P.sun, '#ffffff', 0.2);
  function vehicle(x0, z0, L, H, kind) {
    var x1 = x0 + 2.55, bx = s2Box(Pr, x0, x1, 0.95, H, z0, z0 + L, cam), out = '';
    var wd = '', i3;
    var axles = kind === 'bus' ? [1.8, L - 2.6] : [1.2, 2.5, 3.8, L + 3.2];
    axles.forEach(function (az) { var pp = Pr(x0 + 0.05, 0.5, z0 + az), r = 0.52 * K / (z0 + az); wd += 'M' + s2N(pp[0] - r * 0.25) + ' ' + s2N(pp[1]) + 'a' + s2N(r * 0.25) + ' ' + s2N(r) + ' 0 1 0 0.1 0z'; });
    if (kind !== 'bus') {
      var cab = s2Box(Pr, x0 + 0.05, x1 - 0.05, 0.95, H - 0.6, z0 + L + 0.6, z0 + L + 3, cam);
      out += s2Path(cab.side, sideC) + s2Path(cab.top, rearC);
    }
    out += s2Path(bx.side, sideC) + s2Path(bx.top, s2Mix(sideC, P.sun, 0.25)) + s2Path(bx.front, rearC);
    var u = s2Poly([Pr(x0 + 0.15, 0, z0 + 0.2), Pr(x1 - 0.15, 0, z0 + 0.2), Pr(x1 - 0.15, 0.95, z0 + 0.2), Pr(x0 + 0.15, 0.95, z0 + 0.2)]);
    out += s2Path(u + wd, P.ink);
    out += s2Line('M' + s2Pt(Pr(x0, H, z0)) + 'L' + s2Pt(Pr(x0, H, z0 + L)), rim, s2N(Math.max(0.6, 12 / z0)), 'opacity=".7"');
    if (kind === 'bus') {
      var wl = '';
      for (i3 = 0; i3 < 5; i3++) { var za = z0 + 1 + i3 * 2.1; wl += s2Poly([Pr(x0, 1.5, za), Pr(x0, 2.75, za), Pr(x0, 2.75, za + 1.8), Pr(x0, 1.5, za + 1.8)]); }
      out += s2Path(wl, P.lit, 'opacity="' + (0.55 + 0.4 * n) + '"');
      out += s2Path(s2Poly([Pr(x0 + 0.25, 1.8, z0), Pr(x1 - 0.25, 1.8, z0), Pr(x1 - 0.25, 2.8, z0), Pr(x0 + 0.25, 2.8, z0)]), s2Mix(P.lit, rearC, 0.45), 'opacity=".8"');
    } else {
      var rb = '';
      for (i3 = 1; i3 < 4; i3++) { var xa = x0 + i3 * 2.55 / 4; rb += 'M' + s2Pt(Pr(xa, 1.0, z0)) + 'L' + s2Pt(Pr(xa, H - 0.1, z0)); }
      out += s2Line(rb, P.ink, s2N(Math.max(0.4, 6 / z0)), 'opacity=".5"');
    }
    var tl = Pr(x0 + 0.2, 1.15, z0), tr = Pr(x1 - 0.45, 1.15, z0), tw = 0.25 * K / z0, th = 0.12 * K / z0;
    out += s2Path(s2Rect(tl[0], tl[1] - th, tw, th) + s2Rect(tr[0], tr[1] - th, tw, th), '#ff4a3a');
    b.def(s2Rad(b.id('tg' + s2N(z0)), [[0, '#ff4030', 0.55], [1, '#ff4030', 0]]));
    out += '<ellipse cx="' + s2N((tl[0] + tr[0] + tw) / 2) + '" cy="' + s2N(tl[1]) + '" rx="' + s2N(tw * 7) + '" ry="' + s2N(tw * 2.2) + '" fill="' + b.url('tg' + s2N(z0)) + '"/>';
    return out;
  }
  if (v === 'bus') {
    var sd = '', sg = '';
    [16, 52].forEach(function (zs) {
      var r1 = s2Box(Pr, 9.2, 10.6, 2.6, 2.8, zs, zs + 5, cam);
      sd += r1.front + r1.side + r1.top;
      sd += s2Poly([Pr(10.5, 0, zs), Pr(10.6, 0, zs), Pr(10.6, 2.6, zs), Pr(10.5, 2.6, zs)]) + s2Poly([Pr(10.5, 0, zs + 5), Pr(10.6, 0, zs + 5), Pr(10.6, 2.6, zs + 5), Pr(10.5, 2.6, zs + 5)]);
      sg += s2Poly([Pr(10.55, 0.3, zs), Pr(10.55, 2.5, zs), Pr(10.55, 2.5, zs + 5), Pr(10.55, 0.3, zs + 5)]);
      sd += s2Poly([Pr(8.3, 0, zs - 1.4), Pr(9.3, 0, zs - 1.4), Pr(9.3, 0.1, zs + 6), Pr(8.3, 0.1, zs + 6)]);
    });
    b.add(s2Path(sg, P.lit, 'opacity="' + (0.4 + 0.45 * n) + '"'));
    b.add(s2Path(sd, P.ink));
    b.add(vehicle(-3.5 - 1.25, 70, 11, 3.0, 'bus'));
    b.add(vehicle(0.55, 6.4, 12, 3.1, 'bus'));
  } else {
    var on = Pr(-3.5, 0.9, 95);
    b.add(vehicle(0.55, 58, 13.6, 4.0, 'truck'));
    b.add(vehicle(4.0, 21, 13.6, 4.0, 'truck'));
    b.add(vehicle(0.55, 6.2, 13.6, 4.0, 'truck'));
    s2Lamp(b, on[0] - 4, on[1], 1.1, 1.2); s2Lamp(b, on[0] + 4, on[1], 1.1, 1.2);
  }
  s2Grain(b, 260);
  return b.out();
};

/* ---------- 2. warehouse ---------- */
SCN.warehouse = function (c) {
  var v = c.v || 'racks';
  if (v === 'dock' || v === 'store') return s2Yard3(c, v);
  return s2Racks(c);
};
function s2Racks(c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 345, K = 230, cam = 1.8, Pr = s2Proj(K, HZ, cam, 400);
  var zEnd = 21, ceil = 11.5, AW = 2.4;
  var gate = [Pr(-4, 0, zEnd), Pr(4, 0, zEnd), Pr(4, 6.2, zEnd), Pr(-4, 6.2, zEnd)];
  /* стены и потолок с проёмом ворот (небо движка видно в проёме) */
  var wall = 'M-20 -20H820V620H-20Z' + 'M' + s2Pt(gate[0]) + 'L' + s2Pt(gate[3]) + 'L' + s2Pt(gate[2]) + 'L' + s2Pt(gate[1]) + 'Z';
  b.def(s2Lin(b.id('wl'), 0, 0, 0, 1, [[0, P.ink], [0.5, s2Mix(P.ink, P.near, 0.7)], [1, P.ink]]));
  b.add(s2Path(wall, b.url('wl'), 'fill-rule="evenodd"'));
  /* двор за воротами: земля и дымка */
  var g0 = gate[0], g2 = gate[2];
  b.add(s2Path(s2Rect(g0[0], HZ, g2[0] - g0[0], g0[1] - HZ), s2Mix(P.mid, P.far, 0.4)));
  b.add(s2Path(s2Rect(g0[0], HZ - 6, 18, 6) + s2Rect(g0[0] + 50, HZ - 9, 28, 9), s2Mix(P.far, P.mid, 0.3)));
  /* сияние от ворот */
  b.def(s2Rad(b.id('gg'), [[0, P.sun, 0.55 - 0.3 * n], [0.35, P.sun, 0.18], [1, P.sun, 0]]));
  b.add('<ellipse cx="400" cy="' + s2N((g0[1] + g2[1]) / 2) + '" rx="330" ry="230" fill="' + b.url('gg') + '"/>');
  /* торцевая стена вокруг ворот */
  b.add(s2Path(s2Poly([Pr(-AW - 6, 0, zEnd), Pr(-4, 0, zEnd), Pr(-4, 6.2, zEnd), Pr(4, 6.2, zEnd), Pr(4, 0, zEnd), Pr(AW + 6, 0, zEnd), Pr(AW + 6, ceil, zEnd), Pr(-AW - 6, ceil, zEnd)]), s2Mix(P.near, P.mid, 0.25)));
  b.add(s2Line('M' + s2Pt(Pr(-4, 6.2, zEnd)) + 'L' + s2Pt(Pr(4, 6.2, zEnd)) + 'M' + s2Pt(Pr(-4, 6.8, zEnd)) + 'L' + s2Pt(Pr(4, 6.8, zEnd)), P.ink, 2));
  /* пол */
  b.def(s2Lin(b.id('fl'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sun, 0.2)], [0.25, s2Mix(P.near, P.mid, 0.4)], [1, s2Mix(P.ink, P.near, 0.4)]]));
  b.add(s2Path(s2Poly([Pr(-AW - 6, 0, zEnd), Pr(AW + 6, 0, zEnd), Pr(AW + 6, 0, 0.6), Pr(-AW - 6, 0, 0.6)]), b.url('fl')));
  b.def(s2Lin(b.id('fr'), 0, 0, 0, 1, [[0, P.sun, 0.6 - 0.3 * n], [1, P.sun, 0]]));
  b.add(s2Path(s2Poly([Pr(-3.2, 0, zEnd), Pr(3.2, 0, zEnd), Pr(2.2, 0, 2), Pr(-2.2, 0, 2)]), b.url('fr')));
  var yl = s2Poly([Pr(-AW + 0.15, 0, zEnd), Pr(-AW + 0.3, 0, zEnd), Pr(-AW + 0.3, 0, 0.8), Pr(-AW + 0.15, 0, 0.8)]) + s2Poly([Pr(AW - 0.3, 0, zEnd), Pr(AW - 0.15, 0, zEnd), Pr(AW - 0.15, 0, 0.8), Pr(AW - 0.3, 0, 0.8)]);
  b.add(s2Path(yl, s2Mix(P.lit, P.acc, 0.3), 'opacity=".55"'));
  /* потолок: фермы и светильники */
  var tr = '';
  for (var z = 2; z < zEnd; z += 2.4) tr += 'M' + s2Pt(Pr(-AW - 6, ceil, z)) + 'L' + s2Pt(Pr(AW + 6, ceil, z));
  b.add(s2Line(tr, s2Mix(P.near, P.mid, 0.3), 1.4, 'opacity=".7"'));
  var lp = '';
  for (z = 2.5; z < zEnd; z += 2.4) lp += s2Poly([Pr(-0.5, ceil - 0.1, z), Pr(0.5, ceil - 0.1, z), Pr(0.5, ceil - 0.1, z + 1.2), Pr(-0.5, ceil - 0.1, z + 1.2)]);
  b.add(s2Path(lp, '#fff4dc', 'opacity=".9"'));
  /* стеллажи по обе стороны прохода */
  var levels = [0.12, 1.85, 3.6, 5.35, 7.1, 8.85], bay = 2.7;
  var beam = '', up = '', pal1 = '', pal2 = '', pal3 = '', pbase = '', cap = '';
  [-1, 1].forEach(function (s) {
    var x = s * AW;
    levels.forEach(function (ly) {
      beam += s2Poly([Pr(x, ly + 0.0, 0.9), Pr(x, ly + 0.0, zEnd - 1), Pr(x, ly + 0.14, zEnd - 1), Pr(x, ly + 0.14, 0.9)]);
    });
    for (var zb = 0.9; zb < zEnd - 1; zb += bay) {
      var a = Pr(x, 0, zb), t = Pr(x, 10.3, zb), w = Math.max(0.7, 0.09 * K / zb);
      up += s2Rect(a[0] - w / 2, t[1], w, a[1] - t[1]);
      levels.forEach(function (ly, li) {
        if (li === levels.length - 1) return;
        if (c.r() < 0.14) return;
        var z0 = zb + 0.2, z1 = zb + bay - 0.2, top = ly + 0.3 + 1.0 + c.r() * 0.3, pick = c.r();
        var face = s2Poly([Pr(x, ly + 0.28, z0), Pr(x, top, z0), Pr(x, top, z1), Pr(x, ly + 0.28, z1)]);
        if (pick < 0.45) pal1 += face; else if (pick < 0.8) pal2 += face; else pal3 += face;
        pbase += s2Poly([Pr(x, ly + 0.14, z0), Pr(x, ly + 0.28, z0), Pr(x, ly + 0.28, z1), Pr(x, ly + 0.14, z1)]);
        cap += 'M' + s2Pt(Pr(x, top, z0)) + 'L' + s2Pt(Pr(x, top, z1));
        var zm = (z0 + z1) / 2; cap += 'M' + s2Pt(Pr(x, ly + 0.3, zm)) + 'L' + s2Pt(Pr(x, top, zm));
      });
    }
  });
  var box = s2Mix(P.acc, P.near, 0.55);
  b.add(s2Path(pal1, box));
  b.add(s2Path(pal2, s2Mix(box, P.sun, 0.18)));
  b.add(s2Path(pal3, s2Mix(P.far, P.near, 0.4)));
  b.add(s2Line(cap, s2Mix(P.sun, '#ffffff', 0.3), 0.7, 'opacity=".35"'));
  b.add(s2Path(pbase, P.ink, 'opacity=".8"'));
  b.add(s2Path(beam, s2Mix(P.acc, P.ink, 0.25)));
  b.add(s2Path(up, s2Mix(P.ink, P.near, 0.3)));
  /* дымка вдоль прохода */
  b.def(s2Rad(b.id('hz'), [[0, s2FogC(c), 0.5], [1, s2FogC(c), 0]]));
  b.add('<ellipse cx="400" cy="' + (HZ - 10) + '" rx="120" ry="110" fill="' + b.url('hz') + '"/>');
  /* погрузчик против света */
  var fz = 8.5, fx = 0.35, F = function (x, y, z) { return Pr(fx + x, y, fz + z); };
  var fk = '';
  fk += s2Poly([F(-0.6, 0.25, 0), F(0.6, 0.25, 0), F(0.6, 1.25, 0), F(0.35, 1.4, 0), F(-0.35, 1.4, 0), F(-0.6, 1.25, 0)]);
  fk += s2Poly([F(-0.55, 1.4, 0.2), F(-0.48, 1.4, 0.2), F(-0.48, 2.25, 0.4), F(-0.55, 2.25, 0.4)]);
  fk += s2Poly([F(0.48, 1.4, 0.2), F(0.55, 1.4, 0.2), F(0.55, 2.25, 0.4), F(0.48, 2.25, 0.4)]);
  fk += s2Poly([F(-0.58, 2.2, 0.4), F(0.58, 2.2, 0.4), F(0.58, 2.3, 0.4), F(-0.58, 2.3, 0.4)]);
  fk += s2Poly([F(-0.5, 0, 0.1), F(-0.25, 0, 0.1), F(-0.25, 0.55, 0.1), F(-0.5, 0.55, 0.1)]) + s2Poly([F(0.25, 0, 0.1), F(0.5, 0, 0.1), F(0.5, 0.55, 0.1), F(0.25, 0.55, 0.1)]);
  fk += s2Poly([F(-0.4, 0.2, 2.2), F(-0.32, 0.2, 2.2), F(-0.32, 3.4, 2.2), F(-0.4, 3.4, 2.2)]) + s2Poly([F(0.32, 0.2, 2.2), F(0.4, 0.2, 2.2), F(0.4, 3.4, 2.2), F(0.32, 3.4, 2.2)]);
  b.add(s2Path(fk, P.ink));
  b.add(s2Path(s2Poly([F(-0.6, 1.9, 2.3), F(0.6, 1.9, 2.3), F(0.6, 2.75, 2.3), F(-0.6, 2.75, 2.3)]), s2Mix(P.ink, box, 0.35)));
  b.add(s2Line('M' + s2Pt(F(-0.6, 2.75, 2.3)) + 'L' + s2Pt(F(0.6, 2.75, 2.3)) + 'M' + s2Pt(F(-0.6, 1.4, 0)) + 'L' + s2Pt(F(-0.6, 0.25, 0)), P.sun, 1, 'opacity=".6"'));
  var bl = F(0.42, 2.33, 0.4);
  b.add('<circle cx="' + s2N(bl[0]) + '" cy="' + s2N(bl[1]) + '" r="2.2" fill="' + s2Mix(P.acc, P.lit, 0.5) + '"/>');
  s2Grain(b, 220);
  return b.out();
}
function s2Dock(c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 340, K = 400, cam = 5.5, Pr = s2Proj(K, HZ, cam, 400), ZB = 30;
  s2Sun(b, 660, 300, 16, 280, 0.9);
  b.add(s2Path(s2RidgeD(c, 330, 40, 360, 0.9), s2Mix(P.far, s2FogC(c), 0.3)));
  s2Fog(b, 'f1', 280, 80, 0.6);
  var gL = Pr(-48, 0, ZB), gR = Pr(48, 0, ZB), rL = Pr(-48, 12, ZB);
  b.def(s2Lin(b.id('yd'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.3)], [1, P.near]]));
  b.add('<rect x="-20" y="' + s2N(gL[1] - 30) + '" width="840" height="' + s2N(640 - gL[1]) + '" fill="' + b.url('yd') + '"/>');
  /* корпус */
  b.def(s2Lin(b.id('bw'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.35)], [1, s2Mix(P.near, P.mid, 0.3)]]));
  b.add(s2Path(s2Rect(gL[0], rL[1], gR[0] - gL[0], gL[1] - rL[1]), b.url('bw')));
  var side = s2Poly([Pr(48, 0, ZB), Pr(48, 12, ZB), Pr(48, 12, ZB + 60), Pr(48, 0, ZB + 60)]);
  b.add(s2Path(side, s2Mix(P.near, P.mid, 0.15)));
  b.add(s2Path(s2Rect(gL[0], rL[1] - 3, gR[0] - gL[0], 3), s2Mix(P.sun, P.far, 0.4), 'opacity=".8"'));
  var pan = '';
  for (var x = -48; x < 48; x += 1.5) { var p = Pr(x, 0, ZB); pan += 'M' + s2N(p[0]) + ' ' + s2N(rL[1]) + 'V' + s2N(p[1] - 60); }
  b.add(s2Line(pan, P.near, 0.5, 'opacity=".35"'));
  var sg = Pr(-12, 10.2, ZB), sg2 = Pr(12, 9.2, ZB);
  b.add(s2Path(s2Rect(sg[0], sg[1], sg2[0] - sg[0], sg2[1] - sg[1]), s2Mix(P.lit, '#ffffff', 0.55), 'opacity=".9"'));
  b.def(s2Rad(b.id('sh'), [[0, P.lit, 0.35], [1, P.lit, 0]]));
  b.add('<ellipse cx="400" cy="' + s2N(sg[1] + 4) + '" rx="150" ry="22" fill="' + b.url('sh') + '"/>');
  /* ворота */
  var dl = '', dc = '', dr = '', lamps = [], trucks = [];
  for (var i = 0; i < 16; i++) {
    var dx = -44 + i * 5.6, a = Pr(dx, 1.2, ZB), t = Pr(dx + 3, 4.6, ZB);
    var open = c.r() < 0.6;
    if (open) dl += s2Rect(a[0], t[1], t[0] - a[0], a[1] - t[1]); else { dc += s2Rect(a[0], t[1], t[0] - a[0], a[1] - t[1]); for (var k = 1; k < 7; k++) dr += 'M' + s2N(a[0]) + ' ' + s2N(t[1] + k * (a[1] - t[1]) / 7) + 'H' + s2N(t[0]); }
    var lb = Pr(dx + 1.5, 5.1, ZB); lamps.push(lb);
    if (c.r() < 0.5 && Math.abs(dx + 1.5) < 24 && Math.abs(dx + 1.5) > 2) trucks.push(dx + 0.25);
  }
  b.add(s2Path(dl, P.lit, 'opacity="' + (0.7 + 0.3 * n) + '"'));
  b.add(s2Path(dc, s2Mix(P.far, P.near, 0.4)));
  b.add(s2Line(dr, P.near, 0.6, 'opacity=".6"'));
  b.add(s2Path(s2Rect(gL[0], Pr(0, 1.2, ZB)[1], gR[0] - gL[0], 4), P.ink, 'opacity=".7"'));
  var ld = '';
  lamps.forEach(function (l) { ld += s2Rect(l[0] - 3, l[1] - 1, 6, 1.6); });
  b.add(s2Path(ld, '#fff4dc'));
  /* фуры у рамп */
  trucks.sort(function (a2, b2) { return Math.abs(b2) - Math.abs(a2); });
  var sideC = s2Mix(P.near, P.mid, 0.3), topC = s2Mix(P.mid, P.sun, 0.2), frontC = s2Mix(P.ink, P.near, 0.5);
  trucks.forEach(function (tx) {
    var t1 = s2Box(Pr, tx, tx + 2.5, 1.2, 4.1, 16.5, ZB, cam), cb = s2Box(Pr, tx + 0.05, tx + 2.45, 0.9, 3.7, 14, 16.4, cam);
    b.add(s2Path(t1.side, sideC) + s2Path(t1.top, topC) + s2Path(t1.front, frontC));
    b.add(s2Path(cb.side, sideC) + s2Path(cb.top, topC) + s2Path(cb.front, s2Mix(frontC, P.mid, 0.2)));
    var w1 = Pr(tx + 0.25, 2.4, 14), w2 = Pr(tx + 2.25, 3.4, 14), h1 = Pr(tx + 0.3, 1.25, 14), h2 = Pr(tx + 2.0, 1.25, 14);
    b.add(s2Path(s2Rect(w1[0], w2[1], w2[0] - w1[0], w1[1] - w2[1]), s2Mix(P.sky[2], P.near, 0.35)) + s2Path(s2Rect(h1[0], h1[1] - 4, 8, 4) + s2Rect(h2[0], h2[1] - 4, 8, 4), '#fff0cc', 'opacity="' + (0.5 + 0.5 * n) + '"'));
  });
  /* разметка площадки */
  var pk = '';
  for (var j = -12; j <= 12; j++) pk += 'M' + s2Pt(Pr(j * 5.6 - 2.8 + 2, 0, ZB - 2)) + 'L' + s2Pt(Pr(j * 5.6 - 2.8 + 2, 0, 6));
  b.add(s2Line(pk, s2Mix(P.sky[P.sky.length - 1], '#ffffff', 0.4), 0.9, 'opacity=".3"'));
  /* мачты освещения */
  var md = '', hs = [];
  [-17, 18].forEach(function (mx) {
    var z = 12 + c.r() * 2, a = Pr(mx, 0, z), t = Pr(mx, 16, z);
    md += s2Rect(a[0] - 1.2, t[1], 2.4, a[1] - t[1]) + s2Rect(t[0] - 9, t[1] - 2, 18, 2.2);
    hs.push([t[0] - 6, t[1] + 1.4]); hs.push([t[0], t[1] + 1.4]); hs.push([t[0] + 6, t[1] + 1.4]);
  });
  b.add(s2Path(md, P.ink));
  hs.forEach(function (h) { s2Lamp(b, h[0], h[1], 1.6, 0.5 + 0.7 * n); });
  b.add(s2Path(s2RidgeD(c, 560, 18, 620, 2), P.ink, 'opacity=".55"'));
  s2Grain(b, 220);
  return b.out();
}
function s2Store(c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 335, K = 380, cam = 4.2, Pr = s2Proj(K, HZ, cam, 400), ZB = 34;
  s2Sun(b, 170, 318, 17, 260, 0.9);
  b.add(s2Path(s2RidgeD(c, 350, 26, 370, 1.4), s2Mix(P.far, s2FogC(c), 0.3)));
  s2Fog(b, 'f1', 300, 70, 0.6);
  var gL = Pr(-55, 0, ZB), gR = Pr(55, 0, ZB), top = Pr(0, 13, ZB);
  b.def(s2Lin(b.id('pk'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.25)], [1, s2Mix(P.near, P.ink, 0.3)]]));
  b.add('<rect x="-20" y="' + s2N(gL[1] - 20) + '" width="840" height="' + s2N(640 - gL[1]) + '" fill="' + b.url('pk') + '"/>');
  b.def(s2Lin(b.id('fc'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sun, 0.15)], [1, s2Mix(P.near, P.mid, 0.4)]]));
  b.add(s2Path(s2Rect(gL[0], top[1], gR[0] - gL[0], gL[1] - top[1]), b.url('fc')));
  var pan = '';
  for (var x = -55; x <= 55; x += 2.2) { var p = Pr(x, 0, ZB); pan += 'M' + s2N(p[0]) + ' ' + s2N(top[1] + 2) + 'V' + s2N(p[1]); }
  b.add(s2Line(pan, P.near, 0.5, 'opacity=".3"'));
  b.add(s2Path(s2Rect(gL[0], top[1], gR[0] - gL[0], 2.5), s2Mix(P.sun, P.far, 0.3), 'opacity=".7"'));
  /* вход: стеклянный объём с козырьком */
  var e0 = Pr(-9, 0, ZB - 0.2), e1 = Pr(9, 7.5, ZB - 0.2);
  b.add(s2Path(s2Rect(e0[0], e1[1], e1[0] - e0[0], e0[1] - e1[1]), s2Mix(P.lit, '#ffffff', 0.25), 'opacity="' + (0.65 + 0.3 * n) + '"'));
  var mul = '';
  for (x = -9; x <= 9; x += 1.5) { var q = Pr(x, 0, ZB - 0.2); mul += 'M' + s2N(q[0]) + ' ' + s2N(e1[1]) + 'V' + s2N(q[1]); }
  mul += 'M' + s2N(e0[0]) + ' ' + s2N(Pr(0, 3.2, ZB)[1]) + 'H' + s2N(e1[0]);
  b.add(s2Line(mul, s2Mix(P.near, P.ink, 0.4), 1));
  var cn = s2Box(Pr, -12, 12, 4.2, 4.9, ZB - 7, ZB - 0.2, cam);
  b.add(s2Path(cn.top, s2Mix(P.mid, P.sun, 0.15)) + s2Path(cn.front, s2Mix(P.near, P.ink, 0.3)));
  var un = Pr(-12, 4.2, ZB - 7), un2 = Pr(12, 4.2, ZB - 7);
  b.add(s2Path(s2Rect(un[0], un[1] - 1, un2[0] - un[0], 1.6), '#fff4dc', 'opacity=".9"'));
  b.def(s2Rad(b.id('eg'), [[0, P.lit, 0.45], [1, P.lit, 0]]));
  b.add('<ellipse cx="400" cy="' + s2N(e0[1] + 10) + '" rx="190" ry="40" fill="' + b.url('eg') + '"/>');
  var sg = Pr(-16, 11.6, ZB), sg2 = Pr(16, 9.8, ZB);
  b.add(s2Path(s2Rect(sg[0], sg[1], sg2[0] - sg[0], sg2[1] - sg[1]), s2Mix(P.lit, '#ffffff', 0.6)));
  b.def(s2Rad(b.id('sh'), [[0, P.lit, 0.4], [1, P.lit, 0]]));
  b.add('<ellipse cx="400" cy="' + s2N((sg[1] + sg2[1]) / 2) + '" rx="200" ry="26" fill="' + b.url('sh') + '"/>');
  var wb = '';
  [-40, -28, 22, 34].forEach(function (wx) { var a = Pr(wx, 2, ZB), t = Pr(wx + 7, 3.4, ZB); wb += s2Rect(a[0], t[1], t[0] - a[0], a[1] - t[1]); });
  b.add(s2Path(wb, P.lit, 'opacity="' + (0.35 + 0.5 * n) + '"'));
  /* тележки у входа */
  var cr = '';
  for (var i = 0; i < 9; i++) { var cp = Pr(13 + i * 0.55, 0, ZB - 4); cr += 'M' + s2N(cp[0]) + ' ' + s2N(cp[1]) + 'l1.4 -5h5.6l-1 4.2h-5'; }
  b.add(s2Line(cr, s2Mix(P.sun, P.far, 0.3), 0.7, 'opacity=".8"'));
  /* парковка: разметка и машины */
  var st = '';
  for (var row = 0; row < 3; row++) {
    var zr = 27 - row * 8;
    for (var j = -16; j <= 16; j++) st += 'M' + s2Pt(Pr(j * 2.7, 0, zr)) + 'L' + s2Pt(Pr(j * 2.7, 0, zr - 5));
  }
  b.add(s2Line(st, s2Mix(P.sky[P.sky.length - 1], '#ffffff', 0.5), 0.8, 'opacity=".35"'));
  var carD = '', carT = '', carG = '';
  for (row = 0; row < 2; row++) {
    zr = 27 - row * 8;
    for (j = -16; j < 16; j++) {
      if (c.r() < 0.62 || Math.abs(j + 0.5) < 3.5 && row < 2) continue;
      var cp = Pr(j * 2.7 + 1.35, 0.15, zr - 0.3), k = K / zr, cx = cp[0], cy = cp[1];
      carD += 'M' + s2N(cx - 0.92 * k) + ' ' + s2N(cy) + 'v' + s2N(-0.62 * k) + 'q0 ' + s2N(-0.12 * k) + ' ' + s2N(0.12 * k) + ' ' + s2N(-0.16 * k) + 'l' + s2N(0.16 * k) + ' ' + s2N(-0.42 * k) + 'q' + s2N(0.04 * k) + ' ' + s2N(-0.06 * k) + ' ' + s2N(0.12 * k) + ' ' + s2N(-0.06 * k) + 'h' + s2N(0.88 * k) + 'q' + s2N(0.08 * k) + ' 0 ' + s2N(0.12 * k) + ' ' + s2N(0.06 * k) + 'l' + s2N(0.16 * k) + ' ' + s2N(0.42 * k) + 'q' + s2N(0.12 * k) + ' ' + s2N(0.04 * k) + ' ' + s2N(0.12 * k) + ' ' + s2N(0.16 * k) + 'v' + s2N(0.62 * k) + 'z';
      carG += 'M' + s2N(cx - 0.58 * k) + ' ' + s2N(cy - 0.8 * k) + 'l' + s2N(0.14 * k) + ' ' + s2N(-0.36 * k) + 'h' + s2N(0.88 * k) + 'l' + s2N(0.14 * k) + ' ' + s2N(0.36 * k) + 'z';
      carT += s2Rect(cx - 0.82 * k, cy - 0.62 * k, 0.22 * k, 0.09 * k) + s2Rect(cx + 0.6 * k, cy - 0.62 * k, 0.22 * k, 0.09 * k);
    }
  }
  b.add(s2Path(carD, s2Mix(P.ink, P.near, 0.45)));
  b.add(s2Path(carG, s2Mix(P.sky[1], P.near, 0.55), 'opacity=".8"'));
  b.add(s2Path(carT, '#ff4a3a', 'opacity=".85"'));
  /* фонари парковки */
  var md = '', hs = [];
  [-15, 15].forEach(function (mx) {
    var z = 20, a = Pr(mx, 0, z), t = Pr(mx, 10, z);
    md += s2Rect(a[0] - 1, t[1], 2, a[1] - t[1]) + s2Rect(t[0] - 7, t[1] - 1.5, 14, 1.8);
    hs.push([t[0] - 5, t[1] + 1]); hs.push([t[0] + 5, t[1] + 1]);
  });
  b.add(s2Path(md, P.ink));
  hs.forEach(function (h) { s2Lamp(b, h[0], h[1], 1.4, 0.5 + 0.7 * n); });
  s2Grain(b, 220);
  return b.out();
}

/* ---------- 3. sea ---------- */
SCN.sea = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 372, sx = 548;
  s2Sun(b, sx, HZ - 16, 19, 340, 1.1);
  b.add(s2Path(s2RidgeD(c, HZ, 22, HZ + 1, 1.2).replace(/L(\d+) /g, function (m, x) { return m; }), s2Mix(P.far, s2FogC(c), 0.4), 'opacity=".9"'));
  s2Fog(b, 'f1', HZ - 50, 60, 0.6);
  b.def(s2Lin(b.id('sw'), 0, 0, 0, 1, [[0, s2Mix(P.sky[P.sky.length - 1], P.far, 0.35)], [0.25, s2Mix(P.far, P.mid, 0.5)], [1, s2Mix(P.near, P.ink, 0.3)]]));
  b.add('<rect x="-20" y="' + HZ + '" width="840" height="' + (620 - HZ) + '" fill="' + b.url('sw') + '"/>');
  /* дорожка света */
  b.def(s2Lin(b.id('pt'), 0, 0, 0, 1, [[0, P.sun, 0.6 - 0.25 * n], [1, P.sun, 0.05]]));
  b.add(s2Path('M' + (sx - 14) + ' ' + HZ + 'L' + (sx + 14) + ' ' + HZ + 'L' + (sx + 120) + ' 600L' + (sx - 120) + ' 600Z', b.url('pt'), 'opacity=".55"'));
  var gl = '';
  for (var i = 0; i < 170; i++) {
    var t = c.r(), y = HZ + 2 + (228) * t * t, spread = 14 + 110 * t * t, x = sx + (c.r() + c.r() - 1) * spread, l = 3 + t * 22 * c.r();
    gl += s2Rect(x - l / 2, y, l, 0.7 + t * 1.6);
  }
  b.add(s2Path(gl, s2Mix(P.sun, '#ffffff', 0.4), 'opacity=".75"'));
  /* слои волн */
  for (var L = 0; L < 4; L++) {
    var y0 = HZ + 18 + L * L * 14 + L * 12, amp = 1.2 + L * 1.6, d = 'M-20 ' + (y0 + 40), p = c.r() * 6;
    for (var x = -20; x <= 820; x += 8) d += 'L' + x + ' ' + s2N(y0 + Math.sin(x * (0.06 - L * 0.01) + p) * amp + Math.sin(x * 0.021 + p * 2) * amp * 0.8);
    d += 'L820 ' + (y0 + 40) + 'Z';
    b.add(s2Path(d, s2Mix(P.mid, P.ink, L * 0.18), 'opacity="' + (0.22 + L * 0.1) + '"'));
  }
  b.add(s2Path(s2Ripples(c, HZ + 6, 600, 150, -20, 820, 26), s2Mix(P.ink, P.near, 0.3), 'opacity=".35"'));
  /* судно: правый борт, нос слева */
  var wl = 446, X = function (u) { return 225 + u * 3.6; }, Y = function (v) { return wl - v * 3.6; };
  var hull = 'M' + X(0) + ' ' + Y(9.8) + 'L' + X(2) + ' ' + Y(9.4) + 'Q' + X(30) + ' ' + Y(6.6) + ' ' + X(84) + ' ' + Y(6.4) + 'L' + X(98) + ' ' + Y(6.2) + 'L' + X(99) + ' ' + Y(2.4) + 'L' + X(96) + ' ' + Y(-0.6) + 'L' + X(12) + ' ' + Y(-0.6) + 'Q' + X(4) + ' ' + Y(0) + ' ' + X(0) + ' ' + Y(9.8) + 'Z';
  var hc = s2Mix(P.ink, P.near, 0.35);
  /* отражение */
  b.def(s2Lin(b.id('rf'), 0, 0, 0, 1, [[0, P.ink, 0.6], [1, P.ink, 0]]));
  b.add(s2Path('M' + X(4) + ' ' + wl + 'L' + X(96) + ' ' + wl + 'L' + X(92) + ' ' + (wl + 46) + 'L' + X(8) + ' ' + (wl + 46) + 'Z', b.url('rf')));
  b.add(s2Path(s2Ripples(c, wl + 2, wl + 44, 40, X(4), X(92), 20), s2Mix(P.sun, P.far, 0.4), 'opacity=".35"'));
  /* надстройка, мачты, стрелы, А-рама */
  var su = '';
  su += s2Rect(X(18), Y(13.5), X(44) - X(18), Y(6.6) - Y(13.5));
  su += 'M' + X(20) + ' ' + Y(13.5) + 'L' + X(21.5) + ' ' + Y(18.6) + 'L' + X(41) + ' ' + Y(18.6) + 'L' + X(42) + ' ' + Y(13.5) + 'Z';
  su += s2Rect(X(23), Y(21.5), X(37) - X(23), Y(18.6) - Y(21.5));
  su += s2Rect(X(29.6), Y(34), 3, Y(21.5) - Y(34));
  su += s2Rect(X(26), Y(30.5), X(36) - X(26), 1.8);
  su += s2Rect(X(39), Y(26), 6, Y(21.5) - Y(26));
  su += s2Rect(X(9), Y(21), 2.4, Y(8.5) - Y(21));
  su += s2Rect(X(56), Y(30), 2.6, Y(6.4) - Y(30));
  su += s2Rect(X(91), Y(20), 2.6, Y(6.2) - Y(20)) + s2Rect(X(85), Y(20), 2.6, Y(6.4) - Y(20)) + s2Rect(X(84.5), Y(20.6), X(94.5) - X(84.5), 2.4);
  su += s2Rect(X(62), Y(9.4), X(74) - X(62), Y(6.4) - Y(9.4));
  su += 'M' + X(70) + ' ' + Y(9.4) + 'a' + (3.6 * 2.6) + ' ' + (3.6 * 2.6) + ' 0 1 0 0.1 0z';
  b.add(s2Path(hull + su, hc));
  b.add(s2Line('M' + X(2) + ' ' + Y(9.35) + 'Q' + X(30) + ' ' + Y(6.55) + ' ' + X(84) + ' ' + Y(6.35) + 'L' + X(98) + ' ' + Y(6.15), s2Mix(P.sun, '#ffffff', 0.3), 1.2, 'opacity=".75"'));
  b.add(s2Path(s2Rect(X(2), Y(1.6), X(96) - X(2), 4), s2Mix(P.acc, P.ink, 0.45), 'opacity=".8"'));
  var win = '';
  for (var k = 0; k < 6; k++) win += s2Rect(X(24) + k * 7.6, Y(20.9), 5.6, 5.2);
  for (k = 0; k < 5; k++) win += 'M' + (X(20) + k * 17 + 5) + ' ' + s2N(Y(10.3)) + 'a2 2 0 1 0 0.1 0z';
  b.add(s2Path(win, P.lit, 'opacity="' + (0.55 + 0.4 * n) + '"'));
  /* такелаж */
  var rg = '';
  rg += 'M' + (X(30.6) + 1.5) + ' ' + Y(34) + 'L' + X(9.5) + ' ' + Y(21) + 'M' + X(9.5) + ' ' + Y(21) + 'L' + X(1) + ' ' + Y(9.6);
  rg += 'M' + (X(30.6) + 1.5) + ' ' + Y(34) + 'L' + X(57) + ' ' + Y(30) + 'L' + X(92) + ' ' + Y(20.6);
  rg += 'M' + X(57) + ' ' + Y(28) + 'L' + X(76) + ' ' + Y(14) + 'M' + X(57) + ' ' + Y(29) + 'L' + X(66) + ' ' + Y(12);
  rg += 'M' + X(76) + ' ' + Y(14) + 'L' + X(76) + ' ' + Y(7) + 'M' + X(92) + ' ' + Y(20.6) + 'L' + X(98) + ' ' + Y(6.2) + 'M' + X(89) + ' ' + Y(19) + 'L' + X(89) + ' ' + Y(9);
  rg += 'M' + X(57) + ' ' + Y(30) + 'L' + X(56) + ' ' + Y(6.4) + 'M' + (X(30.6) + 1.5) + ' ' + Y(34) + 'L' + X(44) + ' ' + Y(13.5);
  b.add(s2Line(rg, hc, 0.8));
  var nl = [X(9.5), Y(21)], ml = [X(30.6) + 1.5, Y(34)], sl = [X(92), Y(21)];
  b.add('<circle cx="' + ml[0] + '" cy="' + ml[1] + '" r="1.6" fill="#fff4dc"/><circle cx="' + nl[0] + '" cy="' + nl[1] + '" r="1.4" fill="#fff4dc"/><circle cx="' + sl[0] + '" cy="' + sl[1] + '" r="1.3" fill="#ffefc8"/>');
  /* чайки */
  var gd = '';
  [[350, 230, 9], [392, 252, 7], [612, 214, 6], [470, 196, 5], [640, 276, 8], [300, 288, 5]].forEach(function (g) {
    var x = g[0] + (c.r() - 0.5) * 30, y = g[1] + (c.r() - 0.5) * 20, w = g[2];
    gd += 'M' + s2N(x - w) + ' ' + s2N(y - w * 0.3) + 'Q' + s2N(x - w * 0.45) + ' ' + s2N(y - w * 0.55) + ' ' + s2N(x) + ' ' + s2N(y + w * 0.12) + 'Q' + s2N(x + w * 0.45) + ' ' + s2N(y - w * 0.55) + ' ' + s2N(x + w) + ' ' + s2N(y - w * 0.3) + 'Q' + s2N(x + w * 0.45) + ' ' + s2N(y - w * 0.35) + ' ' + s2N(x) + ' ' + s2N(y + w * 0.3) + 'Q' + s2N(x - w * 0.45) + ' ' + s2N(y - w * 0.35) + ' ' + s2N(x - w) + ' ' + s2N(y - w * 0.3) + 'Z';
  });
  b.add(s2Path(gd, s2Mix(P.ink, P.near, 0.4)));
  /* второе судно вдали */
  b.add(s2Path('M150 ' + (HZ + 2) + 'l3 -4h34l2 4z' + s2Rect(160, HZ - 9, 8, 5) + s2Rect(163, HZ - 17, 1.2, 8), s2Mix(P.far, P.mid, 0.5)));
  s2Grain(b, 240);
  return b.out();
};

/* ---------- 4. vineyard ---------- */
SCN.vineyard = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 368;
  s2Sun(b, 250, 300, 17, 300, 1);
  var mt = s2RidgeD(c, 340, 120, HZ + 2, 0.9);
  b.add(s2Path(mt, s2Mix(P.far, s2FogC(c), 0.45)));
  s2Fog(b, 'f0', 260, 110, 0.55);
  b.add(s2Path(s2RidgeD(c, HZ - 4, 46, HZ + 2, 1.6), s2Mix(P.far, P.mid, 0.35)));
  /* озеро и отражения */
  b.def(s2Lin(b.id('lk'), 0, 0, 0, 1, [[0, s2Mix(P.sky[P.sky.length - 1], P.far, 0.2)], [1, s2Mix(P.sky[1], P.mid, 0.5)]]));
  b.add('<rect x="-20" y="' + HZ + '" width="840" height="80" fill="' + b.url('lk') + '"/>');
  b.add('<g transform="translate(0 ' + (2 * HZ) + ') scale(1 -1)" opacity=".35">' + s2Path(s2RidgeD(c, HZ - 4, 46, HZ + 2, 1.6), s2Mix(P.far, P.mid, 0.35)) + '</g>');
  b.def(s2Lin(b.id('gl'), 0, 0, 0, 1, [[0, P.sun, 0.55 - 0.25 * n], [1, P.sun, 0]]));
  b.add(s2Path('M238 ' + HZ + 'h24l26 70h-76z', b.url('gl')));
  b.add(s2Path(s2Ripples(c, HZ + 3, HZ + 70, 70, -20, 820, 24), s2Mix(P.sun, '#ffffff', 0.3), 'opacity=".35"'));
  /* средний холм с винодельней */
  var hill = 'M-20 600L-20 430Q150 392 320 400Q470 392 600 382Q720 378 820 396L820 600Z';
  b.def(s2Lin(b.id('hl'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sun, 0.12)], [1, P.near]]));
  b.add(s2Path(hill, b.url('hl')));
  /* винодельня: каменный корпус, черепичная крыша, башенка */
  b.add('<g transform="translate(530 386) scale(1.55) translate(-530 -386)">');
  var bx = 470, by = 386, wc = s2Mix(P.far, P.sun, 0.35), rc = s2Mix(P.lit, P.near, 0.6);
  b.add(s2Path(s2Rect(bx, by - 24, 92, 24) + s2Rect(bx + 92, by - 16, 40, 16), wc));
  b.add(s2Path(s2Rect(bx + 92, by - 16, 40, 16), s2Mix(wc, P.near, 0.35)));
  b.add(s2Path('M' + (bx - 4) + ' ' + (by - 24) + 'L' + (bx + 12) + ' ' + (by - 38) + 'L' + (bx + 82) + ' ' + (by - 38) + 'L' + (bx + 96) + ' ' + (by - 24) + 'Z' + 'M' + (bx + 90) + ' ' + (by - 16) + 'L' + (bx + 100) + ' ' + (by - 25) + 'L' + (bx + 126) + ' ' + (by - 25) + 'L' + (bx + 135) + ' ' + (by - 16) + 'Z' + s2Rect(bx + 20, by - 50, 13, 22) + 'M' + (bx + 18) + ' ' + (by - 50) + 'L' + (bx + 26.5) + ' ' + (by - 60) + 'L' + (bx + 35) + ' ' + (by - 50) + 'Z', rc));
  b.add(s2Path(s2Rect(bx + 20, by - 50, 13, 22), wc, 'opacity=".9"'));
  var tl = '';
  for (var i = 1; i < 6; i++) tl += 'M' + (bx - 4 + i * 2.7) + ' ' + (by - 24 - i * 2.33) + 'H' + (bx + 96 - i * 2.7);
  b.add(s2Line(tl, P.ink, 0.5, 'opacity=".5"'));
  var ww = '';
  for (i = 0; i < 8; i++) ww += s2Rect(bx + 6 + i * 10.5, by - 17, 4, 7);
  for (i = 0; i < 3; i++) ww += s2Rect(bx + 98 + i * 12, by - 11, 4, 6);
  ww += s2Rect(bx + 24.5, by - 45, 4, 6);
  b.add(s2Path(ww, P.lit, 'opacity="' + (0.5 + 0.45 * n) + '"'));
  var cy = '';
  [[bx - 14, 10, 34], [bx - 22, 8, 26], [bx + 146, 9, 30], [bx + 156, 7, 22], [180, 8, 22], [196, 7, 18]].forEach(function (t) { cy += s2Cypress(t[0], t[0] < 300 ? 404 : by + 2, t[2], t[1] / 2); });
  b.add(s2Path(cy, s2Mix(P.ink, P.near, 0.5)));
  b.add('</g>');
  /* передний склон с рядами лоз */
  var crest = function (x) { return 452 - 30 * Math.sin((x + 80) / 900 * Math.PI); };
  var fh = 'M-20 620L-20 ' + s2N(crest(-20));
  for (var x = 0; x <= 820; x += 20) fh += 'L' + x + ' ' + s2N(crest(x));
  fh += 'L820 620Z';
  b.def(s2Lin(b.id('fh'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sun, 0.2)], [0.5, s2Mix(P.mid, P.near, 0.5)], [1, P.near]]));
  b.add(s2Path(fh, b.url('fh')));
  var VP = [560, 330], rows = '', posts = '', lite = '', leaf = '';
  for (var r = -14; r <= 22; r++) {
    var xb = 400 + r * 84, t0 = 0, xs, ys;
    for (var k = 0; k < 40; k++) { var tt = k / 40; xs = xb + (VP[0] - xb) * tt; ys = 620 + (VP[1] - 620) * tt; if (ys <= crest(xs) + 2) { t0 = tt; break; } t0 = tt; }
    var ex = xb + (VP[0] - xb) * t0, ey = 620 + (VP[1] - 620) * t0, w0 = 9, w1 = 0.8;
    var dx = ex - xb, dy = ey - 620, len = Math.sqrt(dx * dx + dy * dy), nx = -dy / len, ny = dx / len;
    rows += 'M' + s2N(xb + nx * w0) + ' ' + s2N(620 + ny * w0 - 6) + 'L' + s2N(ex + nx * w1) + ' ' + s2N(ey + ny * w1 - 1.5) + 'L' + s2N(ex - nx * w1) + ' ' + s2N(ey - ny * w1) + 'L' + s2N(xb - nx * w0) + ' ' + s2N(620 - ny * w0) + 'Z';
    lite += 'M' + s2N(xb + nx * w0) + ' ' + s2N(620 + ny * w0 - 7) + 'L' + s2N(ex + nx * w1) + ' ' + s2N(ey + ny * w1 - 2);
    for (var q = 0.04; q < t0; q += 0.07) { var px = xb + (VP[0] - xb) * q, py = 620 + (VP[1] - 620) * q, ph = 16 * (1 - q / t0) + 2; posts += 'M' + s2N(px) + ' ' + s2N(py) + 'v' + s2N(-ph); }
    var stp = 0.012;
    for (q = 0.0; q < t0 - 0.01; q += stp) { var f = 1 - q / t0, lx = xb + (VP[0] - xb) * q + (c.r() - 0.5) * 3 * f, ly = 620 + (VP[1] - 620) * q - 7 * f, rr = 1 + 7.5 * f * (0.7 + c.r() * 0.5); leaf += 'M' + s2N(lx - rr) + ' ' + s2N(ly) + 'a' + s2N(rr) + ' ' + s2N(rr * 0.8) + ' 0 1 0 ' + s2N(2 * rr) + ' 0a' + s2N(rr) + ' ' + s2N(rr * 0.8) + ' 0 1 0 ' + s2N(-2 * rr) + ' 0z'; stp = 0.012 + 0.03 * q; }
  }
  b.add(s2Path(rows, s2Mix(P.near, P.ink, 0.35)));
  b.add(s2Path(leaf, s2Mix(P.mid, P.near, 0.25)));
  b.add(s2Line(lite, s2Mix(P.sun, P.mid, 0.35), 1, 'opacity=".45"'));
  b.add(s2Line(posts, P.ink, 0.9, 'opacity=".7"'));
  s2Grain(b, 230);
  return b.out();
};

/* ---------- 5. hotel ---------- */
SCN.hotel = function (c) { return (c.v === 'sea') ? s2HotelSea(c) : s2HotelCity(c); };
function s2HotelCity(c) {
  var b = s2B(c), P = c.P, n = s2Night(c), GY = 452, pl = s2Lit(c);
  s2Sun(b, 640, 330, 16, 300, 0.9);
  /* дальний город в дымке */
  var sk = '', x = -20;
  while (x < 820) { var w = 14 + c.r() * 30, h = 40 + c.r() * 90; sk += s2Rect(x, 380 - h, w, h + 80); x += w + 1; }
  b.add(s2Path(sk, s2Mix(P.far, s2FogC(c), 0.3)));
  s2Fog(b, 'f1', 300, 100, 0.6);
  /* соседи ниже */
  var nb = '', nwL = '', nwD = '';
  var blocks = [[60, 120, 150], [182, 112, 200], [500, 98, 210], [600, 140, 168], [742, 100, 130]];
  blocks.forEach(function (q) {
    nb += s2Rect(q[0], GY - q[2], q[1], q[2]);
    var wn = s2Windows(c, q[0] + 8, GY - q[2] + 10, Math.floor((q[1] - 12) / 11), Math.floor((q[2] - 20) / 13), 5, 6, 6, 7, pl * 0.7);
    nwL += wn.lit; nwD += wn.dark;
  });
  b.add(s2Path(nb, s2Mix(P.mid, P.near, 0.3)));
  b.add(s2Path(nwD, s2Mix(P.near, P.sky[2], 0.15), 'opacity=".6"'));
  b.add(s2Path(nwL, P.lit, 'opacity=".55"'));
  /* башня отеля */
  var tx = 312, tw = 168, tt = 128, sd = 26;
  b.def(s2Lin(b.id('tf'), 0, 0, 1, 0, [[0, s2Mix(P.near, P.mid, 0.45)], [1, s2Mix(P.near, P.mid, 0.15)]]));
  b.add(s2Path(s2Rect(tx, tt, tw, GY - tt), b.url('tf')));
  b.add(s2Path('M' + (tx + tw) + ' ' + tt + 'L' + (tx + tw + sd) + ' ' + (tt + 8) + 'L' + (tx + tw + sd) + ' ' + GY + 'L' + (tx + tw) + ' ' + GY + 'Z', s2Mix(P.near, P.ink, 0.3)));
  b.add(s2Path(s2Rect(tx + 12, tt - 24, tw - 24, 24) + s2Rect(tx + 40, tt - 44, tw - 80, 20) + s2Rect(tx + tw / 2 - 1, tt - 78, 2, 34), s2Mix(P.near, P.ink, 0.2)));
  b.add('<circle cx="' + (tx + tw / 2) + '" cy="' + (tt - 78) + '" r="1.8" fill="#ff5a48"/>');
  b.add(s2Line('M' + tx + ' ' + tt + 'H' + (tx + tw) + 'M' + (tx + 12) + ' ' + (tt - 24) + 'H' + (tx + tw - 12), s2Mix(P.sun, '#ffffff', 0.2), 1.2, 'opacity=".7"'));
  var tw2 = s2Windows(c, tx + 9, tt + 10, 10, 21, 11, 9.6, 4.6, 5.2, pl);
  b.add(s2Path(tw2.dark, s2Mix(P.near, P.sky[1], 0.25), 'opacity=".75"'));
  b.add(s2Path(tw2.lit, P.lit, 'opacity=".9"'));
  var sw = '';
  for (var j = 0; j < 21; j++) for (var i = 0; i < 2; i++) if (c.r() < pl) sw += 'M' + (tx + tw + 5 + i * 11) + ' ' + s2N(tt + 12 + j * 14.8 + i * 1.6) + 'l7 1v9.2l-7 -1z';
  b.add(s2Path(sw, P.lit, 'opacity=".55"'));
  var fl = '';
  for (j = 0; j < 22; j++) fl += 'M' + tx + ' ' + s2N(tt + 7.5 + j * 14.8) + 'H' + (tx + tw);
  b.add(s2Line(fl, P.ink, 0.6, 'opacity=".3"'));
  /* вход с козырьком */
  b.add(s2Path(s2Rect(tx + 40, GY - 36, tw - 80, 36), s2Mix(P.lit, '#ffffff', 0.2), 'opacity="' + (0.75 + 0.2 * n) + '"'));
  b.add(s2Line('M' + (tx + 62) + ' ' + (GY - 36) + 'V' + GY + 'M' + (tx + 84) + ' ' + (GY - 36) + 'V' + GY + 'M' + (tx + 106) + ' ' + (GY - 36) + 'V' + GY, P.near, 1.4));
  b.add(s2Path('M' + (tx + 22) + ' ' + (GY - 44) + 'H' + (tx + tw - 22) + 'L' + (tx + tw - 14) + ' ' + (GY - 38) + 'H' + (tx + 14) + 'Z', P.ink));
  b.add(s2Path(s2Rect(tx + 16, GY - 38.5, tw - 32, 1.6), '#fff4dc'));
  b.add(s2Path(s2Rect(tx + 50, GY - 56, tw - 100, 6), s2Mix(P.lit, '#ffffff', 0.55), 'opacity=".9"'));
  /* улица */
  b.def(s2Lin(b.id('st'), 0, 0, 0, 1, [[0, s2Mix(P.near, P.mid, 0.3)], [1, P.ink]]));
  b.add('<rect x="-20" y="' + GY + '" width="840" height="' + (620 - GY) + '" fill="' + b.url('st') + '"/>');
  b.def(s2Rad(b.id('pg'), [[0, P.lit, 0.55], [1, P.lit, 0]]));
  b.add('<ellipse cx="' + (tx + tw / 2) + '" cy="' + (GY + 6) + '" rx="150" ry="30" fill="' + b.url('pg') + '"/>');
  b.add(s2Path(s2Rect(-20, GY + 14, 840, 2.4), s2Mix(P.sun, P.mid, 0.4), 'opacity=".55"'));
  /* световые следы машин и отражения окон */
  var tr = '', tw3 = '';
  for (i = 0; i < 6; i++) { var y = GY + 30 + i * 6 + c.r() * 4, x0 = c.r() * 300 - 50; tr += s2Rect(x0, y, 180 + c.r() * 260, 0.9 + c.r()); }
  for (i = 0; i < 5; i++) { y = GY + 52 + i * 5 + c.r() * 3; x0 = 200 + c.r() * 400; tw3 += s2Rect(x0, y, 160 + c.r() * 200, 0.9 + c.r()); }
  b.add(s2Path(tr, '#ff5040', 'opacity=".65"'));
  b.add(s2Path(tw3, '#fff2d8', 'opacity=".55"'));
  var rf = '';
  for (i = 0; i < 26; i++) { var rx = tx + 10 + c.r() * (tw - 20); rf += s2Rect(rx, GY + 20 + c.r() * 10, 2.2, 14 + c.r() * 30); }
  b.add(s2Path(rf, P.lit, 'opacity=".22"'));
  /* фонари */
  var ld = '';
  [120, 250, 560, 690].forEach(function (lx) { ld += s2Rect(lx - 1.2, GY - 64, 2.4, 78) + 'M' + lx + ' ' + (GY - 64) + 'q0 -6 10 -6v2q-8 0 -8 4z'; s2Lamp(b, lx + 10, GY - 67, 1.8, 0.4 + 0.6 * n); });
  b.add(s2Path(ld, P.ink));
  s2Grain(b, 240);
  return b.out();
}
function s2HotelSea(c) {
  var b = s2B(c), P = c.P, n = s2Night(c), PY = 440, pl = s2Lit(c);
  s2Sun(b, 620, 352, 18, 300, 1);
  b.add(s2Path(s2RidgeD(c, 330, 130, 450, 0.8), s2Mix(P.far, s2FogC(c), 0.45)));
  s2Fog(b, 'f0', 260, 120, 0.55);
  b.add(s2Path(s2RidgeD(c, 388, 70, 450, 1.7), s2Mix(P.far, P.mid, 0.45)));
  /* отель: широкий корпус с балконами */
  var hx = 250, hw = 300, ht = 250;
  b.add(s2Path(s2Rect(hx, ht, hw, PY - ht), s2Mix(P.mid, P.sun, 0.2)));
  b.add(s2Path(s2Rect(hx + 100, ht - 34, 100, 34) + s2Rect(hx - 70, ht + 70, 70, PY - ht - 70) + s2Rect(hx + hw, ht + 52, 80, PY - ht - 52), s2Mix(P.mid, P.near, 0.15)));
  var wa = s2Windows(c, hx + 8, ht + 8, 14, 11, 13, 10, 7.4, 6, pl);
  b.add(s2Path(wa.dark, s2Mix(P.near, P.sky[1], 0.3), 'opacity=".7"'));
  b.add(s2Path(wa.lit, P.lit, 'opacity=".9"'));
  var ww = s2Windows(c, hx - 64, ht + 78, 4, 6, 10, 9, 6, 7, pl);
  var we = s2Windows(c, hx + hw + 6, ht + 60, 5, 7, 9, 9, 6, 7, pl);
  var wt = s2Windows(c, hx + 108, ht - 28, 6, 2, 9, 8, 5.5, 5, pl);
  b.add(s2Path(ww.dark + we.dark + wt.dark, s2Mix(P.near, P.sky[1], 0.3), 'opacity=".7"'));
  b.add(s2Path(ww.lit + we.lit + wt.lit, P.lit, 'opacity=".85"'));
  var bal = '';
  for (var j = 0; j < 11; j++) bal += s2Rect(hx - 2, ht + 18 + j * 16, hw + 4, 2.2);
  b.add(s2Path(bal, s2Mix(P.sun, '#ffffff', 0.4), 'opacity=".55"'));
  b.add(s2Path(s2Rect(hx + 120, ht - 44, 60, 7), s2Mix(P.lit, '#ffffff', 0.55), 'opacity=".9"'));
  /* набережная */
  b.add(s2Path(s2Rect(-20, PY - 2, 840, 16), s2Mix(P.near, P.mid, 0.3)));
  b.add(s2Path(s2Rect(-20, PY - 3, 840, 1.6), s2Mix(P.sun, '#ffffff', 0.3), 'opacity=".5"'));
  var tr = '';
  for (var i = 0; i < 13; i++) { var px = 40 + i * 62 + c.r() * 20; if (c.r() < 0.5) tr += s2Cypress(px, PY, 46 + c.r() * 22, 6 + c.r() * 2); else tr += s2Palm(c, px, PY, 54 + c.r() * 22); }
  b.add(s2Path(tr, s2Mix(P.ink, P.near, 0.4)));
  var lp = '', lights = [];
  for (i = 0; i < 12; i++) { var lx = 10 + i * 70; lp += s2Rect(lx - 0.8, PY - 26, 1.6, 26); lights.push(lx); }
  b.add(s2Path(lp, P.ink));
  lights.forEach(function (lx) { s2Lamp(b, lx, PY - 27, 1.6, 0.45 + 0.55 * n); });
  b.add(s2Path(s2Rect(-20, PY + 12, 840, 6), s2Mix(P.ink, P.near, 0.4)));
  /* море и отражения */
  b.def(s2Lin(b.id('sw'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sky[2], 0.35)], [1, s2Mix(P.ink, P.near, 0.5)]]));
  b.add('<rect x="-20" y="' + (PY + 18) + '" width="840" height="' + (620 - PY) + '" fill="' + b.url('sw') + '"/>');
  var rf = '';
  lights.forEach(function (lx) { for (var k = 0; k < 7; k++) { var y = PY + 22 + k * k * 2.6, l = 6 + k * 1.2; rf += s2Rect(lx - l / 2 + (c.r() - 0.5) * 6, y, l, 1.2 + k * 0.2); } });
  for (i = 0; i < 40; i++) { var rx = hx + c.r() * hw; rf += s2Rect(rx, PY + 22 + c.r() * 90, 4 + c.r() * 10, 1.2); }
  b.add(s2Path(rf, P.lit, 'opacity=".5"'));
  b.add(s2Path(s2Ripples(c, PY + 22, 600, 120, -20, 820, 22), s2Mix(P.sun, P.far, 0.4), 'opacity=".25"'));
  b.def(s2Lin(b.id('gp'), 0, 0, 0, 1, [[0, P.sun, 0.45 - 0.2 * n], [1, P.sun, 0]]));
  b.add(s2Path('M600 ' + (PY + 18) + 'h40l40 160h-120z', b.url('gp')));
  s2Grain(b, 230);
  return b.out();
}

/* ---------- 6. street ---------- */
SCN.street = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), v = c.v || 'pizza', SY = 470;
  var pl = s2Lit(c);
  /* дальний квартал */
  var sk = '', x = -20;
  while (x < 820) { var w = 30 + c.r() * 50, h = 220 + c.r() * 110; sk += s2Rect(x, 470 - h, w, h); x += w + 2; }
  b.add(s2Path(sk, s2Mix(P.far, s2FogC(c), 0.35)));
  s2Fog(b, 'f1', 160, 160, 0.4);
  /* фасад здания */
  var fx = 110, fw = 580, ft = v === 'cars' ? 210 : 150;
  b.def(s2Lin(b.id('fa'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.sun, 0.15)], [1, s2Mix(P.near, P.mid, 0.3)]]));
  b.add(s2Path(s2Rect(fx, ft, fw, SY - ft), b.url('fa')));
  b.add(s2Path('M-20 ' + (ft - 30) + 'L' + fx + ' ' + (ft + 20) + 'L' + fx + ' ' + SY + 'L-20 ' + (SY + 26) + 'Z' + 'M' + (fx + fw) + ' ' + (ft + 10) + 'L820 ' + (ft - 40) + 'L820 ' + (SY + 26) + 'L' + (fx + fw) + ' ' + SY + 'Z', s2Mix(P.near, P.ink, 0.35)));
  b.add(s2Path(s2Rect(fx - 6, ft - 8, fw + 12, 10), s2Mix(P.near, P.ink, 0.2)));
  b.add(s2Path(s2Rect(fx - 6, ft - 8, fw + 12, 1.6), s2Mix(P.sun, '#ffffff', 0.3), 'opacity=".55"'));
  if (v !== 'cars') {
    var up = s2Windows(c, fx + 20, ft + 24, 14, 4, 22, 28, 18.6, 16, pl);
    b.add(s2Path(up.dark, s2Mix(P.near, P.sky[1], 0.25), 'opacity=".8"'));
    b.add(s2Path(up.lit, P.lit, 'opacity=".75"'));
    var mull = '';
    for (var j2 = 0; j2 < 4; j2++) for (var i2 = 0; i2 < 14; i2++) { var wx2 = fx + 20 + i2 * 40.6, wy2 = ft + 24 + j2 * 44; mull += 'M' + (wx2 + 11) + ' ' + wy2 + 'v28M' + wx2 + ' ' + (wy2 + 10) + 'h22'; }
    b.add(s2Line(mull, s2Mix(P.near, P.ink, 0.3), 1.6, 'opacity=".8"'));
    var sill = '';
    for (var j = 0; j < 4; j++) for (var i = 0; i < 14; i++) sill += s2Rect(fx + 18 + i * 40.6, ft + 52 + j * 44, 26, 2);
    b.add(s2Path(sill, s2Mix(P.sun, P.mid, 0.4), 'opacity=".6"'));
    var sw = s2Windows(c, 6, ft + 40, 3, 5, 12, 20, 18, 22, pl * 0.7);
    var se = s2Windows(c, fx + fw + 22, ft + 36, 3, 5, 12, 20, 18, 22, pl * 0.7);
    b.add(s2Path(sw.lit + se.lit, P.lit, 'opacity=".7"') + s2Path(sw.dark + se.dark, P.ink, 'opacity=".35"'));
  }
  /* тротуар */
  b.def(s2Lin(b.id('sw'), 0, 0, 0, 1, [[0, s2Mix(P.near, P.mid, 0.35)], [1, P.ink]]));
  b.add('<rect x="-20" y="' + SY + '" width="840" height="' + (620 - SY) + '" fill="' + b.url('sw') + '"/>');
  var tiles = '';
  for (var t = 0; t < 7; t++) tiles += 'M-20 ' + s2N(SY + 4 + t * t * 2.6) + 'H820';
  for (t = -10; t < 20; t++) tiles += 'M' + (400 + t * 22) + ' ' + SY + 'L' + (400 + t * 70) + ' 600';
  b.add(s2Line(tiles, P.ink, 0.5, 'opacity=".35"'));
  b.add(s2Path(s2Rect(-20, 552, 840, 4), s2Mix(P.sun, P.mid, 0.4), 'opacity=".45"'));
  b.add(s2Path(s2Rect(-20, 556, 840, 70), s2Mix(P.ink, P.near, 0.3), 'opacity=".85"'));
  b.add(s2Path(s2Ripples(c, 560, 600, 50, 80, 720, 30), s2Mix(P.lit, P.sky[2], 0.3), 'opacity=".3"'));
  /* витрина */
  var wx = 220, wy = 340, ww = 360, wh = 130;
  if (v === 'cars') { wx = 130; wy = 260; ww = 540; wh = 210; }
  var glow = v === 'lanterns' ? s2Mix(P.lit, '#ff8a4a', 0.35) : P.lit;
  b.def(s2Lin(b.id('wi'), 0, 0, 0, 1, [[0, s2Mix(glow, '#ffffff', 0.35)], [1, s2Mix(glow, P.acc, 0.25)]]));
  b.add(s2Path(s2Rect(wx, wy, ww, wh), b.url('wi'), 'opacity="' + (0.82 + 0.15 * n) + '"'));
  b.def(s2Rad(b.id('wg'), [[0, glow, 0.5], [1, glow, 0]]));
  b.add('<ellipse cx="' + (wx + ww / 2) + '" cy="' + (SY + 10) + '" rx="' + (ww * 0.8) + '" ry="60" fill="' + b.url('wg') + '"/>');
  var refl = '';
  for (i = 0; i < 22; i++) { var rx = wx + c.r() * ww; refl += s2Rect(rx, SY + 4 + c.r() * 10, 1.2 + c.r() * 2.5, 6 + c.r() * 34); }
  b.add(s2Path(refl, glow, 'opacity="' + (v === 'lanterns' ? 0.3 : 0.14) + '"'));
  var ink = s2Mix(P.ink, P.near, 0.3);
  if (v === 'pizza') {
    /* печь с огнём в глубине, стойка, лампы, маркиза, столики */
    b.add(s2Path('M300 ' + (wy + wh - 30) + 'v-38a40 34 0 0 1 80 0v38z', s2Mix(P.ink, P.acc, 0.25)));
    b.def(s2Rad(b.id('fi'), [[0, '#fff2b0'], [0.4, '#ff9a3a'], [1, '#d2401a', 0.2]]));
    b.add('<path d="M318 ' + (wy + wh - 32) + 'v-14a22 18 0 0 1 44 0v14z" fill="' + b.url('fi') + '"/>');
    b.add(s2Path(s2Rect(310, wy + wh - 32, 60, 4) + s2Rect(330, wy + 4, 20, 22), P.ink, 'opacity=".75"'));
    b.add(s2Path(s2Rect(wx, wy + wh - 30, ww, 30), ink, 'opacity=".75"'));
    var hl = '';
    [420, 470, 520].forEach(function (lx) { hl += 'M' + lx + ' ' + wy + 'v16'; s2Lamp(b, lx, wy + 20, 2, 0.5); });
    b.add(s2Line(hl, P.ink, 0.8));
    var aw = 'M' + (wx - 16) + ' ' + (wy - 30) + 'H' + (wx + ww + 16) + 'L' + (wx + ww + 30) + ' ' + (wy + 4) + 'H' + (wx - 30) + 'Z';
    b.add(s2Path(aw, s2Mix(P.acc, P.ink, 0.35)));
    var val = '';
    for (i = 0; i < 26; i++) val += 'M' + s2N(wx - 30 + i * (ww + 60) / 26) + ' ' + (wy + 4) + 'q' + s2N((ww + 60) / 52) + ' 7 ' + s2N((ww + 60) / 26) + ' 0';
    b.add(s2Path('M' + (wx - 30) + ' ' + (wy + 4) + val.replace(/M[^q]+/g, '') + 'Z', s2Mix(P.acc, P.ink, 0.5)));
    b.add(s2Line('M' + (wx - 16) + ' ' + (wy - 30) + 'H' + (wx + ww + 16), s2Mix(P.sun, '#ffffff', 0.3), 1, 'opacity=".6"'));
    var tb = '';
    [150, 640, 700].forEach(function (tx, k) {
      var s = k ? 1 : 0.9;
      tb += s2Rect(tx - 18 * s, SY + 18, 36 * s, 3) + s2Rect(tx - 1.5, SY + 21, 3, 26) + s2Rect(tx - 10, SY + 46, 20, 2);
      tb += 'M' + (tx - 30) + ' ' + (SY + 48) + 'l2 -20h-1v-14h3v14l10 0 0 20h-3l0 -16h-9l-0 16z';
      tb += 'M' + (tx + 30) + ' ' + (SY + 48) + 'l-2 -20h1v-14h-3v14l-10 0 0 20h3l0 -16h9l0 16z';
    });
    b.add(s2Path(tb, P.ink));
    b.add(s2Path('M600 ' + (SY + 48) + 'l10 -44h16l10 44h-3l-8 -36h-14l-8 36z', P.ink));
    b.add(s2Path(s2Rect(611, SY + 8, 14, 20), s2Mix(P.near, P.ink, 0.5)));
  } else if (v === 'lanterns') {
    /* гирлянды фонарей, полотна над входом */
    b.add(s2Path(s2Rect(wx, wy, ww, 24), s2Mix(P.acc, P.ink, 0.55)));
    var nr = '';
    for (i = 0; i < 6; i++) nr += s2Rect(wx + 120 + i * 20.5, wy + 24, 18, 40);
    b.add(s2Path(nr, s2Mix(P.acc, P.ink, 0.35), 'opacity=".9"'));
    var tbl = '';
    for (i = 0; i < 5; i++) tbl += 'M' + (wx + 20 + i * 70) + ' ' + (wy + wh) + 'v-30h3v12h30v18z';
    b.add(s2Path(tbl, ink, 'opacity=".55"'));
    var lw = '', L = [];
    [[wy - 50, -30, 830], [wy - 18, 60, 740]].forEach(function (row) {
      var y0 = row[0], x0 = row[1], x1 = row[2], d = 'M' + x0 + ' ' + y0 + 'Q' + ((x0 + x1) / 2) + ' ' + (y0 + 40) + ' ' + x1 + ' ' + y0;
      lw += d;
      for (var k = 1; k < 12; k++) { var tt = k / 12, lx = x0 + (x1 - x0) * tt, ly = y0 + 2 * tt * (1 - tt) * 40; L.push([lx, ly]); }
    });
    b.add(s2Line(lw, P.ink, 0.9));
    var lb = '', lc = '';
    b.def(s2Rad(b.id('la'), [[0, '#ffd090', 0.6], [1, '#ff7a3a', 0]]));
    L.forEach(function (p) {
      b.add('<circle cx="' + s2N(p[0]) + '" cy="' + s2N(p[1] + 12) + '" r="30" fill="' + b.url('la') + '"/>');
      lb += 'M' + s2N(p[0]) + ' ' + s2N(p[1] + 2) + 'c9 0 11 6 11 10s-2 10 -11 10s-11 -6 -11 -10s2 -10 11 -10z';
      lc += s2Rect(p[0] - 4, p[1] + 1, 8, 2) + s2Rect(p[0] - 4, p[1] + 21, 8, 2);
    });
    b.def(s2Lin(b.id('lb'), 0, 0, 0, 1, [[0, '#ff6a3a'], [0.5, '#ffb070'], [1, '#e2452a']]));
    b.add(s2Path(lb, b.url('lb')));
    b.add(s2Path(lc, P.ink));
    var wr = '';
    L.forEach(function (p) { for (var k = 0; k < 4; k++) wr += s2Rect(p[0] - 5 + (c.r() - 0.5) * 4, SY + 30 + k * 18 + c.r() * 6 + (p[1] - wy) * 0.2, 10 - k * 1.5, 3 + k); });
    b.add(s2Path(wr, '#ff8a4a', 'opacity=".4"'));
  } else if (v === 'shop') {
    /* подиумы с обувью, споты */
    var bm = '';
    [260, 320, 400, 480, 540].forEach(function (sx) { bm += 'M' + sx + ' ' + wy + 'l-24 ' + wh + 'h48z'; });
    b.add(s2Path(bm, '#ffffff', 'opacity=".12"'));
    var pod = '', sh = '';
    [[236, 36, 56], [300, 30, 34], [366, 64, 70], [454, 34, 46], [516, 40, 24]].forEach(function (p, k) {
      var px = p[0], pw = p[2], ph = p[1], top = wy + wh - ph;
      pod += s2Rect(px, top, pw, ph);
      var sx = px + pw / 2 - 16, sy = top;
      if (k % 2) sh += 'M' + sx + ' ' + sy + 'v-14q0 -4 4 -4h6q2 0 3 3q3 6 10 8q8 2 9 5v2z';
      else sh += 'M' + sx + ' ' + sy + 'v-3q0 -3 3 -4l3 -18q1 -3 4 -3h4q2 6 6 10q6 5 12 8q4 2 4 6v4z';
      sh += 'M' + (sx + 3) + ' ' + (sy - 1) + 'h24v1h-24z';
    });
    b.add(s2Path(pod, s2Mix('#ffffff', glow, 0.4), 'opacity=".7"'));
    b.add(s2Line(pod, P.ink, 0.6, 'opacity=".25"'));
    b.add(s2Path(sh, P.ink, 'opacity=".9"'));
    b.add(s2Path(s2Rect(wx, wy, ww, 10), ink));
    var spot = '';
    [260, 320, 400, 480, 540].forEach(function (sx) { spot += s2Rect(sx - 3, wy + 10, 6, 4); });
    b.add(s2Path(spot, '#fff8e8'));
    b.add(s2Path(s2Rect(wx - 6, wy - 36, ww + 12, 22), s2Mix(P.near, P.ink, 0.3)) + s2Path(s2Rect(wx + 90, wy - 30, ww - 180, 10), s2Mix(P.lit, '#ffffff', 0.55)));
    b.add(s2Path(s2Rect(wx + ww + 12, wy, 44, wh), s2Mix(P.lit, P.near, 0.5), 'opacity=".7"'));
  } else {
    /* автосалон: стеклянный фасад, машины внутри */
    var mu = '';
    for (i = 0; i <= 9; i++) mu += s2Rect(wx + i * ww / 9 - 1.5, wy, 3, wh);
    mu += s2Rect(wx, wy + 92, ww, 2);
    b.add(s2Path(s2Rect(wx, wy + 150, ww, wh - 150), s2Mix(glow, '#ffffff', 0.5), 'opacity=".5"'));
    var cl = '';
    for (i = 0; i < 4; i++) cl += s2Rect(wx + 40 + i * 130, wy + 8, 70, 3);
    b.add(s2Path(cl, '#ffffff', 'opacity=".9"'));
    var car = function (cx, cy, s, flip) {
      var f = flip ? -1 : 1, d = 'M' + cx + ' ' + cy;
      var pts = [[-50, 0], [-50, -10], [-46, -14], [-28, -17], [-16, -28], [12, -29], [28, -18], [46, -15], [51, -8], [51, 0]];
      d = 'M' + s2N(cx + pts[0][0] * s * f) + ' ' + s2N(cy + pts[0][1] * s);
      for (var k = 1; k < pts.length; k++) d += 'L' + s2N(cx + pts[k][0] * s * f) + ' ' + s2N(cy + pts[k][1] * s);
      d += 'Z';
      var wh2 = 'M' + s2N(cx - 30 * s * f) + ' ' + s2N(cy) + 'm' + s2N(-9 * s) + ' 0a' + s2N(9 * s) + ' ' + s2N(9 * s) + ' 0 1 0 ' + s2N(18 * s) + ' 0a' + s2N(9 * s) + ' ' + s2N(9 * s) + ' 0 1 0 ' + s2N(-18 * s) + ' 0z';
      wh2 += 'M' + s2N(cx + 31 * s * f) + ' ' + s2N(cy) + 'm' + s2N(-9 * s) + ' 0a' + s2N(9 * s) + ' ' + s2N(9 * s) + ' 0 1 0 ' + s2N(18 * s) + ' 0a' + s2N(9 * s) + ' ' + s2N(9 * s) + ' 0 1 0 ' + s2N(-18 * s) + ' 0z';
      var gl = 'M' + s2N(cx - 14 * s * f) + ' ' + s2N(cy - 18 * s) + 'L' + s2N(cx - 12 * s * f) + ' ' + s2N(cy - 26 * s) + 'L' + s2N(cx + 10 * s * f) + ' ' + s2N(cy - 26.5 * s) + 'L' + s2N(cx + 22 * s * f) + ' ' + s2N(cy - 18 * s) + 'Z';
      return { body: d, wheel: wh2, glass: gl };
    };
    var cars = [car(270, wy + wh - 22, 1.35, false), car(530, wy + wh - 26, 1.25, true), car(400, wy + wh - 60, 0.9, false)];
    b.add(s2Path(s2Rect(wx + 186, wy + wh - 60, 168, 5) + s2Rect(wx + 260, wy + wh - 55, 20, 55), s2Mix(P.near, P.ink, 0.2)));
    var bd = '', wd = '', gd = '';
    cars.forEach(function (q) { bd += q.body; wd += q.wheel; gd += q.glass; });
    b.add(s2Path(bd, s2Mix(P.ink, P.near, 0.4)));
    b.add(s2Path(gd, s2Mix(glow, '#ffffff', 0.4), 'opacity=".5"'));
    b.add(s2Path(wd, P.ink));
    b.add(s2Line(bd, '#ffffff', 0.8, 'opacity=".35"'));
    b.add(s2Path(mu, s2Mix(P.near, P.ink, 0.3), 'opacity=".9"'));
    b.add(s2Path(s2Rect(wx - 10, wy - 34, ww + 20, 34), s2Mix(P.near, P.ink, 0.25)) + s2Path(s2Rect(wx + 140, wy - 24, ww - 280, 12), s2Mix(P.lit, '#ffffff', 0.6)));
    b.def(s2Rad(b.id('sg2'), [[0, P.lit, 0.4], [1, P.lit, 0]]));
    b.add('<ellipse cx="400" cy="' + (wy - 18) + '" rx="200" ry="30" fill="' + b.url('sg2') + '"/>');
    var oc = car(690, SY + 44, 1.5, true);
    b.add(s2Path(oc.body, s2Mix(P.ink, P.near, 0.15)) + s2Path(oc.wheel, P.ink) + s2Line(oc.body, glow, 1, 'opacity=".5"'));
  }
  /* рама витрины, вход, фонарный столб */
  if (v !== 'cars') {
    b.add(s2Line(s2Rect(wx, wy, ww, wh), s2Mix(P.ink, P.near, 0.3), 4));
    b.add(s2Path(s2Rect(wx + ww + 14, wy - 4, 48, wh + 4), s2Mix(P.ink, P.near, 0.4)));
    b.add(s2Path(s2Rect(wx + ww + 20, wy + 4, 36, wh - 4), glow, 'opacity=".45"'));
  }
  var pole = s2Rect(60, SY - 170, 4, 210) + 'M62 ' + (SY - 170) + 'q0 -10 18 -10v3q-15 0 -15 7z';
  b.add(s2Path(pole, P.ink));
  s2Lamp(b, 80, SY - 175, 2.2, 0.4 + 0.6 * n);
  s2Grain(b, 230);
  return b.out();
};

/* ---------- 7. farm ---------- */
SCN.farm = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 362, K = 380, cam = 6, Pr = s2Proj(K, HZ, cam, 400);
  s2Sun(b, 230, 342, 19, 320, 1.05);
  b.add(s2Path(s2RidgeD(c, HZ - 2, 40, HZ + 3, 0.8), s2Mix(P.far, s2FogC(c), 0.45)));
  var tl = '';
  for (var x = -20; x < 820; x += 6) { var h = 3 + c.r() * 8; tl += 'M' + x + ' ' + (HZ + 3) + 'q3 ' + (-h * 2) + ' 6 0z'; }
  b.add(s2Path(tl, s2Mix(P.far, P.mid, 0.45)));
  b.def(s2Lin(b.id('gd'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.35)], [0.4, s2Mix(P.mid, P.sun, 0.1)], [1, P.near]]));
  b.add('<rect x="-20" y="' + (HZ + 2) + '" width="840" height="' + (620 - HZ) + '" fill="' + b.url('gd') + '"/>');
  /* борозды поля */
  var fr = '';
  for (var i = -30; i < 30; i++) fr += 'M' + s2Pt(Pr(i * 6, 0, 300)) + 'L' + s2Pt(Pr(i * 6 + (i < 0 ? 0 : 0), 0, 5));
  b.add(s2Line(fr, P.near, 0.6, 'opacity=".25"'));
  /* корпуса */
  var wallC = s2Mix(P.mid, P.sun, 0.28), sideC = s2Mix(P.mid, P.near, 0.3), roofC = s2Mix(P.near, P.mid, 0.2), roofL = s2Mix(P.mid, P.sun, 0.15), ventC = s2Mix(P.near, P.ink, 0.2);
  function barn(x0, wdt, z0, z1, wh, rh) {
    var xm = x0 + wdt / 2, x1 = x0 + wdt, out = '';
    var gable = s2Poly([Pr(x0, 0, z0), Pr(x1, 0, z0), Pr(x1, wh, z0), Pr(xm, wh + rh, z0), Pr(x0, wh, z0)]);
    var vis = x0 > 0 ? x0 : x1;
    var side = s2Poly([Pr(vis, 0, z0), Pr(vis, wh, z0), Pr(vis, wh, z1), Pr(vis, 0, z1)]);
    var roof = s2Poly([Pr(vis, wh, z0), Pr(xm, wh + rh, z0), Pr(xm, wh + rh, z1), Pr(vis, wh, z1)]);
    var vent = s2Poly([Pr(xm - 0.8, wh + rh, z0 + 1), Pr(xm - 0.8, wh + rh + 0.7, z0 + 1), Pr(xm - 0.8, wh + rh + 0.7, z1 - 1), Pr(xm - 0.8, wh + rh, z1 - 1)]) + s2Poly([Pr(xm - 0.8, wh + rh + 0.7, z0 + 1), Pr(xm + 0.8, wh + rh + 0.7, z0 + 1), Pr(xm + 0.8, wh + rh + 0.7, z1 - 1), Pr(xm - 0.8, wh + rh + 0.7, z1 - 1)]);
    out += s2Path(side, sideC) + s2Path(roof, x0 > 0 ? roofC : roofL) + s2Path(vent, ventC) + s2Path(gable, wallC);
    var wn = '', wl = '';
    for (var z = z0 + 3; z < z1 - 2; z += 4.5) { var d = s2Poly([Pr(vis, 1.4, z), Pr(vis, 2.4, z), Pr(vis, 2.4, z + 2.2), Pr(vis, 1.4, z + 2.2)]); if (c.r() < 0.12 + 0.3 * n) wl += d; else wn += d; }
    out += s2Path(wn, s2Mix(P.near, P.ink, 0.3), 'opacity=".55"') + s2Path(wl, P.lit, 'opacity=".85"');
    var dr = s2Poly([Pr(xm - 1.6, 0, z0), Pr(xm + 1.6, 0, z0), Pr(xm + 1.6, 3.6, z0), Pr(xm - 1.6, 3.6, z0)]);
    out += s2Path(dr, s2Mix(P.near, P.mid, 0.3));
    var fan = '', rr = 0.75 * K / z0;
    [x0 + 2.4, x1 - 2.4].forEach(function (fx) { var fp = Pr(fx, 2.4, z0); fan += 'M' + s2N(fp[0] - rr) + ' ' + s2N(fp[1]) + 'a' + s2N(rr) + ' ' + s2N(rr) + ' 0 1 0 ' + s2N(2 * rr) + ' 0a' + s2N(rr) + ' ' + s2N(rr) + ' 0 1 0 ' + s2N(-2 * rr) + ' 0z'; });
    out += s2Path(fan, s2Mix(P.ink, P.near, 0.4)) + s2Line(fan, s2Mix(P.sun, P.mid, 0.4), 0.8, 'opacity=".6"');
    var band = s2Poly([Pr(vis, 2.0, z0 + 1), Pr(vis, 2.6, z0 + 1), Pr(vis, 2.6, z1 - 1), Pr(vis, 2.0, z1 - 1)]);
    out += s2Path(band, s2Mix(P.sky[2], P.mid, 0.4), 'opacity=".55"');
    out += s2Line('M' + s2Pt(Pr(x0, wh, z0)) + 'L' + s2Pt(Pr(xm, wh + rh, z0)) + 'L' + s2Pt(Pr(x1, wh, z0)), s2Mix(P.sun, '#ffffff', 0.3), 1, 'opacity=".6"');
    return out;
  }
  /* туман в низине за корпусами */
  s2Fog(b, 'f1', HZ - 14, 60, 0.6);
  b.add(barn(-46, 18, 75, 180, 4, 3));
  b.add(barn(28, 18, 62, 170, 4, 3));
  /* силосные башни */
  var sl = '', sh = '', lad = '';
  [[-0.5, 72, 2.8], [4.2, 78, 2.8], [-31, 60, 2.4]].forEach(function (s) {
    var b0 = Pr(s[0], 0, s[1]), t0 = Pr(s[0], 24, s[1]), r = s[2] * K / s[1];
    sl += s2Rect(b0[0] - r, t0[1], 2 * r, b0[1] - t0[1]) + 'M' + s2N(b0[0] - r) + ' ' + s2N(t0[1]) + 'L' + s2N(b0[0]) + ' ' + s2N(t0[1] - r * 0.6) + 'L' + s2N(b0[0] + r) + ' ' + s2N(t0[1]) + 'Z';
    sh += s2Rect(b0[0] + r * 0.3, t0[1], r * 0.7, b0[1] - t0[1]);
    lad += 'M' + s2N(b0[0] - r * 0.5) + ' ' + s2N(b0[1]) + 'V' + s2N(t0[1]);
    for (var k = 1; k < 6; k++) lad += 'M' + s2N(b0[0] - r) + ' ' + s2N(t0[1] + k * (b0[1] - t0[1]) / 6) + 'h' + s2N(2 * r);
  });
  b.add(s2Path(sl, s2Mix(P.far, P.sun, 0.25)));
  b.add(s2Path(sh, s2Mix(P.mid, P.near, 0.2), 'opacity=".55"'));
  b.add(s2Line(lad, P.near, 0.6, 'opacity=".55"'));
  b.add(barn(-22, 16, 33, 125, 4.2, 3.2));
  b.add(barn(6.5, 16, 30, 130, 4.2, 3.2));
  s2Fog(b, 'f2', 430, 60, 0.3);
  /* ограда */
  var fp = '', rl = '';
  for (var z = 3.2; z < 90; z *= 1.22) { fp += s2Poly([Pr(-7.06, 0, z), Pr(-6.94, 0, z), Pr(-6.94, 1.3, z), Pr(-7.06, 1.3, z)]); }
  rl += 'M' + s2Pt(Pr(-7, 1.2, 3.2)) + 'L' + s2Pt(Pr(-7, 1.2, 90)) + 'M' + s2Pt(Pr(-7, 0.7, 3.2)) + 'L' + s2Pt(Pr(-7, 0.7, 90));
  b.add(s2Path(fp, P.ink));
  b.add(s2Line(rl, P.ink, 1.4));
  var gr = '';
  for (i = 0; i < 120; i++) { var gx = c.r() * 820 - 10, gy = 520 + c.r() * 90, gh = 4 + c.r() * 10; gr += 'M' + s2N(gx) + ' ' + s2N(gy) + 'l1 ' + s2N(-gh) + 'l1 ' + s2N(gh) + 'z'; }
  b.add(s2Path(gr, P.ink, 'opacity=".5"'));
  /* опора ЛЭП вдали */
  var pw = Pr(30, 0, 160), pt = Pr(30, 18, 160);
  b.add(s2Line('M' + s2N(pw[0] - 3) + ' ' + s2N(pw[1]) + 'L' + s2N(pt[0]) + ' ' + s2N(pt[1]) + 'L' + s2N(pw[0] + 3) + ' ' + s2N(pw[1]) + 'M' + s2N(pt[0] - 6) + ' ' + s2N(pt[1] + 4) + 'h12', s2Mix(P.mid, P.far, 0.3), 0.8));
  s2Grain(b, 230);
  return b.out();
};

/* ---------- 8. greenhouse ---------- */
SCN.greenhouse = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 352, K = 340, cam = 14, Pr = s2Proj(K, HZ, cam, 400);
  var pink = '#ff9fb4', yel = '#ffcf86';
  /* отсвет в небе */
  b.def(s2Rad(b.id('sk'), [[0, s2Mix(pink, yel, 0.4), 0.55 + 0.25 * n], [0.5, pink, 0.18 + 0.12 * n], [1, pink, 0]]));
  b.add('<ellipse cx="400" cy="' + (HZ + 20) + '" rx="520" ry="210" fill="' + b.url('sk') + '"/>');
  b.add(s2Path(s2RidgeD(c, HZ - 2, 24, HZ + 3, 1), s2Mix(P.far, s2FogC(c), 0.35)));
  b.def(s2Lin(b.id('gd'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.3)], [1, P.near]]));
  b.add('<rect x="-20" y="' + (HZ + 2) + '" width="840" height="' + (620 - HZ) + '" fill="' + b.url('gd') + '"/>');
  /* котельная с трубами и дымом */
  var bh = s2Box(Pr, 12, 30, 0, 14, 236, 256, cam);
  b.add(s2Path(bh.side, s2Mix(P.near, P.mid, 0.2)) + s2Path(bh.top, s2Mix(P.mid, P.sun, 0.15)) + s2Path(bh.front, s2Mix(P.mid, P.near, 0.4)));
  var bwn = '', k;
  for (k = 0; k < 5; k++) { var a = Pr(13.5 + k * 3.2, 9, 236), t = Pr(15 + k * 3.2, 12, 236); bwn += s2Rect(a[0], t[1], t[0] - a[0], a[1] - t[1]); }
  b.add(s2Path(bwn, P.lit, 'opacity=".85"'));
  var ch = '', sm = '';
  [[17, 250], [24, 252]].forEach(function (cc) {
    var a = Pr(cc[0], 0, cc[1]), t = Pr(cc[0], 62, cc[1]), w = 1.6 * K / cc[1];
    ch += 'M' + s2N(a[0] - w) + ' ' + s2N(a[1]) + 'L' + s2N(t[0] - w * 0.65) + ' ' + s2N(t[1]) + 'H' + s2N(t[0] + w * 0.65) + 'L' + s2N(a[0] + w) + ' ' + s2N(a[1]) + 'Z';
    var sx = t[0], sy = t[1];
    for (var j = 0; j < 9; j++) { var r = 5 + j * 3.2; sm += 'M' + s2N(sx + j * 7 - r) + ' ' + s2N(sy - 4 - j * 11) + 'a' + s2N(r) + ' ' + s2N(r * 0.7) + ' 0 1 0 ' + s2N(2 * r) + ' 0a' + s2N(r) + ' ' + s2N(r * 0.7) + ' 0 1 0 ' + s2N(-2 * r) + ' 0z'; }
  });
  b.add(s2Path(sm, s2Mix(s2FogC(c), pink, 0.25), 'opacity=".35"'));
  b.add(s2Path(ch, s2Mix(P.near, P.ink, 0.3)));
  /* стеклянный массив: двускатные пролёты вдоль z */
  var Z0 = 46, Z1 = 230, X0 = -42, X1 = 42, bw = 4, wh = 6, rh = 1.1;
  b.def(s2Lin(b.id('rA'), 0, 0, 0, 1, [[0, s2Mix(yel, '#ffffff', 0.2)], [1, s2Mix(pink, yel, 0.3)]]));
  b.def(s2Lin(b.id('rB'), 0, 0, 0, 1, [[0, s2Mix(pink, '#ffffff', 0.1)], [1, s2Mix(pink, P.acc, 0.3)]]));
  var front = s2Poly([Pr(X0, 0, Z0), Pr(X1, 0, Z0), Pr(X1, wh, Z0), Pr(X0, wh, Z0)]);
  var side = s2Poly([Pr(X0, 0, Z0), Pr(X0, wh, Z0), Pr(X0, wh, Z1), Pr(X0, 0, Z1)]);
  b.add(s2Path(side, s2Mix(pink, P.mid, 0.4)));
  var ra = '', rb = '', ridge = '', fg = '';
  for (var x = X0; x < X1 - 0.1; x += bw) {
    var xm = x + bw / 2;
    ra += s2Poly([Pr(x, wh, Z0), Pr(xm, wh + rh, Z0), Pr(xm, wh + rh, Z1), Pr(x, wh, Z1)]);
    rb += s2Poly([Pr(xm, wh + rh, Z0), Pr(x + bw, wh, Z0), Pr(x + bw, wh, Z1), Pr(xm, wh + rh, Z1)]);
    ridge += 'M' + s2Pt(Pr(xm, wh + rh, Z0)) + 'L' + s2Pt(Pr(xm, wh + rh, Z1));
    fg += 'M' + s2Pt(Pr(x, wh, Z0)) + 'L' + s2Pt(Pr(xm, wh + rh, Z0)) + 'L' + s2Pt(Pr(x + bw, wh, Z0));
  }
  b.add(s2Path(ra, b.url('rA'), 'opacity=".95"'));
  b.add(s2Path(rb, b.url('rB'), 'opacity=".9"'));
  var cross = '';
  for (var z = Z0 + 8; z < Z1; z += 8 + (z - Z0) * 0.08) cross += 'M' + s2Pt(Pr(X0, wh, z)) + 'L' + s2Pt(Pr(X1, wh, z));
  b.add(s2Line(cross, s2Mix(P.near, pink, 0.3), 0.5, 'opacity=".45"'));
  b.add(s2Line(ridge, '#fff6e8', 0.6, 'opacity=".55"'));
  b.def(s2Lin(b.id('fw'), 0, 0, 0, 1, [[0, '#fff1dc'], [1, s2Mix(pink, yel, 0.5)]]));
  b.add(s2Path(front + 'M' + s2Pt(Pr(X0, wh, Z0)) + fg.replace(/M[^L]+/g, '') .replace(/^L/, 'L') + 'Z', b.url('fw'), 'opacity=".9"'));
  var mul = '';
  for (x = X0; x <= X1; x += 2) { var p0 = Pr(x, 0, Z0), p1 = Pr(x, wh, Z0); mul += 'M' + s2Pt(p0) + 'L' + s2Pt(p1); }
  mul += 'M' + s2Pt(Pr(X0, 3, Z0)) + 'L' + s2Pt(Pr(X1, 3, Z0));
  b.add(s2Line(mul + fg, s2Mix(P.near, pink, 0.25), 0.8, 'opacity=".75"'));
  var pl = '';
  for (x = X0 + 1; x < X1; x += 2) { var q0 = Pr(x, 0, Z0), q1 = Pr(x + 1.2, 2.2, Z0); pl += s2Rect(q0[0], q1[1], q1[0] - q0[0], q0[1] - q1[1]); }
  b.add(s2Path(pl, s2Mix(P.near, '#3a5a2a', 0.0), 'opacity=".25"'));
  /* дорога с фонарями к комплексу */
  b.def(s2Lin(b.id('rd'), 0, 0, 0, 1, [[0, s2Mix(P.mid, pink, 0.2)], [1, s2Mix(P.ink, P.near, 0.4)]]));
  var RX = function (z, e) { var t = (z - 12) / (Z0 - 2 - 12); return -3.5 + 7 * e + (1 - t) * 9; };
  b.add(s2Path(s2Poly([Pr(RX(Z0 - 2, 0), 0, Z0 - 2), Pr(RX(Z0 - 2, 1), 0, Z0 - 2), Pr(RX(12, 1), 0, 12), Pr(RX(12, 0), 0, 12)]), b.url('rd')));
  b.add(s2Line('M' + s2Pt(Pr(RX(Z0 - 2, 0.5), 0, Z0 - 2)) + 'L' + s2Pt(Pr(RX(12, 0.5), 0, 12)), s2Mix(P.lit, '#ffffff', 0.4), 1, 'stroke-dasharray="8 10" opacity=".5"'));
  var lp = '';
  for (k = 0; k < 4; k++) { var zf = 16 + k * 7.5, xf = RX(zf, 1) + 1.5, a2 = Pr(xf, 0, zf), t2 = Pr(xf, 7, zf); lp += s2Rect(a2[0] - 1, t2[1], 2, a2[1] - t2[1]); s2Lamp(b, t2[0], t2[1], 1.4, 0.5 + 0.6 * n); }
  b.add(s2Path(lp, P.ink));
  s2Fog(b, 'f1', HZ - 20, 50, 0.4);
  var gr = '';
  for (var i = 0; i < 100; i++) { var gx = c.r() * 820 - 10, gy = 540 + c.r() * 70, gh = 4 + c.r() * 9; gr += 'M' + s2N(gx) + ' ' + s2N(gy) + 'l1 ' + s2N(-gh) + 'l1 ' + s2N(gh) + 'z'; }
  b.add(s2Path(gr, P.ink, 'opacity=".55"'));
  s2Grain(b, 220);
  return b.out();
};

/* ---------- 9. north ---------- */
SCN.north = function (c) {
  var b = s2B(c), P = c.P, n = s2Night(c), HZ = 380;
  /* сияние: сильное ночью, слабое днём */
  var sk0 = s2Hex(c.P.sky[c.P.sky.length - 1]), dark = s2Lum(c.P.sky[0]) < 0.22 && (n > 0.6 || sk0[2] > sk0[0] + 8);
  var au = dark ? 0.35 + 0.45 * n : 0;
  b.def(s2Lin(b.id('au'), 0, 0, 0, 1, [[0, '#7dffc4', 0], [0.55, '#5ff0b0', 0.7], [1, '#3ad49a', 0]]));
  b.def(s2Lin(b.id('au2'), 0, 0, 0, 1, [[0, '#b48cff', 0], [0.6, '#7fe8ff', 0.5], [1, '#5ff0b0', 0]]));
  var ad = '', ad2 = '';
  for (var L = 0; L < 3; L++) {
    var y0 = 120 + L * 46, ph = c.r() * 6, d = 'M-20 ' + (y0 + 60);
    for (var x = -20; x <= 820; x += 20) d += 'L' + x + ' ' + s2N(y0 + Math.sin(x * 0.008 + ph) * 34 + Math.sin(x * 0.021 + ph) * 12);
    for (x = 820; x >= -20; x -= 20) d += 'L' + x + ' ' + s2N(y0 + 70 + Math.sin(x * 0.008 + ph) * 34 + Math.sin(x * 0.023 + ph) * 8);
    if (L === 1) ad2 += d + 'Z'; else ad += d + 'Z';
  }
  if (au > 0) { b.add(s2Path(ad, b.url('au'), 'opacity="' + s2N(au) + '"')); b.add(s2Path(ad2, b.url('au2'), 'opacity="' + s2N(au * 0.8) + '"')); }
  var str = '';
  for (var i = 0; i < 70; i++) { var sx = c.r() * 800, sy = c.r() * 300; str += s2Rect(sx, sy, 1.1, 1.1); }
  b.add(s2Path(str, '#ffffff', 'opacity="' + s2N(n * 0.8) + '"'));
  s2Sun(b, 590, HZ - 10, 17, 300, 1 - 0.6 * n);
  var snowFar = s2Mix(s2Mix(P.far, '#ffffff', 0.4), P.sky[P.sky.length - 1], 0.4);
  b.add(s2Path(s2RidgeD(c, HZ - 2, 14, HZ + 2, 0.6), s2Mix(P.far, s2FogC(c), 0.4)));
  /* панельные дома */
  var blocks = [[130, 60, 96, 118], [196, 42, 120, 104], [250, 128, 82, 100], [392, 52, 132, 120], [450, 150, 70, 96], [608, 70, 108, 112], [690, 110, 78, 96], [30, 90, 70, 96]];
  var pl = s2Lit(c, 1.1), bd = '', bs = '', wl = '', wd = '', seams = '';
  blocks.forEach(function (q) {
    var bx = q[0], bw = q[1], bh = q[2], by = q[3] + 300 - bh + (HZ - 400) + 18;
    var gy = HZ + 8 - (q[3] - 96) * 0.15;
    by = gy - bh;
    bd += s2Rect(bx, by, bw, bh);
    bs += s2Rect(bx + bw - 6, by, 6, bh);
    var cols = Math.floor((bw - 8) / 7.2), rows = Math.floor((bh - 6) / 8.6);
    var wn = s2Windows(c, bx + 4, by + 5, cols, rows, 3.6, 4.2, 3.6, 4.4, pl);
    wl += wn.lit; wd += wn.dark;
    for (var j = 1; j < Math.floor(bw / 22); j++) seams += 'M' + (bx + j * 22) + ' ' + by + 'v' + bh;
  });
  b.add(s2Path(bd, s2Mix(P.mid, P.far, 0.3)));
  b.add(s2Path(bs, s2Mix(P.near, P.mid, 0.3), 'opacity=".7"'));
  b.add(s2Path(wd, s2Mix(P.near, P.sky[1], 0.2), 'opacity=".55"'));
  b.add(s2Path(wl, P.lit, 'opacity=".95"'));
  b.add(s2Line(seams, P.near, 0.5, 'opacity=".4"'));
  var roof = '';
  blocks.forEach(function (q) { var gy = HZ + 8 - (q[3] - 96) * 0.15, by = gy - q[2]; roof += s2Rect(q[0] - 1, by - 2, q[1] + 2, 2.2); });
  b.add(s2Path(roof, snowFar));
  /* труба ТЭЦ с дымом столбом */
  var tx = 548, tb = HZ + 4, tt = 188;
  var sm = '';
  for (var j = 0; j < 12; j++) { var r = 7 + j * 2.6, yy = tt - 8 - j * 15, xx = tx + Math.sin(j * 0.7) * 3 + j * 0.6; sm += 'M' + s2N(xx - r) + ' ' + s2N(yy) + 'a' + s2N(r) + ' ' + s2N(r * 0.8) + ' 0 1 0 ' + s2N(2 * r) + ' 0a' + s2N(r) + ' ' + s2N(r * 0.8) + ' 0 1 0 ' + s2N(-2 * r) + ' 0z'; }
  b.def(s2Lin(b.id('sm'), 0, 0, 0, 1, [[0, snowFar, 0], [0.6, snowFar, 0.5], [1, snowFar, 0.8]]));
  b.add(s2Path(sm, b.url('sm')));
  b.add(s2Path('M' + (tx - 9) + ' ' + tb + 'L' + (tx - 5) + ' ' + tt + 'H' + (tx + 5) + 'L' + (tx + 9) + ' ' + tb + 'Z', s2Mix(P.near, P.mid, 0.2)));
  b.add(s2Path(s2Rect(tx - 6.6, tt + 20, 13.2, 9) + s2Rect(tx - 7.6, tt + 70, 15.2, 9), s2Mix(P.acc, P.mid, 0.4), 'opacity=".7"'));
  b.add('<circle cx="' + tx + '" cy="' + (tt - 2) + '" r="1.8" fill="#ff5a48"/><circle cx="' + tx + '" cy="' + (tt + 60) + '" r="1.5" fill="#ff5a48"/>');
  /* вышка и факел вдали */
  var fx = 700, ft = HZ - 70;
  b.add(s2Line('M' + (fx - 6) + ' ' + (HZ + 2) + 'L' + fx + ' ' + ft + 'L' + (fx + 6) + ' ' + (HZ + 2) + 'M' + (fx - 4) + ' ' + (HZ - 20) + 'L' + (fx + 4) + ' ' + (HZ - 44) + 'M' + (fx + 4) + ' ' + (HZ - 20) + 'L' + (fx - 4) + ' ' + (HZ - 44), s2Mix(P.near, P.mid, 0.3), 1));
  b.def(s2Rad(b.id('fl'), [[0, '#ffd27a', 0.8], [1, '#ff7a3a', 0]]));
  b.add('<circle cx="' + fx + '" cy="' + (ft - 4) + '" r="26" fill="' + b.url('fl') + '"/>');
  b.add(s2Path('M' + fx + ' ' + (ft - 14) + 'q5 8 0 13q-5 -5 0 -13z', '#ffe0a0'));
  /* снежная равнина */
  b.def(s2Lin(b.id('sn'), 0, 0, 0, 1, [[0, snowFar], [0.5, s2Mix(snowFar, P.mid, 0.3)], [1, s2Mix(P.mid, P.near, 0.4)]]));
  b.add('<rect x="-20" y="' + (HZ + 6) + '" width="840" height="' + (620 - HZ) + '" fill="' + b.url('sn') + '"/>');
  b.def(s2Lin(b.id('sg'), 0, 0, 0, 1, [[0, P.sun, 0.35 - 0.2 * n], [1, P.sun, 0]]));
  b.add(s2Path('M560 ' + (HZ + 6) + 'h60l90 214h-240z', b.url('sg')));
  var dr = '';
  for (L = 0; L < 4; L++) { var yb = HZ + 30 + L * L * 18 + L * 10, ph2 = c.r() * 6; dr += 'M-20 ' + (yb + 30); for (x = -20; x <= 820; x += 20) dr += 'L' + x + ' ' + s2N(yb + Math.sin(x * 0.01 + ph2) * (5 + L * 3)); dr += 'L820 ' + (yb + 30) + 'Z'; }
  b.add(s2Path(dr, s2Mix(P.mid, P.sky[1], 0.3), 'opacity=".2"'));
  var tr = '';
  tr += 'M380 600Q420 480 470 ' + (HZ + 14) + 'M396 600Q432 480 476 ' + (HZ + 14);
  b.add(s2Line(tr, s2Mix(P.mid, P.near, 0.3), 1.2, 'opacity=".45"'));
  /* столбы ЛЭП вдоль дороги */
  var pp = '', wires = '';
  [[150, 470, 56], [290, 420, 30], [370, 398, 16]].forEach(function (p) { pp += s2Rect(p[0] - 1.4, p[1] - p[2], 2.8, p[2]) + s2Rect(p[0] - p[2] * 0.2, p[1] - p[2], p[2] * 0.4, 2); });
  wires += 'M120 414Q220 410 284 390Q330 384 366 382M190 414Q240 404 296 390Q336 385 374 382';
  b.add(s2Path(pp, s2Mix(P.ink, P.near, 0.3)));
  b.add(s2Line(wires, s2Mix(P.ink, P.near, 0.3), 0.6, 'opacity=".7"'));
  var sn = '';
  for (i = 0; i < 90; i++) { var gx = c.r() * 820 - 10, gy = 520 + c.r() * 80, gh = 3 + c.r() * 9; sn += 'M' + s2N(gx) + ' ' + s2N(gy) + 'l0.8 ' + s2N(-gh) + 'l0.8 ' + s2N(gh) + 'z'; }
  b.add(s2Path(sn, P.ink, 'opacity=".45"'));
  s2Grain(b, 200);
  return b.out();
};

/* проекция с поворотом мира вокруг камеры: вид в три четверти */
function s2ProjY(K, HZ, cam, cx, th) {
  var cs = Math.cos(th), sn = Math.sin(th);
  return function (x, y, z) { var X = x * cs - z * sn, Z = x * sn + z * cs; if (Z < 0.3) Z = 0.3; return [cx + X * K / Z, HZ + (cam - y) * K / Z]; };
}
/* коробка в повёрнутом мире: видимые грани (камера в начале координат) */
function s2Box3(P, x0, x1, y0, y1, z0, z1, cam) {
  var o = { x: '', z: '', top: '' };
  var fx = x0 > 0 ? x0 : (x1 < 0 ? x1 : null), fz = z0 > 0 ? z0 : (z1 < 0 ? z1 : null);
  if (fx !== null) o.x = s2Poly([P(fx, y0, z0), P(fx, y1, z0), P(fx, y1, z1), P(fx, y0, z1)]);
  if (fz !== null) o.z = s2Poly([P(x0, y0, fz), P(x1, y0, fz), P(x1, y1, fz), P(x0, y1, fz)]);
  if (cam > y1) o.top = s2Poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)]);
  return o;
}
function s2Yard3(c, v) {
  var b = s2B(c), P = c.P, n = s2Night(c), dock = v === 'dock';
  var HZ = 312, K = 520, cam = dock ? 10 : 7, Pr = s2ProjY(K, HZ, cam, 470, dock ? 0.5 : 0.5), ZB = dock ? 58 : 50;
  s2Sun(b, dock ? 640 : 180, 330, 16, 260, 0.8);
  b.add(s2Path(s2RidgeD(c, 312, 26, 330, 1.2), s2Mix(P.far, s2FogC(c), 0.3)));
  s2Fog(b, 'f1', 262, 70, 0.55);
  b.def(s2Lin(b.id('yd'), 0, 0, 0, 1, [[0, s2Mix(P.mid, P.far, 0.35)], [0.35, s2Mix(P.near, P.mid, 0.5)], [1, s2Mix(P.ink, P.near, 0.4)]]));
  b.add('<rect x="-20" y="306" width="840" height="314" fill="' + b.url('yd') + '"/>');
  var H = dock ? 12 : 14, X0 = -60, X1 = 70;
  /* фасад вдоль x на z = ZB, торец x = X0 */
  var face = s2Poly([Pr(X0, 0, ZB), Pr(X1, 0, ZB), Pr(X1, H, ZB), Pr(X0, H, ZB)]);
  var end = s2Poly([Pr(X0, 0, ZB), Pr(X0, H, ZB), Pr(X0, H, ZB + 60), Pr(X0, 0, ZB + 60)]);
  var fb = dock ? s2Mix(P.mid, s2FogC(c), 0.35) : s2Mix(P.mid, P.near, 0.15);
  b.def(s2Lin(b.id('fc'), 0, 0, 1, 0, [[0, s2Mix(fb, P.sun, 0.2)], [1, s2Mix(fb, P.near, 0.3)]]));
  b.add(s2Path(end, s2Mix(P.near, P.mid, 0.35)));
  b.add(s2Path(face, b.url('fc')));
  var pan = '';
  for (var x = X0; x < X1; x += 2.4) pan += 'M' + s2Pt(Pr(x, 0.4, ZB)) + 'L' + s2Pt(Pr(x, H - 0.4, ZB));
  b.add(s2Line(pan, P.near, 0.6, 'opacity=".28"'));
  b.add(s2Line('M' + s2Pt(Pr(X0, H, ZB)) + 'L' + s2Pt(Pr(X1, H, ZB)) + 'M' + s2Pt(Pr(X0, H, ZB)) + 'L' + s2Pt(Pr(X0, H, ZB + 60)), s2Mix(P.sun, '#ffffff', 0.3), 1.4, 'opacity=".65"'));
  var lamps = [], refl = '';
  if (dock) {
    var dl = '', dc = '', ld = '', tr = [];
    for (var i = 0; i < 22; i++) {
      var dx = X0 + 3 + i * 5.4, open = (i % 3 !== 1) || c.r() < 0.3;
      var d = s2Poly([Pr(dx, 1.2, ZB), Pr(dx + 3, 1.2, ZB), Pr(dx + 3, 4.6, ZB), Pr(dx, 4.6, ZB)]);
      if (open) dl += d; else dc += d;
      var lp = Pr(dx + 1.5, 5.2, ZB); ld += s2Poly([Pr(dx + 1, 5.1, ZB), Pr(dx + 2, 5.1, ZB), Pr(dx + 2, 5.4, ZB), Pr(dx + 1, 5.4, ZB)]);
      if (open) { var a = Pr(dx + 1.5, 0, ZB - 6); refl += s2Rect(a[0] - 3, a[1], 6, 40 * K / 520 * 30 / (ZB - 6)); }
      var sx = Pr(dx + 1.5, 0, ZB - 8)[0]; if (sx > 300 && sx < 600 && i % 2 === 0) tr.push(dx + 0.25);
    }
    b.add(s2Path(dl, P.lit, 'opacity=".95"'));
    b.add(s2Path(dc, s2Mix(P.far, P.near, 0.45)));
    b.add(s2Path(ld, '#fff4dc'));
    b.add(s2Path(s2Poly([Pr(X0, 1.0, ZB - 0.1), Pr(X1, 1.0, ZB - 0.1), Pr(X1, 1.25, ZB - 0.1), Pr(X0, 1.25, ZB - 0.1)]), P.ink, 'opacity=".8"'));
    var sg = s2Poly([Pr(16, 9.4, ZB - 0.1), Pr(44, 9.4, ZB - 0.1), Pr(44, 10.6, ZB - 0.1), Pr(16, 10.6, ZB - 0.1)]);
    b.add(s2Path(sg, s2Mix(P.lit, '#ffffff', 0.55), 'opacity=".95"'));
    b.add(s2Path(refl, P.lit, 'opacity=".22"'));
    /* фуры хвостом к воротам: видим борт и кабину */
    var sideC = s2Mix(P.mid, P.sun, 0.12), topC = s2Mix(P.mid, P.far, 0.3), cabC = s2Mix(P.near, P.mid, 0.4);
    tr.sort(function (a, b2) { return b2 - a; });
    tr.forEach(function (tx) {
      var t1 = s2Box3(Pr, tx, tx + 2.5, 1.2, 4.1, ZB - 13.6, ZB, cam), cb = s2Box3(Pr, tx + 0.05, tx + 2.45, 0.9, 3.7, ZB - 16.4, ZB - 14, cam);
      b.add(s2Path(t1.top, topC) + s2Path(t1.x, sideC) + s2Path(t1.z, s2Mix(sideC, P.near, 0.35)));
      b.add(s2Path(cb.top, topC) + s2Path(cb.x, cabC) + s2Path(cb.z, s2Mix(cabC, P.ink, 0.3)));
      var w = s2Poly([Pr(tx + 0.05, 2.5, ZB - 16.2), Pr(tx + 0.05, 3.4, ZB - 16.2), Pr(tx + 0.05, 3.4, ZB - 15), Pr(tx + 0.05, 2.5, ZB - 15)]);
      b.add(s2Path(w, s2Mix(P.sky[2], P.near, 0.3)));
      var wh = '';
      [ZB - 15.4, ZB - 11.5, ZB - 3.2, ZB - 1.9].forEach(function (az) { var p = Pr(tx, 0.5, az), r = 0.5 * K / (az * 1.2); wh += 'M' + s2N(p[0] - r * 0.7) + ' ' + s2N(p[1]) + 'a' + s2N(r * 0.7) + ' ' + s2N(r) + ' 0 1 0 ' + s2N(r * 1.4) + ' 0a' + s2N(r * 0.7) + ' ' + s2N(r) + ' 0 1 0 ' + s2N(-r * 1.4) + ' 0z'; });
      b.add(s2Path(wh + s2Poly([Pr(tx, 0.9, ZB - 14), Pr(tx, 1.2, ZB - 14), Pr(tx, 1.2, ZB), Pr(tx, 0.9, ZB)]), P.ink));
      b.add(s2Line('M' + s2Pt(Pr(tx, 4.1, ZB - 13.6)) + 'L' + s2Pt(Pr(tx, 4.1, ZB)), s2Mix(P.lit, '#ffffff', 0.4), 1, 'opacity=".6"'));
      var hl = Pr(tx + 0.3, 1.3, ZB - 16.4); s2Lamp(b, hl[0], hl[1], 1.6, 0.4);
    });
    lamps = [[2, ZB - 20], [60, ZB - 14]];
  } else {
    /* гипермаркет: козырёк, вход, пустая вывеска, витражи */
    var e = s2Poly([Pr(14, 0, ZB - 0.1), Pr(28, 0, ZB - 0.1), Pr(28, 7.5, ZB - 0.1), Pr(14, 7.5, ZB - 0.1)]);
    b.def(s2Lin(b.id('en'), 0, 0, 0, 1, [[0, s2Mix(P.lit, '#ffffff', 0.4)], [1, P.lit]]));
    b.add(s2Path(e, b.url('en'), 'opacity=".95"'));
    var mu = '';
    for (x = 14; x <= 28; x += 1.4) mu += 'M' + s2Pt(Pr(x, 0, ZB - 0.1)) + 'L' + s2Pt(Pr(x, 7.5, ZB - 0.1));
    mu += 'M' + s2Pt(Pr(14, 3.2, ZB - 0.1)) + 'L' + s2Pt(Pr(28, 3.2, ZB - 0.1));
    b.add(s2Line(mu, s2Mix(P.near, P.ink, 0.3), 1));
    var cn = s2Box3(Pr, 11, 31, 4.4, 5.1, ZB - 7, ZB - 0.1, cam);
    b.add(s2Path(cn.top, s2Mix(P.mid, P.sun, 0.2)) + s2Path(cn.x, s2Mix(P.near, P.ink, 0.2)) + s2Path(cn.z, s2Mix(P.near, P.ink, 0.25)));
    b.add(s2Path(s2Poly([Pr(11, 4.35, ZB - 7), Pr(31, 4.35, ZB - 7), Pr(31, 4.5, ZB - 7), Pr(11, 4.5, ZB - 7)]), '#fff4dc'));
    var cl = '';
    [12, 30].forEach(function (px) { cl += s2Poly([Pr(px, 0, ZB - 6.6), Pr(px + 0.3, 0, ZB - 6.6), Pr(px + 0.3, 4.4, ZB - 6.6), Pr(px, 4.4, ZB - 6.6)]); });
    b.add(s2Path(cl, P.ink));
    b.add(s2Path(s2Poly([Pr(8, 10.2, ZB - 0.1), Pr(36, 10.2, ZB - 0.1), Pr(36, 12.4, ZB - 0.1), Pr(8, 12.4, ZB - 0.1)]), s2Mix(P.lit, '#ffffff', 0.6)));
    var wb = '';
    [-20, -8, 2, 42, 54].forEach(function (wx) { wb += s2Poly([Pr(wx, 2.2, ZB - 0.1), Pr(wx + 9, 2.2, ZB - 0.1), Pr(wx + 9, 4, ZB - 0.1), Pr(wx, 4, ZB - 0.1)]); });
    b.add(s2Path(wb, P.lit, 'opacity="' + (0.4 + 0.5 * n) + '"'));
    var ep = Pr(21, 0, ZB - 5);
    b.def(s2Rad(b.id('eg'), [[0, P.lit, 0.5], [1, P.lit, 0]]));
    b.add('<ellipse cx="' + s2N(ep[0]) + '" cy="' + s2N(ep[1]) + '" rx="150" ry="34" fill="' + b.url('eg') + '"/>');
    /* тележки у входа */
    var cr = '';
    for (i = 0; i < 10; i++) { var cp = Pr(33 + i * 0.5, 0, ZB - 4), k = K / (ZB - 4) * 0.06; cr += 'M' + s2N(cp[0]) + ' ' + s2N(cp[1]) + 'l' + s2N(k * 5) + ' ' + s2N(-k * 16) + 'h' + s2N(k * 16) + 'l' + s2N(-k * 3) + ' ' + s2N(k * 12) + 'h' + s2N(-k * 15); }
    b.add(s2Line(cr, s2Mix(P.sun, P.far, 0.2), 0.8, 'opacity=".85"'));
    lamps = [[-6, ZB - 30], [62, ZB - 24]];
  }
  /* разметка площадки */
  var st = '';
  for (var j = -8; j <= 20; j++) st += 'M' + s2Pt(Pr(j * 2.8, 0, ZB - 21)) + 'L' + s2Pt(Pr(j * 2.8, 0, ZB - 26));
  for (j = -8; j <= 20; j++) st += 'M' + s2Pt(Pr(j * 2.8, 0, ZB - 30)) + 'L' + s2Pt(Pr(j * 2.8, 0, ZB - 35));
  st += 'M' + s2Pt(Pr(-30, 0, ZB - 17)) + 'L' + s2Pt(Pr(60, 0, ZB - 17));
  b.add(s2Line(st, s2Mix(P.sky[P.sky.length - 1], '#ffffff', 0.5), 1, 'opacity=".35"'));
  if (!dock) {
    /* машины силуэтами в рядах */
    var cd = '', cg = '', ct = '';
    [ZB - 24, ZB - 33].forEach(function (zr, row) {
      for (var q = -8; q <= 20; q++) {
        if (c.r() < 0.4 || (q > 5 && q < 10 && !row)) continue;
        var p0 = Pr(q * 2.8 + 1.4, 0.1, zr), kk = K / (zr + q * 2.8 * Math.sin(0.55)) * 1.0, cx = p0[0], cy = p0[1];
        if (kk < 0) continue;
        cd += 'M' + s2N(cx - 0.9 * kk) + ' ' + s2N(cy) + 'v' + s2N(-0.6 * kk) + 'q0 ' + s2N(-0.14 * kk) + ' ' + s2N(0.14 * kk) + ' ' + s2N(-0.16 * kk) + 'l' + s2N(0.16 * kk) + ' ' + s2N(-0.4 * kk) + 'h' + s2N(1.0 * kk) + 'l' + s2N(0.16 * kk) + ' ' + s2N(0.4 * kk) + 'q' + s2N(0.14 * kk) + ' ' + s2N(0.02 * kk) + ' ' + s2N(0.14 * kk) + ' ' + s2N(0.16 * kk) + 'v' + s2N(0.6 * kk) + 'z';
        cg += 'M' + s2N(cx - 0.58 * kk) + ' ' + s2N(cy - 0.78 * kk) + 'l' + s2N(0.13 * kk) + ' ' + s2N(-0.33 * kk) + 'h' + s2N(0.9 * kk) + 'l' + s2N(0.13 * kk) + ' ' + s2N(0.33 * kk) + 'z';
        ct += s2Rect(cx - 0.8 * kk, cy - 0.58 * kk, 0.22 * kk, 0.08 * kk) + s2Rect(cx + 0.58 * kk, cy - 0.58 * kk, 0.22 * kk, 0.08 * kk);
      }
    });
    b.add(s2Path(cd, s2Mix(P.ink, P.near, 0.45)));
    b.add(s2Path(cg, s2Mix(P.sky[1], P.near, 0.5), 'opacity=".85"'));
    b.add(s2Path(ct, '#ff4a3a', 'opacity=".8"'));
  }
  /* мачты с прожекторами и конусами света */
  b.def(s2Lin(b.id('cn'), 0, 0, 0, 1, [[0, P.lit, 0.4 + 0.25 * n], [1, P.lit, 0]]));
  var md = '';
  lamps.forEach(function (L) {
    var hgt = dock ? 18 : 10, a = Pr(L[0], 0, L[1]), t = Pr(L[0], hgt, L[1]), w = Math.max(1.2, 0.18 * K / L[1]);
    md += s2Rect(a[0] - w / 2, t[1], w, a[1] - t[1]) + s2Rect(t[0] - w * 4, t[1] - w, w * 8, w);
    var g1 = Pr(L[0] - 5, 0, L[1] + 3), g2 = Pr(L[0] + 5, 0, L[1] - 3);
    b.add(s2Path('M' + s2N(t[0] - w * 3) + ' ' + s2N(t[1]) + 'L' + s2N(t[0] + w * 3) + ' ' + s2N(t[1]) + 'L' + s2N(g2[0] + 30) + ' ' + s2N(a[1] + 6) + 'L' + s2N(g1[0] - 30) + ' ' + s2N(a[1] + 6) + 'Z', b.url('cn'), 'opacity="' + s2N(0.35 + 0.4 * n) + '"'));
    b.def(s2Rad(b.id('pl' + L[0]), [[0, P.lit, 0.45], [1, P.lit, 0]]));
    b.add('<ellipse cx="' + s2N(a[0]) + '" cy="' + s2N(a[1] + 4) + '" rx="110" ry="18" fill="' + b.url('pl' + L[0]) + '"/>');
    s2Lamp(b, t[0] - w * 2, t[1] + 1, 1.8, 0.6 + 0.5 * n); s2Lamp(b, t[0] + w * 2, t[1] + 1, 1.8, 0.6 + 0.5 * n);
    refl += s2Rect(a[0] - 2, a[1] + 4, 4, 70);
  });
  b.add(s2Path(md, P.ink));
  /* мокрый асфальт: отсветы */
  b.add(s2Path(refl, P.lit, 'opacity=".18"'));
  b.add(s2Path(s2Ripples(c, 430, 600, 60, -20, 820, 40), s2Mix(P.sky[2], P.lit, 0.3), 'opacity=".18"'));
  s2Grain(b, 200);
  return b.out();
}
