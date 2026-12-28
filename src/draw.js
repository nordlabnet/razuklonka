/* Чертёж как набор простых элементов в метрах. Из него делаются экран (SVG), PDF и DXF, поэтому они всегда совпадают.
   {t:'poly',r:[кольца],f:заливка,s:цвет,w:мм,l:слой,d:штрих} {t:'line',a,b,...} {t:'text',p,x:текст,h:высота м,a:угол°,c:цвет,al} {t:'circle',p,r,...} */
(function (root) {
'use strict';
const U = root.RZCore.util;
const C = { ink: '#14161a', thin: '#8b8f98', water: '#0a5cff', ridge: '#14161a', red: '#e4002b', D: '#dfe6ee' };
const nf = (x, d = 0) => Number(x).toFixed(d).replace('.', ',');
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const catOf = v => root.RZCore.SERIES[v.cat];
const isDia = (cat, m) => !!cat.counter && cat.counter.includes(m);
const wool = cat => cat.material === 'Каменная вата', FILLER = cat => wool(cat) ? 'вата' : 'пена';
const upright = a => { a = ((a % 360) + 360) % 360; return a > 90.5 && a <= 270.5 ? a - 180 : a > 270.5 ? a - 360 : a; };
const deg = d => Math.atan2(d[1], d[0]) * 180 / Math.PI;
function pole(poly) {
  const b = U.bbox(poly), E = U.edgesOf(poly); const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; let best = null, bd = 0, bs = 0;
  for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const p = [b[0] + (i + .5) * (b[2] - b[0]) / 15, b[1] + (j + .5) * (b[3] - b[1]) / 15]; if (!U.inPoly(p, poly)) continue; let d = 1e9; for (const e of E) d = Math.min(d, U.segDist(p, e.a, e.b)); const s = d - .05 * Math.hypot(p[0] - c[0], p[1] - c[1]); if (!best || s > bs) { bs = s; bd = d; best = p; } }
  return best && { p: best, d: bd };
}
function arrow(o, a, b, col, w, l, hs) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], h = Math.min(hs, d / 2); o.push({ t: 'line', a, b: [b[0] - u[0] * h * .8, b[1] - u[1] * h * .8], s: col, w, l }, { t: 'poly', r: [[b, [b[0] - u[0] * h - u[1] * h * .32, b[1] - u[1] * h + u[0] * h * .32], [b[0] - u[0] * h + u[1] * h * .32, b[1] - u[1] * h - u[0] * h * .32]]], f: col, l }); }
function outline(inp, o, k, dims) {
  o.push({ t: 'poly', r: [inp.contour], s: C.ink, w: .6, l: 'KONTUR' }); inp.holes.forEach((h, i) => { o.push({ t: 'poly', r: [h], f: '#ffffff', s: C.ink, w: .5, l: 'OTVERSTIYA' }); const b = U.bbox([h]); o.push({ t: 'line', a: h[0], b: h[h.length >> 1], s: C.thin, w: .15, l: 'OTVERSTIYA' }); });
  if (dims) { const r = U.ccw(inp.contour); r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .8 || r.length > 40) return; const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], q = 2.7 * k; o.push({ t: 'text', p: [(a[0] + b[0]) / 2 + n[0] * q, (a[1] + b[1]) / 2 + n[1] * q], x: nf(l, 2), h: k, a: upright(deg([b[0] - a[0], b[1] - a[1]])), c: C.ink, al: 'middle', l: 'RAZMERY' }); });
    // углы, кроме прямых и плавных изломов дуги
    if (r.length <= 40) r.forEach((b, i) => { const a = r[(i + r.length - 1) % r.length], c = r[(i + 1) % r.length], p = [a[0] - b[0], a[1] - b[1]], q = [c[0] - b[0], c[1] - b[1]], lp = Math.hypot(...p), lq = Math.hypot(...q); if (Math.min(lp, lq) < .8) return;
      const g = ((deg(p) - deg(q)) % 360 + 360) % 360; if (Math.abs(g - 90) < .05 || Math.abs(g - 270) < .05 || Math.abs(g - 180) < 20) return;
      const m = (deg(q) + g / 2) * Math.PI / 180, z = Math.min(6 * k, 2.4 * k / Math.max(.25, Math.sin(Math.min(g, 180) * Math.PI / 360))); o.push({ t: 'text', p: [b[0] + z * Math.cos(m), b[1] + z * Math.sin(m)], x: nf(g, 1) + '°', h: .85 * k, c: C.ink, al: 'middle', m: 1, halo: 1, l: 'RAZMERY' }); }); }
}
function drains(v, o, k, flow) {
  v.drains.forEach(d => { const r = .75 * k; if (d.kind === 'facade') o.push({ t: 'poly', r: [[[d.p[0] - r, d.p[1] - r], [d.p[0] + r, d.p[1] - r], [d.p[0] + r, d.p[1] + r], [d.p[0] - r, d.p[1] + r]]], f: C.water, s: '#ffffff', w: .3, l: 'VORONKI' }); else o.push({ t: 'circle', p: d.p, r, f: C.water, s: '#ffffff', w: .3, l: 'VORONKI' });
    o.push({ t: 'text', p: [d.p[0] + 1.1 * k, d.p[1] + 1.05 * k], x: d.id, h: 1.15 * k, c: C.water, b: 1, l: 'VORONKI' });
    const h = v.cap && v.cap.list.find(x => x.id === d.id); if (h && flow) o.push({ t: 'text', p: [d.p[0] + 1.1 * k, d.p[1] + 2.5 * k], x: `${nf(h.Q, 1)} из ${nf(h.q, 1)} л/с`, h: .9 * k, c: h.ok ? C.water : C.red, b: 1, halo: 1, l: h.ok ? 'VORONKI' : 'PEREGRUZ' });
    if (h && !h.ok) o.push({ t: 'circle', p: d.p, r: 1.5 * k, s: C.red, w: .7, l: 'PEREGRUZ' }); });
}
function lines(v, o, k, labels) {
  for (const L of v.lines) {
    const l = Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]); if (l < .15 || L.kind === 'break') continue;
    if (L.kind === 'ridge') { o.push({ t: 'line', a: L.a, b: L.b, s: C.ridge, w: .35, d: [2.4, .8, .5, .8], l: 'KONKI' }); continue; }
    o.push({ t: 'line', a: L.a, b: L.b, s: C.water, w: .5, l: 'ENDOVY' });
    if (labels && l > 5 * k) { const m = [(L.a[0] + L.b[0]) / 2, (L.a[1] + L.b[1]) / 2], q = 1.1 * k; arrow(o, [m[0] - L.down[0] * q, m[1] - L.down[1] * q], [m[0] + L.down[0] * q, m[1] + L.down[1] * q], C.water, .5, 'ENDOVY', 1.3 * k); const n = [-L.down[1], L.down[0]], s = n[1] < 0 ? -1 : 1; o.push({ t: 'text', p: [m[0] + n[0] * s * .9 * k, m[1] + n[1] * s * .9 * k], x: nf(L.slope, 2) + ' %', h: .85 * k, a: upright(deg(L.down)), c: C.water, al: 'middle', l: 'ENDOVY' }); }
  }
}
// k — высота основного текста на чертеже в метрах (зависит от масштаба)
function sheets(res, v, k) {
  const inp = res.input, S = [], base = inp.params.baseLevel;
  const cat = catOf(v), P = cat.plates, fm = cat.filler.main, L4 = a => a.join(', '), dia = v.pieces.some(p => p.kind === 'counter');
  const maxRow = Math.max(...v.pieces.filter(p => !p.flat && p.kind === 'main').map(p => p.row), 1);
  { const o = [];
    for (const kind of ['main', 'counter']) for (const p of v.pieces) if (p.kind === kind && !p.flat) {
      o.push({ t: 'poly', r: p.poly, f: kind === 'main' ? mix('#fdf6e3', '#e2a53a', p.row / (maxRow + 1)) : mix('#fbe3e4', '#ee8d93', Math.min(1, p.row / 6)), s: kind === 'main' ? '#8a7440' : '#a3262f', w: .13, l: 'PLITY_' + p.mark, g: 1 });
      if (!p.full) tag(o, p, kind === 'main' ? '#4b3c12' : '#7d0d18');
      else { const q = pole(p.poly); if (q && q.d > .1) o.push({ t: 'text', p: q.p, x: p.mark + (p.nf ? `+${p.nf}${cat.filler[kind]}` : ''), h: .15, a: upright(deg([-p.dir[1], p.dir[0]])), c: kind === 'main' ? '#4b3c12' : '#7d0d18', al: 'middle', m: 1, l: 'MARKI', g: 1 }); }
    }
    lines(v, o, k, false); outline(inp, o, k, true); drains(v, o, k);
    S.push({ id: 'wedges', title: 'План клиновидных плит', prims: o, note: `${L4(cat.main)} — основной уклон ${nf(P[cat.main[0]].slope, 1)} %. ${dia ? `${L4(cat.counter)} — контруклон ${nf(P[cat.counter[0]].slope, 1)} %. ` : ''}+1${fm}, +2${fm} — число плоских плит под клином. Клин тонким краем к ендове. Номер вида ${cat.main[0]}-7 — подрезанная деталь, её размеры на картах раскроя.` }); }
  { const o = [];
    v.facets.forEach(f => o.push({ t: 'poly', r: f.poly[0], f: f.kind === 'main' ? '#ffffff' : '#fdeeee', s: '#d6d8dd', w: .1, l: 'SKATY' }));
    inp.bans.zones.forEach((z, i) => { o.push({ t: 'poly', r: [z], s: C.red, w: .3, d: [1.5, 1], l: 'ZAPRETY' }); const b = U.bbox([z]); o.push({ t: 'text', p: [b[0] + .4 * k, b[3] - 1.3 * k], x: `З${i + 1}`, h: k, c: C.red, l: 'ZAPRETY' }); });
    v.facets.forEach(f => { const q = pole(f.poly[0]); if (!q || q.d < .7 * k) return; const g = Math.hypot(...f.g), u = [-f.g[0] / g, -f.g[1] / g], l = Math.min(2.2 * k, q.d * .8); arrow(o, [q.p[0] - u[0] * l, q.p[1] - u[1] * l], [q.p[0] + u[0] * l, q.p[1] + u[1] * l], C.ink, .25, 'STRELKI', 1.1 * k); if (q.d > 1.3 * k) { const n = [-u[1], u[0]], s = n[1] < -.01 || (Math.abs(n[1]) < .01 && n[0] > 0) ? -1 : 1; o.push({ t: 'text', p: [q.p[0] + n[0] * s * .7 * k, q.p[1] + n[1] * s * .7 * k], x: nf(g * 100, 1) + ' %', h: .85 * k, a: upright(deg(u)), c: C.ink, al: 'middle', l: 'STRELKI' }); } });
    lines(v, o, k, true); outline(inp, o, k, true); drains(v, o, k, true);
    const put = []; for (const m of v.marks) { const w = 3.6 * k, bx = [m.p[0] - .4 * k, m.p[1] - 1.6 * k, m.p[0] + w, m.p[1] + .4 * k]; if (put.some(b => bx[0] < b[2] && b[0] < bx[2] && bx[1] < b[3] && b[1] < bx[3])) continue; put.push(bx);
      const e = .32 * k; o.push({ t: 'line', a: [m.p[0] - e, m.p[1] - e], b: [m.p[0] + e, m.p[1] + e], s: C.ink, w: .2, l: 'OTMETKI' }, { t: 'line', a: [m.p[0] - e, m.p[1] + e], b: [m.p[0] + e, m.p[1] - e], s: C.ink, w: .2, l: 'OTMETKI' }, { t: 'text', p: [m.p[0] + .5 * k, m.p[1] - 1.25 * k], x: base ? `${base + m.h / 1000 >= 0 ? '+' : ''}${nf(base + m.h / 1000, 3)}` : `h=${Math.round(m.h)}`, h: .9 * k, c: C.ink, b: 1, halo: 1, l: 'OTMETKI' }); }
    S.push({ id: 'slopes', title: 'Схема уклонов', prims: o, note: (base ? 'Отметки верха утеплителя, м. ' : 'h — толщина утеплителя, мм. ') + 'Синие линии — ендовы с уклоном, штрихпунктир — коньки, стрелки — сток воды. У воронок: приток при расчётном дожде из пропускной способности.' }); }
  const lay = [...new Set(v.pieces.filter(p => p.flat).map(p => p.kind + '|' + p.layer))].sort((a, b) => (a[0] === 'm' ? 0 : 1) - (b[0] === 'm' ? 0 : 1) || a.split('|')[1] - b.split('|')[1]);
  for (const q of lay) { const [kind, n] = q.split('|'), o = [], fk = cat.filler[kind];
    for (const p of v.pieces) if (p.flat && p.kind === kind && p.layer === +n) { o.push({ t: 'poly', r: p.poly, f: p.full ? '#dfe6ee' : '#c3d0de', s: '#56687c', w: .13, l: `DOBOR_${kind === 'main' ? 'OSN' : 'ROMB'}_${n}`, g: 1 }); if (!p.full) tag(o, p, '#2c3b4b'); }
    lines(v, o, k, false); outline(inp, o, k, true); drains(v, o, k);
    S.push({ id: `D-${kind}-${n}`, mark: fk, title: `Доборные плиты ${fk}, ${kind === 'main' ? 'под основным уклоном' : 'под ромбами'}, слой ${n}`, prims: o, note: `${fk} — плоская плита ${RZSeries.size(P[fk])}. Тёмные плиты подрезаются, номер детали ${fk}-… — на картах раскроя.` }); }
  return S;
}
// где и как написать номер, чтобы он поместился внутри детали: пробуем вдоль и поперёк
function fitText(poly, dir, n, max) {
  const q = pole(poly); if (!q) return null; let best = null;
  for (const u of [dir, [-dir[1], dir[0]]]) { let m = 1e9; // до края вдоль строки в обе стороны
    for (const r of poly) r.forEach((a, i) => { const b = r[(i + 1) % r.length], e = [b[0] - a[0], b[1] - a[1]], D = u[0] * e[1] - u[1] * e[0]; if (Math.abs(D) < 1e-12) return; const w = [a[0] - q.p[0], a[1] - q.p[1]], t = (w[0] * e[1] - w[1] * e[0]) / D, z = (w[0] * u[1] - w[1] * u[0]) / D; if (z >= 0 && z <= 1) m = Math.min(m, Math.abs(t)); });
    const h = Math.min(max, q.d * 1.2, 2 * m / (n * .8)); if (!best || h > best.h * 1.05) best = { p: q.p, h, a: upright(deg(u)) }; }
  return best;
}
function tag(o, p, c) { const f = p.name && fitText(p.poly, p.dir, p.name.length, .13); if (f) o.push({ t: 'text', p: f.p, x: p.name, h: Math.max(.012, f.h), a: f.a, c, al: 'middle', m: 1, l: 'MARKI', g: 1 }); }

// ---------- карты раскроя ----------
/* Одна карта: плита в масштабе, детали с номерами, линии реза, размеры от краёв плиты в мм. q — метров в миллиметре бумаги, (ox, oy) — левый верхний угол ячейки.
   Плита всегда лежит длинной стороной по горизонтали: тонкий край слева, а если клин растёт поперёк длинной стороны, то сверху. Вид сверху. */
const CELL = { w: 97, h: 61, scale: 15 };
const FOAM = .01; // щель уже 10 мм не закрывают деталью: пена (инструкция ТЕХНОНИКОЛЬ), у ваты полоска той же ваты
const turned = p => p.run < p.across;
const edgeWord = p => !p.slope ? 'размеры от левого нижнего угла' : turned(p) ? 'тонкий край сверху' : 'тонкий край слева';
function cardPrims(cat, c, ox, oy, q) {
  const pl = cat.plates[c.mark], L = pl.run / 1000, W = pl.across / 1000, turn = turned(pl), w = turn ? W : L, h = turn ? L : W, o = [];
  const X0 = ox + 8.5 * q, Y0 = oy - 12.5 * q - h, at = turn ? p => [X0 + p[1], Y0 + L - p[0]] : p => [X0 + p[0], Y0 + p[1]], T = 1.9 * q, E = 6e-4;
  const text = (x, y, s, o1) => o.push({ t: 'text', p: [x, y], x: s, h: T, c: C.ink, l: 'RASKROY_RAZMERY', ...o1 });
  const thin = c.parts.filter(p => p.thin < FOAM).map(p => p.name);
  text(X0, oy - 3.2 * q, `Карта ${c.no}. Плита ${c.mark}, ${c.count} шт`, { h: 2.5 * q, b: 1, l: 'RASKROY_NOMERA' });
  text(X0 + w, oy - 3.2 * q, thin.length ? `${[...new Set(thin)].join(', ')}: ${FILLER(cat)}` : edgeWord(pl), { h: 1.7 * q, al: 'end', c: '#5a5f69' });
  o.push({ t: 'poly', r: [[[X0, Y0], [X0 + w, Y0], [X0 + w, Y0 + h], [X0, Y0 + h]]], f: '#f0f0ee', s: C.ink, w: .2, l: 'RASKROY_PLITA' });
  const side = { l: new Map(), r: new Map(), b: new Map(), t: new Map() }, tags = [];
  for (const part of c.parts) {
    const poly = part.poly.map(r => r.map(at)); o.push({ t: 'poly', r: poly, f: !pl.slope ? '#d3dde8' : isDia(cat, c.mark) ? '#f7cfd1' : '#f6e0b4', l: 'RASKROY_DETAL', s: C.ink, w: .15 });
    part.poly.forEach((r, i) => r.forEach((a, j) => { const b = r[(j + 1) % r.length], on = z => Math.abs(z) < E;
      const p = poly[i][j], n = poly[i][(j + 1) % r.length], x = p[0] - X0, y = p[1] - Y0, l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l < 1e-4) return;
      if (!((on(a[0]) && on(b[0])) || (on(a[0] - L) && on(b[0] - L)) || (on(a[1]) && on(b[1])) || (on(a[1] - W) && on(b[1] - W)))) {
        o.push({ t: 'line', a: p, b: n, s: C.ink, w: .5, l: 'RASKROY_REZ' });
        if (Math.abs(a[0] - b[0]) > 2e-3 && Math.abs(a[1] - b[1]) > 2e-3 && l > 14 * q) { const u = [(n[0] - p[0]) / l, (n[1] - p[1]) / l], g = upright(deg(u)), s = (U.areaRing(poly[i]) > 0 ? -1.5 : 1.5) * q; // снаружи детали
          tags.push({ t: 'text', p: [(p[0] + n[0]) / 2 - u[1] * s, (p[1] + n[1]) / 2 + u[0] * s], x: 'рез ' + Math.round(l * 1000), h: 1.6 * q, a: g, c: C.ink, al: 'middle', m: 1, l: 'RASKROY_RAZMERY' }); }
      }
      // размер выносится на ближайшую сторону плиты, на которой лежит точка; для точки внутри плиты — на ближнюю, пунктиром
      const put = (m, k, from) => { const v = Math.round(k * 1000), z = m.get(v); if (!z || Math.abs(from) < Math.abs(z)) m.set(v, from); };
      if (!on(x) && !on(x - w)) put(y > h / 2 ? side.t : side.b, x, y > h / 2 ? h - y : y);
      if (!on(y) && !on(y - h)) put(x > w / 2 ? side.r : side.l, y, x > w / 2 ? w - x : x);
    }));
    const f = fitText(poly, [1, 0], part.name.length, 3 * q); if (f) tags.push({ t: 'text', p: f.p, x: part.name, h: Math.max(1.4 * q, f.h), a: f.a, c: C.ink, b: 1, halo: f.h < 1.4 * q ? 1 : 0, al: 'middle', m: 1, l: 'RASKROY_NOMERA' });
  }
  // одинаковое число с двух сторон не повторяем
  for (const [a, b] of [['t', 'b'], ['r', 'l']]) for (const v of [...side[a].keys()]) if (side[b].has(v)) (side[b].get(v) <= side[a].get(v) + E ? side[a] : side[b]).delete(v);
  for (const k of 'lrbt') { const hor = k === 'b' || k === 't', len = hor ? w : h, vs = [...side[k].keys()].sort((a, b) => a - b), gap = 2.3 * q, z = [];
    vs.forEach((v, i) => { z[i] = Math.max(v / 1000, i ? z[i - 1] + gap : -1.5 * q); });
    for (let i = z.length - 1, lim = len + 1.5 * q; i >= 0; i--) { if (z[i] > lim) z[i] = lim; lim = z[i] - gap; }
    vs.forEach((v, i) => { const s = k === 'b' || k === 'l' ? -1 : 1, e0 = s < 0 ? 0 : hor ? h : w, m = e0 + s * 1.8 * q, P = (along, off) => hor ? [X0 + along, Y0 + off] : [X0 + off, Y0 + along], from = side[k].get(v);
      if (from > E) o.push({ t: 'line', a: P(v / 1000, s < 0 ? from : e0 - from), b: P(v / 1000, e0), s: '#8b8f98', w: .1, d: [1, .7], l: 'RASKROY_RAZMERY' });
      o.push({ t: 'line', a: P(v / 1000, e0), b: P(z[i], m), s: '#8b8f98', w: .13, l: 'RASKROY_RAZMERY' });
      const val = String(turn && !hor ? pl.run - v : v), tp = P(z[i], m + s * .3 * q); // если тонкий край сверху, высота считается от тонкого края, то есть сверху
      if (hor) text(tp[0], tp[1], val, { a: 90, al: s < 0 ? 'end' : undefined, m: 1 }); else text(tp[0], tp[1], val, { al: s < 0 ? 'end' : undefined, m: 1 }); });
  }
  return o.concat(tags);
}
// карты листами: cols × rows ячеек
function cardSheets(v, q, cols, rows) {
  const out = []; for (let i = 0; i < v.cards.length; i += cols * rows) out.push([].concat(...v.cards.slice(i, i + cols * rows).map((c, j) => cardPrims(catOf(v), c, j % cols * CELL.w * q, -Math.floor(j / cols) * CELL.h * q, q)))); return out;
}
function cutNote(v) {
  const cat = catOf(v), M = Object.keys(v.spec), P = cat.plates, up = M.filter(m => turned(P[m])), left = M.filter(m => !turned(P[m])), wl = left.filter(m => P[m].slope), list = a => a.join(', ');
  return `Вид сверху. Размеры в мм от краёв плиты: ${[left.length && `у ${list(left)} от левого и нижнего края`, up.length && `у ${list(up)} от левого и верхнего`].filter(Boolean).join(', ')}. Жирная линия — рез, между деталями пропил 5 мм. Цветное — деталь, серое — остаток.${wl.length ? ` ${list(wl)}: тонкий край слева.` : ''}${up.length ? ` ${list(up)}: тонкий край сверху.` : ''} ${wool(cat) ? '«Вата» — деталь уже 10 мм, вместо неё в шов вставить полоску той же ваты.' : '«Пена» — деталь уже 10 мм, вместо неё шов заполнить пеной.'}`;
}
const CUT_HEAD = ['Карта', 'Марка', 'Плит по карте', 'Деталь', 'Таких на плите', 'Углы детали на плите: от тонкого края × от нижнего края карты (если тонкий край сверху, от левого), мм', 'Толщина в этих углах, мм', 'Габарит, мм', 'Площадь, м²', 'Остаток плиты, %', 'Примечание'];
function cutRows(v) {
  const rows = [], cat = catOf(v), P = cat.plates, r = x => Math.round(x * 1000);
  for (const c of v.cards) { const pl = P[c.mark], rest = 100 * (1 - c.parts.reduce((s, p) => s + p.area, 0) / (pl.run * pl.across / 1e6));
    c.parts.forEach(p => { const ring = p.poly[0], b = U.bbox([ring]); rows.push([c.no, c.mark, c.count, p.name, c.parts.filter(x => x.name === p.name).length, ring.map(q => `${r(q[0])}×${r(q[1])}`).join('; '), ring.map(q => nf(pl.t0 + (pl.t1 - pl.t0) * q[0] * 1000 / pl.run, 1)).join('; '), `${r(b[2] - b[0])}×${r(b[3] - b[1])}`, +p.area.toFixed(3), Math.round(rest), p.thin < FOAM ? `уже 10 мм, вместо детали ${FILLER(cat)}` : !pl.slope ? '' : turned(pl) ? 'тонкий край на карте сверху' : 'тонкий край на карте слева']); }); }
  return rows;
}

// ---------- порядок работ на кровле, по выбранному варианту ----------
const pl = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c}`;
const ROW_HEAD = ['Ряд', 'Плита', 'Плоских под ней', 'Толщина, мм', 'Целых', 'Подрезанных'];
function rowTable(v, kind) { // ряды от низкого места вверх
  const m = new Map(), cat = catOf(v), P = cat.plates;
  for (const p of v.pieces) if (p.kind === kind && !p.flat) { if (!m.has(p.row)) { const up = P[cat.filler[kind]].t0 * p.nf; m.set(p.row, [p.row + 1, p.mark, p.nf, `${P[p.mark].t0 + up}–${P[p.mark].t1 + up}`, 0, 0]); } m.get(p.row)[p.full ? 4 : 5]++; }
  return [...m.values()].sort((a, b) => a[0] - b[0]);
}
const ORD = ['Первый', 'второй', 'третий', 'четвёртый'];
function works(res, v) {
  const cat = catOf(v), own = cat.id === 'tn_xps', wl = wool(cat), M = cat.main, Q = cat.counter || [], fm = cat.filler.main, fd = cat.filler.counter, n = M.length, nd = Q.length;
  const main = rowTable(v, 'main'), dia = rowTable(v, 'counter'), cut = v.pieces.filter(p => !p.full).length, foam = v.pieces.filter(p => !p.full && v.cards[p.card - 1].parts.some(q => q.name === p.name && q.thin < FOAM)).length;
  const D = kind => Math.max(0, ...v.pieces.filter(p => p.flat && p.kind === kind).map(p => p.layer)), dm = D('main'), dd = D('counter'), g = nf(res.input.params.gap, 1), S = [], span = (n, k) => n === 1 ? `ряд ${k}` : `ряды ${n * (k - 1) + 1}–${n * k}`;
  S.push(['Обмерьте кровлю', 'Сверьте на месте стороны, шахты и воронки с планом. Если размеры другие, исправьте их на странице и выгрузите чертежи заново. До этого плиты не режьте.']);
  S.push(['Проверьте материал', `${cat.title}. По ведомости нужно ${pl(v.sheets, 'плита', 'плиты', 'плит')}: ${Object.values(v.spec).map(s => `${s.name} ${cat.plates[s.mark].name === s.mark ? '' : `(на чертеже ${s.mark}) `}— ${s.sheets}`).join(', ')}. Запас на бой сюда не входит. Осмотрите плиты при разгрузке и перед укладкой [30].`]);
  S.push(['Разметьте основание', `Нанесите оси воронок, ендовы${dia.length ? ', контуры ромбов' : ''} и линии рядов по плану клиновидных плит. Тонкий край плиты всегда ниже по уклону, толстый выше.`]);
  S.push(['Вырежьте детали', `${pl(cut, 'деталь', 'детали', 'деталей')} из ${pl(v.cards.reduce((a, c) => a + c.count, 0), 'плиты', 'плит', 'плит')}, карт раскроя ${v.cards.length}. Положите плиту лицом вверх, тонкий край как на карте. Отложите размеры от краёв плиты, проведите линии, режьте. Сразу подпишите на детали номер и тонкий край. Остаток не выбрасывайте: крупные куски идут в другие места, мелкие в щели [20].`]);
  S.push(['Начните с низкого места', `Ряды кладите от ${v.scheme === 'diamond' ? 'ендовы' : 'воронки и ендов'} вверх, тонким краем вниз. ${M.map((m, i) => `${ORD[i]} ряд — плиты ${m}`).join(', ')} [11, 14]${v.scheme === 'diamond' ? '' : '. Вдоль ендов плиты срезаны под углом, их номера на плане [24]'}. Зазор между клиньями ${g} мм.`]);
  if (dm) S.push(['Дальше ряд за рядом вверх', `С ряда ${n + 1} набор повторяется, но под клин сначала кладут плоские плиты ${fm}: под ${span(n, 2)} один слой, под ${span(n, 3)} два, и так далее [14]. Здесь слоёв ${fm} до ${dm}. Где лежит каждая, видно на планах слоёв. Потом кладите клин сверху.`]);
  if (dia.length) S.push(['Соберите ромбы', `Их кладут поверх готового основного уклона. Каждую четверть собирайте отдельно, от края ромба к центру: сначала ${Q[0]}, выше ${Q.slice(1).join(', ')}${dd ? `, с ряда ${nd + 1} на плитах ${fd} (слоёв до ${dd})` : ''} [18–20]. Детали вдоль диагоналей срезаны, номера на плане.`]);
  S.push(['Заполните щели', wl ? `Щели заполните полосками той же ваты, вставляйте их плотно.${foam ? ` Деталей уже 10 мм здесь ${foam}, вместо них тоже полоски.` : ''}` : `Щели уже 10 мм заполните полиуретановой пеной, шире, до 100 мм, обрезками плит [11].${foam ? ` Деталей уже 10 мм здесь ${foam}, вместо них тоже пена.` : ''}`]);
  S.push(['Закрепите', own ? 'На время работ плиты можно скрепить между собой двусторонним скотчем или клей-пеной [24]. Постоянный крепёж по таблице 3: 2 штуки на каждый клин, длина растёт вместе с толщиной, её берут по таблице 4 [25, 27]. Схему крепления даёт проект.' : 'Вид, число и длину крепежа берите из документов производителя и проекта. Длина растёт вместе с толщиной утеплителя.']);
  S.push(['Проверьте уклон до гидроизоляции', `Снимите отметки и сравните со схемой уклонов: у воронок толщина наименьшая, наибольшая ${Math.round(v.maxH)} мм. Уступов на пути воды к воронке быть не должно.`]);
  return { steps: own ? S : S.map(([h, t]) => [h, t.replace(/ \[[\d,– ]+\]/g, '')]), main, dia, note: own ? 'В квадратных скобках страницы инструкции ТЕХНОНИКОЛЬ по монтажу клиновидной теплоизоляции SLOPE, 2022. Шаги без скобок — рекомендации программы.' : `Общий порядок работ, рекомендации программы. Требования к основанию, склейке и крепежу для серии ${cat.title} берите из документов производителя.` };
}
function extent(res) { return U.bbox([res.input.contour]); }

// ---------- SVG ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toSVG(prims, pw) { // pw — метров в одном миллиметре бумаги
  const out = [], f = x => +x.toFixed(4), path = r => r.map(q => 'M' + q.map(p => f(p[0]) + ' ' + f(-p[1])).join('L') + 'Z').join('');
  let run = null; const flush = () => { if (run) { out.push(`<path d="${run.d.join('')}" fill="${run.f}" stroke="${run.s}" stroke-width="${f(run.w * pw)}" fill-rule="evenodd"/>`); run = null; } };
  const texts = [];
  for (const p of prims) {
    if (p.t === 'poly' && p.g) { if (!run || run.f !== p.f || run.s !== p.s) { flush(); run = { f: p.f, s: p.s, w: p.w, d: [] }; } run.d.push(path(p.r)); continue; }
    if (p.t === 'text' && p.g) { texts.push(p); continue; }
    flush();
    const st = `fill="${p.f || 'none'}" stroke="${p.s || 'none'}" stroke-width="${f((p.w || 0) * pw)}"${p.d ? ` stroke-dasharray="${p.d.map(x => f(x * pw)).join(' ')}"` : ''}`;
    if (p.t === 'poly') out.push(`<path d="${path(p.r)}" ${st} fill-rule="evenodd"/>`);
    else if (p.t === 'line') out.push(`<path d="M${f(p.a[0])} ${f(-p.a[1])}L${f(p.b[0])} ${f(-p.b[1])}" ${st}/>`);
    else if (p.t === 'circle') out.push(`<circle cx="${f(p.p[0])}" cy="${f(-p.p[1])}" r="${f(p.r)}" ${st}/>`);
    else out.push(txt(p));
  }
  flush();
  function txt(p) { const x = f(p.p[0]), y = f(-p.p[1]); return `<text x="${x}" y="${y}" font-size="${f(p.h * 1.35)}" fill="${p.c}"${p.b ? ' font-weight="700"' : ''}${p.halo ? ` paint-order="stroke" stroke="#fff" stroke-width="${f(p.h * .3)}"` : ''}${p.al ? ` text-anchor="${p.al}"` : ''}${p.m ? ` dy=".35em"` : ''}${p.a ? ` transform="rotate(${f(-p.a)} ${x} ${y})"` : ''}>${esc(p.x)}</text>`; }
  const at = prims.findIndex(p => p.t === 'text' && p.g);
  return out.join('') + (at >= 0 ? `<g class="marks">${texts.map(txt).join('')}</g>` : '');
}

// ---------- DXF ----------
const COL = { KONTUR: 7, OTVERSTIYA: 7, RAZMERY: 7, VORONKI: 5, ENDOVY: 5, KONKI: 7, MARKI: 8, OTMETKI: 7, STRELKI: 7, SKATY: 9, ZAPRETY: 1, PEREGRUZ: 1, PLITY_A: 40, PLITY_B: 30, PLITY_C: 32, PLITY_D: 34, PLITY_A1: 40, PLITY_A2: 30, PLITY_J: 11, PLITY_K: 1, PLITY_A4: 11, PLITY_B4: 1, PLITY_B1: 11, PLITY_B2: 1, TEKST: 7, RASKROY_PLITA: 8, RASKROY_DETAL: 30, RASKROY_REZ: 1, RASKROY_RAZMERY: 7, RASKROY_NOMERA: 5 };
const uni = s => [...String(s)].map(c => c.charCodeAt(0) > 126 ? '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') : c).join('');
function toDXF(blocks) { // blocks: [{prims,dx,dy}]
  const L = new Set(['0']), e = [], n = x => (x * 1000).toFixed(2);
  for (const b of blocks) for (const p of b.prims) {
    const l = p.l || 'TEKST', X = q => n(q[0] + b.dx), Y = q => n(q[1] + b.dy); L.add(l);
    if (p.t === 'poly') for (const r of p.r) { e.push('0', 'POLYLINE', '8', l, '66', '1', '10', '0', '20', '0', '30', '0', '70', '1'); r.forEach(q => e.push('0', 'VERTEX', '8', l, '10', X(q), '20', Y(q), '30', '0')); e.push('0', 'SEQEND', '8', l); }
    else if (p.t === 'line') e.push('0', 'LINE', '8', l, '10', X(p.a), '20', Y(p.a), '30', '0', '11', X(p.b), '21', Y(p.b), '31', '0');
    else if (p.t === 'circle') e.push('0', 'CIRCLE', '8', l, '10', X(p.p), '20', Y(p.p), '30', '0', '40', n(p.r));
    else { e.push('0', 'TEXT', '8', l, '10', X(p.p), '20', Y(p.p), '30', '0', '40', n(p.h), '1', uni(p.x), '50', (p.a || 0).toFixed(3)); if (p.al || p.m) e.push('72', p.al === 'middle' ? '1' : p.al === 'end' ? '2' : '0', '11', X(p.p), '21', Y(p.p), '31', '0', '73', p.m ? '2' : '1'); }
  }
  const T = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0', '0', 'ENDTAB', '0', 'TABLE', '2', 'LAYER', '70', String(L.size)];
  for (const l of L) T.push('0', 'LAYER', '2', l, '70', '0', '62', String(COL[l] || (l.startsWith('DOBOR') ? 150 : 7)), '6', 'CONTINUOUS');
  T.push('0', 'ENDTAB', '0', 'TABLE', '2', 'STYLE', '70', '1', '0', 'STYLE', '2', 'STANDARD', '70', '0', '40', '0', '41', '1', '50', '0', '71', '0', '42', '250', '3', 'arial.ttf', '4', '', '0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  return T.concat(e, ['0', 'ENDSEC', '0', 'EOF']).join('\r\n') + '\r\n'; // без ...e: на большой кровле аргументов слишком много
}
// ---------- чтение DXF ----------
function readDXF(text) {
  const a = text.split(/\r\n|\r|\n/), g = []; for (let i = 0; i + 1 < a.length; i += 2) g.push([parseInt(a[i]), a[i + 1].trim()]);
  let unit = 0; for (let i = 0; i < g.length; i++) if (g[i][1] === '$INSUNITS' && g[i + 1]) unit = +g[i + 1][1];
  const st = g.findIndex((x, i) => x[1] === 'ENTITIES' && g[i - 1] && g[i - 1][1] === 'SECTION'); if (st < 0) throw Error('в файле нет раздела с чертежом');
  const rings = [], pts = []; let cur = null, poly = null;
  const dec = s => s.replace(/\\U\+([0-9A-F]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const bulge = (P, closed) => { const o = []; P.forEach((p, i) => { o.push([p.x, p.y]); const q = P[(i + 1) % P.length]; if (!p.b || (!closed && i === P.length - 1)) return; const th = 4 * Math.atan(p.b), dx = q.x - p.x, dy = q.y - p.y, c = Math.hypot(dx, dy), r = c / 2 / Math.sin(th / 2), h = r * Math.cos(th / 2), cx = (p.x + q.x) / 2 - dy / c * h, cy = (p.y + q.y) / 2 + dx / c * h, n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 12))), a0 = Math.atan2(p.y - cy, p.x - cx); for (let k = 1; k < n; k++) o.push([cx + Math.abs(r) * Math.cos(a0 + th * k / n), cy + Math.abs(r) * Math.sin(a0 + th * k / n)]); }); return o; };
  const end = () => { if (!cur) return; const c = cur; cur = null;
    if (c.type === 'LWPOLYLINE') { let P = c.P; const f = P[0], l = P[P.length - 1]; let cl = c.flag & 1; if (!cl && P.length > 3 && Math.hypot(f.x - l.x, f.y - l.y) < 1e-6 * (1 + Math.abs(f.x))) { P = P.slice(0, -1); cl = 1; } if (cl && P.length > 2) rings.push({ layer: c.layer, r: bulge(P, true) }); }
    else if (c.type === 'POLYLINE') poly = c; else if (c.type === 'VERTEX' && poly) poly.P.push({ x: c.x, y: c.y, b: c.b || 0 }); else if (c.type === 'SEQEND' && poly) { cur = { ...poly, type: 'LWPOLYLINE' }; poly = null; end(); }
    else if (c.type === 'CIRCLE' || c.type === 'POINT' || c.type === 'INSERT') pts.push({ layer: c.layer, name: c.name || '', p: [c.x, c.y] }); };
  for (let i = st + 1; i < g.length; i++) { const [k, v] = g[i];
    if (k === 0) { end(); if (v === 'ENDSEC') break; cur = { type: v, layer: '', P: [], flag: 0 }; continue; } if (!cur) continue;
    if (k === 8) cur.layer = dec(v); else if (k === 2) cur.name = dec(v); else if (k === 70) cur.flag = +v; else if (k === 10) { cur.x = +v; if (cur.type === 'LWPOLYLINE') cur.P.push({ x: +v, y: 0, b: 0 }); } else if (k === 20) { cur.y = +v; if (cur.type === 'LWPOLYLINE' && cur.P.length) cur.P[cur.P.length - 1].y = +v; } else if (k === 42) { if (cur.type === 'LWPOLYLINE' && cur.P.length) cur.P[cur.P.length - 1].b = +v; else cur.b = +v; } }
  if (!rings.length) throw Error('в DXF нет замкнутых полилиний');
  const own = rings.filter(r => r.layer === 'KONTUR'); if (own.length) { const O = rings.filter(r => r.layer === 'OTVERSTIYA' || r.layer === 'ZAPRETY'), b0 = U.bbox([own[0].r]); rings.length = 0; rings.push(own[0], ...O.filter(r => { const b = U.bbox([r.r]); return b[0] >= b0[0] - 1 && b[2] <= b0[2] + 1; }).filter((r, i, a) => a.findIndex(q => q.r[0] + '' === r.r[0] + '') === i)); }
  const isBan = l => /запрет|zapret|ban/i.test(l), all = rings.filter(r => !isBan(r.layer)); if (!all.length) throw Error('в DXF нет контура кровли');
  all.sort((p, q) => Math.abs(U.areaRing(q.r)) - Math.abs(U.areaRing(p.r)));
  const b = U.bbox([all[0].r]), span = Math.max(b[2] - b[0], b[3] - b[1]), s = { 4: .001, 5: .01, 6: 1 }[unit] || (span > 500 ? .001 : 1), sp = unit === 4 && span < 200 ? 1 : s;
  const tr = p => [+((p[0] - b[0]) * sp).toFixed(4), +((p[1] - b[1]) * sp).toFixed(4)], M = all[0].r;
  return { contour: M.map(tr), holes: all.slice(1).filter(r => r.r.every(p => U.inRing(p, M))).map(r => r.r.map(tr)), zones: rings.filter(r => isBan(r.layer)).map(r => r.r.map(tr)), drains: pts.filter(p => /ворон|voron|drain/i.test(p.layer + p.name) && U.inRing(p.p, M)).map(p => ({ p: tr(p.p), kind: 'inner' })), unit: sp };
}

// ---------- XLSX без библиотек ----------
function zip(files) {
  const T = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), enc = new TextEncoder(), out = [], cd = []; let off = 0;
  const w = (n, v) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (v >>> (8 * i)) & 255; return a; };
  const join = L => { const a = new Uint8Array(L.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of L) { a.set(x, o); o += x.length; } return a; };
  for (const [name, txt] of files) { const n = enc.encode(name), d = enc.encode(txt); let c = 0xFFFFFFFF; for (const b of d) c = T[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
    const h = join([w(2, 20), w(2, 0x800), w(2, 0), w(2, 0), w(2, 0x5C9C), w(4, c), w(4, d.length), w(4, d.length), w(2, n.length), w(2, 0)]);
    const loc = join([w(4, 0x04034b50), h, n, d]); cd.push(join([w(4, 0x02014b50), w(2, 20), h, w(2, 0), w(2, 0), w(2, 0), w(4, 0), w(4, off), n])); out.push(loc); off += loc.length; }
  const c = join(cd); return join([...out, c, w(4, 0x06054b50), w(2, 0), w(2, 0), w(2, files.length), w(2, files.length), w(4, c.length), w(4, off), w(2, 0)]);
}
function toXLSX(tabs) { // [{name,cols:[ширина],rows:[[...]]}] ; первая строка — заголовок
  const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', M = NS + 'spreadsheetml/2006/main', R = NS + 'officeDocument/2006/relationships';
  const cell = (v, r, c, b) => v === '' || v == null ? '' : typeof v === 'number' ? `<c r="${col(c)}${r}" s="${b ? 1 : Number.isInteger(v) ? 0 : 2}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" t="inlineStr" s="${b ? 1 : 0}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const f = [['[Content_Types].xml', `${H}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tabs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${tabs.map((t, i) => `<sheet name="${esc(t.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${NS}package/2006/relationships">${tabs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tabs.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]];
  tabs.forEach((t, i) => f.push([`xl/worksheets/sheet${i + 1}.xml`, `${H}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${t.cols.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${t.rows.map((r, j) => `<row r="${j + 1}">${r.map((v, c) => cell(v, j + 1, c, j === 0)).join('')}</row>`).join('')}</sheetData>${t.list ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${t.list.ref}"><formula1>"${t.list.of.join(',')}"</formula1></dataValidation></dataValidations>` : ''}</worksheet>`]));
  return zip(f);
}

// ---------- PDF, листы A3 ----------
const EMERG = { none: 'Аварийный водосток не решён. По СП 30.13330.2020, п. 21.23 нужны переливы в парапетах, а где их устроить нельзя, вторая система воронок.', parapet: 'Аварийный водосток: переливы в парапетах. Их места и сечение в этом расчёте не определены.' };
const rainFrom = P => { const c = RZCities.of(P); if (!c) return ' (введено вручную)';
  return ` (${c.name}, ${RZCities.pick(c, P.q20src) === 'map' ? 'карта СП 32.13330.2018, рис. А.1' : 'справочник Курганова, 1984' + (c.station ? ', метеостанция ' + c.station : '')})`; };
function rainText(res, v) { const P = res.input.params, n = v.drains.length;
  return [`Дождь: q20 = ${nf(P.q20, 1)} л/с с 1 га${rainFrom(P)}, n = ${nf(P.rainN, 2)}, q5 = ${nf(v.cap.q5, 1)} л/с с 1 га.`, `Расчётный расход с кровли ${nf(v.cap.Q, 1)} л/с (СП 30.13330.2020, п. 21.10 и 21.11).`, P.wallArea > 0 ? `Учтено 30 % от ${nf(P.wallArea, 1)} м² стен, поровну на каждый метр кровли.` : 'Стены над кровлей не заданы.', P.emergency === 'drains' ? `Аварийный водосток: отдельная система, аварийных воронок: ${n}, на 50–60 мм выше основных (СП 30.13330.2020, п. 21.23). На плане они не показаны.` : EMERG[P.emergency] || EMERG.none]; }
function specRows(v) { return Object.values(v.spec).map(s => [s.mark, s.name, s.size, s.code, s.full, s.cut, s.reused, s.sheets, +s.area.toFixed(2), +s.vol.toFixed(3), +s.buyVol.toFixed(3), +(s.waste * 100).toFixed(1)]); }
const SPEC_HEAD = ['На чертеже', 'Плита', 'Размер, мм', 'Код магазина', 'Целых плит, шт', 'Подрезанных деталей, шт', 'Из них из обрезков, шт', 'Нужно плит, шт', 'Площадь, м²', 'Объём в кровле, м³', 'Объём покупной, м³', 'Отходы, %'];
function toPDF(res, v, font, meta) {
  const doc = new root.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true });
  doc.addFileToVFS('f.ttf', font); doc.addFont('f.ttf', 'F', 'normal'); doc.setFont('F');
  const W = 420, H = 297, b = extent(res), bw = b[2] - b[0], bh = b[3] - b[1], aw = W - 20 - 5 - 20, ah = H - 10 - 62;
  const sc = [25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000].find(s => bw * 1000 / s < aw - 16 && bh * 1000 / s < ah - 16) || 1000, k = 2.5 * sc / 1000;
  const S = sheets(res, v, k), CS = cardSheets(v, CELL.scale / 1000, 4, 4), total = S.length + 2 + CS.length; let col = '';
  const txt = (s, x, y, h, o) => { doc.setFontSize(h * 2.835 * 1.4); doc.text(String(s), x, y, o); };
  const frame = (title, n, scale, note) => { doc.setDrawColor('#14161a'); doc.setTextColor('#14161a'); doc.setLineDashPattern([], 0); doc.setLineWidth(.5); doc.rect(20, 5, W - 25, H - 10);
    const x = W - 5 - 185, y = H - 5 - 40; doc.rect(x, y, 185, 40); doc.setLineWidth(.2); [[x + 135, y, x + 135, y + 40], [x, y + 14, x + 185, y + 14], [x, y + 28, x + 135, y + 28], [x + 135, y + 27, x + 185, y + 27], [x + 160, y + 14, x + 160, y + 27]].forEach(q => doc.line(...q));
    txt(meta.name || 'Кровля', x + 3, y + 9, 3.5); txt(title, x + 3, y + 22, title.length > 40 ? 2.6 : 3.2); { const s = catOf(v).title + ', зазор ' + nf(res.input.params.gap, 1) + ' мм'; txt(s, x + 3, y + 35, s.length > 50 ? 2.2 : 2.5); } txt(meta.date, x + 138, y + 9, 2.5); txt('Лист ' + n, x + 138, y + 22, 2.5); txt('Листов ' + total, x + 162, y + 22, 2.5); txt(scale ? 'М 1:' + scale : 'Без масштаба', x + 138, y + 35, 3);
    if (note) { doc.setFontSize(9); doc.text(doc.splitTextToSize(note, 185), 24, y + 6); }
    if (!v.ok) { doc.setTextColor('#e4002b'); txt('НЕ ДОПУЩЕНО: есть замечания проверки', 24, y + 30, 3.2); doc.setTextColor('#14161a'); } else txt('Предварительный расчёт. Требует проверки инженером.', 24, y + 33, 2.3); doc.setTextColor('#5a5f69'); txt('Калькулятор NordLab: razuklonka.pages.dev, nordlab.net', 24, y + 37.5, 2); doc.setTextColor('#14161a'); };
  const paint = (prims, X, Y, m) => {
    for (const p of prims) {
      if (p.t === 'text') { doc.setTextColor(p.c); const h = p.h * m; if (h < .3) continue; doc.setFontSize(h * 2.835 * 1.4); const a = (p.a || 0) * Math.PI / 180, wd = p.al === 'middle' ? doc.getTextWidth(p.x) / 2 : p.al === 'end' ? doc.getTextWidth(p.x) : 0, dn = p.m ? h * .5 : 0; doc.text(p.x, X(p.p) - wd * Math.cos(a) + dn * Math.sin(a), Y(p.p) + wd * Math.sin(a) + dn * Math.cos(a), { angle: p.a || 0 }); continue; }
      if (p.s) { doc.setDrawColor(p.s); doc.setLineWidth(p.w); doc.setLineDashPattern(p.d || [], 0); } if (p.f) doc.setFillColor(p.f); const st = p.f && p.s ? 'FD' : p.f ? 'F' : 'S';
      if (p.t === 'line') doc.line(X(p.a), Y(p.a), X(p.b), Y(p.b)); else if (p.t === 'circle') doc.circle(X(p.p), Y(p.p), p.r * m, st);
      else { for (const r of p.r) { doc.moveTo(X(r[0]), Y(r[0])); for (let q = 1; q < r.length; q++) doc.lineTo(X(r[q]), Y(r[q])); doc.close(); } if (st === 'FD') doc.fillStrokeEvenOdd(); else if (st === 'F') doc.fillEvenOdd(); else doc.stroke(); }
    }
  };
  S.forEach((s, i) => { if (i) doc.addPage('a3', 'landscape');
    const m = 1000 / sc, ox = 22.5 + (W - 27.5) / 2 - (b[0] + b[2]) / 2 * m, oy = 5 + (H - 10 - 44) / 2 + (b[1] + b[3]) / 2 * m, X = p => ox + p[0] * m, Y = p => oy - p[1] * m; paint(s.prims, X, Y, m);
    frame(s.title, i + 1, sc, s.note); });
  doc.addPage('a3', 'landscape'); frame('Ведомость плит', S.length + 1, 0, 'Подрезанные детали и обрезки подобраны по плитам с пропилом 5 мм. Один обрезок считается один раз. Кратность упаковок и запас на бой не учтены.');
  const cw = [23, 24, 42, 26, 27, 32, 30, 26, 27, 31, 32, 24]; let y = 20, x = 28; doc.setDrawColor('#14161a'); doc.setLineWidth(.2);
  const row = (r, h, head) => { let q = x; r.forEach((c, i) => { doc.rect(q, y, cw[i], h); doc.setFontSize(head ? 9 : 11); const s = typeof c === 'number' && !Number.isInteger(c) ? nf(c, i === 11 ? 1 : 2) : String(c); doc.text(doc.splitTextToSize(s, cw[i] - 4), q + 2, y + 6); q += cw[i]; }); y += h; };
  row(SPEC_HEAD, 16, true); specRows(v).forEach(r => row(r, 9)); y += 12; txt('Водоприёмники', x, y, 3.2); y += 5;
  const w2 = cw.splice(0, cw.length, 30, 46, 26, 26, 34, 34, 40, 34); void w2; row(['Обозначение', 'Тип', 'X, м', 'Y, м', 'Площадь сбора, м²', 'Приток, л/с', 'Пропускает, л/с', 'Загрузка, %'], 10, true);
  let left = 0; v.drains.forEach((d, i) => { if (y >= 222) left++; else row([d.id, d.kind === 'facade' ? 'Выпуск через фасад' : 'Внутренняя', nf(d.p[0], 2), nf(d.p[1], 2), nf(v.check.catchment[i].area, 1), nf(v.cap.list[i].Q, 2), nf(v.cap.list[i].q, 1), nf(v.cap.list[i].use * 100, 0)], 7); });
  y += 7; doc.setFontSize(9); doc.text(doc.splitTextToSize((left ? `Ещё ${left} водоприёмников не поместились, полный список в ведомости XLSX. ` : '') + rainText(res, v).join(' '), 330), x, y);
  { const G = works(res, v); doc.addPage('a3', 'landscape'); frame('Порядок работ на кровле', S.length + 2, 0, G.note); let gy = 18;
    G.steps.forEach(([h, t], i) => { doc.setTextColor('#14161a'); txt(`${i + 1}. ${h}`, 28, gy, 3.2); gy += 5.2; doc.setFontSize(10.5); const L = doc.splitTextToSize(t, 215); doc.text(L, 34, gy); gy += L.length * 4.3 + 4.2; });
    let ty = 18; const cs = [16, 20, 26, 32, 22, 32], tab = (name, rows) => { if (!rows.length) return; txt(name, 262, ty, 3); ty += 4; [ROW_HEAD, ...rows].forEach((r, i) => { let q = 262; doc.setDrawColor('#14161a'); doc.setLineWidth(.15); r.forEach((c, j) => { doc.rect(q, ty, cs[j], 7); doc.setFontSize(i ? 10.5 : 9); doc.text(String(c), q + 2, ty + 4.8); q += cs[j]; }); ty += 7; }); ty += 9; };
    tab('Основной уклон, ряды снизу вверх', G.main); tab('Ромбы, ряды от края к центру', G.dia); }
  CS.forEach((prims, i) => { doc.addPage('a3', 'landscape'); const m = 1000 / CELL.scale; paint(prims, p => 23 + p[0] * m, p => 7 - p[1] * m, m); frame(`Карты раскроя, лист ${i + 1} из ${CS.length}`, S.length + 3 + i, CELL.scale, cutNote(v)); });
  return doc.output('arraybuffer');
}
root.RZDraw = { works, ROW_HEAD, cardPrims, cardSheets, cutRows, CUT_HEAD, cutNote, CELL, sheets, toSVG, toDXF, readDXF, toXLSX, toPDF, specRows, rainText, SPEC_HEAD, extent, nf, C };
})(typeof self !== 'undefined' ? self : globalThis);
