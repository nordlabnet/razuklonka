/* Расчётное ядро: форма уклонов, раскладка плит, ведомость. Метры, мм для толщин, проценты для уклонов.
   Работает и в браузере, и в Node. Нужна библиотека clipper-lib (ClipperLib). */
(function (root) {
'use strict';
const CL = root.ClipperLib || (typeof require === 'function' ? require('clipper-lib') : null);
const S = 1e6, EPS = 1e-6;

// Серия по умолчанию; остальные в series.js
const SER = root.RZSeries || (typeof require === 'function' ? require('./series.js') : null);
const CATALOG = SER.BY.tn_xps;
const perPlate = (cat, seq) => cat.plates[seq[0]].t1 - cat.plates[seq[0]].t0; // подъём на одной плите, мм
const pitch = (cat, seq, gap) => (cat.plates[seq[0]].run + gap) / 1000;       // шаг рядов, м

const DEFAULTS = {
  series: 'tn_xps', gap: 5, minDrains: 2, maxDrains: 24, maxThickness: 210, maxArea: 0, wallOffset: 0.6, valleyMin: 0.6,
  diamondRatio: 3, q20: 91, rainN: 0.71, city: 'Москва', q20src: 'max', qInner: 8, qFacade: 8, wallArea: 0, emergency: 'none', angle: 'auto', baseLevel: 0, scheme: 'auto', drainKind: 'inner'
};

// ---------- дождь и пропускная способность ----------
/* СП 30.13330.2020: п. 21.10 Q = F·q5/10000, q5 = 4^n·q20; п. 21.11 к площади добавляется 30 % площади двух смежных стен над кровлей;
   п. 21.12 расход воронки по её паспорту; п. 21.5 не меньше двух воронок, между ними от 1 до 48 м. n: СП 32.13330.2018, таблица 8. */
const rainQ5 = P => Math.pow(4, P.rainN) * P.q20;
function hydraulics(drains, catchment, P) {
  const q5 = rainQ5(P), roof = catchment.reduce((s, c) => s + c.area, 0), add = 0.3 * (P.wallArea || 0), issues = [];
  const list = drains.map((d, i) => { const a = catchment[i].area, F = a + (roof ? add * a / roof : 0), Q = F * q5 / 1e4, q = d.kind === 'facade' ? P.qFacade : P.qInner; return { id: d.id, area: a, F, Q, q, use: Q / q, ok: Q <= q + 1e-9 }; });
  const f = x => x.toFixed(1).replace('.', ',');
  list.filter(x => !x.ok).forEach(x => issues.push({ code: 'flow', drain: x.id, text: `${x.id} не справится с дождём: притекает ${f(x.Q)} л/с, пропускает ${f(x.q)} л/с` }));
  if (drains.length < P.minDrains) issues.push({ code: 'count', text: `Воронок ${drains.length}, а нужно не меньше ${P.minDrains}${P.minDrains === 2 ? ' (СП 30.13330.2020, п. 21.5)' : ''}` });
  drains.forEach((a, i) => { const near = drains.filter((_, j) => j !== i).map(b => ({ b, d: Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) })).sort((x, y) => x.d - y.d)[0]; if (!near) return;
    if (near.d < 1 - 1e-6 && drains.indexOf(near.b) > i) issues.push({ code: 'near', drain: a.id, text: `${a.id} и ${near.b.id} ближе 1 м друг к другу (СП 30.13330.2020, п. 21.5)` });
    if (near.d > 48) issues.push({ code: 'apart', drain: a.id, text: `От ${a.id} до ближайшей воронки больше 48 м (СП 30.13330.2020, п. 21.5)` }); });
  return { ok: !issues.length, issues, q5, F: roof + add, Q: list.reduce((s, x) => s + x.Q, 0), list };
}

// ---------- многоугольники ----------
const toI = r => r.map(p => ({ X: Math.round(p[0] * S), Y: Math.round(p[1] * S) }));
const toF = r => r.map(p => [p.X / S, p.Y / S]);
const areaRing = r => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = r => areaRing(r) < 0 ? r.slice().reverse() : r;
const areaPolys = ps => ps.reduce((s, p) => s + p.reduce((a, r, i) => a + (i ? -1 : 1) * Math.abs(areaRing(r)), 0), 0);
// Многоугольник = [внешний контур, отверстие, ...]; набор = массив многоугольников
function boolOp(type, subj, clip) {
  const c = new CL.Clipper(), F = CL.PolyFillType.pftNonZero;
  const add = (set, t) => { for (const p of set) c.AddPaths(p.map((r, i) => { const f = ccw(r); return toI(i ? f.slice().reverse() : f); }), t, true); };
  add(subj, CL.PolyType.ptSubject); add(clip, CL.PolyType.ptClip);
  const tree = new CL.PolyTree();
  c.Execute(type, tree, F, F);
  const out = [];
  for (const e of CL.JS.PolyTreeToExPolygons(tree)) {
    if (e.outer.length < 3) continue;
    const poly = [toF(e.outer), ...e.holes.filter(h => h.length > 2).map(toF)];
    out.push(poly);
  }
  return out;
}
const inter = (a, b) => boolOp(CL.ClipType.ctIntersection, a, b);
const diff = (a, b) => b.length ? boolOp(CL.ClipType.ctDifference, a, b) : a;
const union = a => boolOp(CL.ClipType.ctUnion, a, []);
function offset(set, d) {
  const co = new CL.ClipperOffset(4, 0.25e-3 * S);
  for (const p of set) co.AddPaths(p.map((r, i) => { const f = ccw(r); return toI(i ? f.slice().reverse() : f); }), CL.JoinType.jtMiter, CL.EndType.etClosedPolygon);
  const t = new CL.PolyTree(); co.Execute(t, d * S);
  return CL.JS.PolyTreeToExPolygons(t).filter(e => e.outer.length > 2).map(e => [toF(e.outer), ...e.holes.map(toF)]);
}
const bbox = rings => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of rings) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
const bboxHit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function inRing(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
const edgesOf = poly => { const o = []; poly.forEach((r, k) => r.forEach((a, i) => o.push({ a, b: r[(i + 1) % r.length], ring: k, i }))); return o; };
const distEdges = (p, E) => { let d = 1e9; for (const e of E) { const q = segDist(p, e.a, e.b); if (q < d) d = q; } return d; };
const inPoly = (p, poly) => inRing(p, poly[0]) && !poly.slice(1).some(h => inRing(p, h));
const inClosed = (p, poly, E) => inPoly(p, poly) || distEdges(p, E || edgesOf(poly)) < 2e-6;

function selfIntersects(r) {
  const n = r.length, o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = r[i], b = r[i + 1], c = r[j], d = r[(j + 1) % n];
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return [i, j];
    if (segDist(a, c, d) < 1e-6 || segDist(b, c, d) < 1e-6 || segDist(c, a, b) < 1e-6) return [i, j];
  }
  return null;
}
function clean(r) {
  let q = r.filter((p, i) => { const n = r[(i + 1) % r.length]; return Math.hypot(p[0] - n[0], p[1] - n[1]) > 1e-4; });
  return q.filter((p, i) => { const a = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length]; return segDist(p, a, b) > 1e-6; });
}

// ---------- видимость и расстояние до воронки ----------
/* Высота = уклон × расстояние до воронки в метрике max(|dx|,|dy|), путь идёт внутри контура и огибает углы.
   Поэтому каждая грань плоская с уклоном строго по X или Y, а локальных ям, кроме воронок, нет. */
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
function visible(a, b, poly, E) {
  const dx = b[0] - a[0], dy = b[1] - a[1], ts = [0, 1], L = Math.hypot(dx, dy);
  if (L < 1e-9) return true;
  const x0 = Math.min(a[0], b[0]) - 1e-6, x1 = Math.max(a[0], b[0]) + 1e-6, y0 = Math.min(a[1], b[1]) - 1e-6, y1 = Math.max(a[1], b[1]) + 1e-6;
  for (const e of E) {
    if (Math.max(e.a[0], e.b[0]) < x0 || Math.min(e.a[0], e.b[0]) > x1 || Math.max(e.a[1], e.b[1]) < y0 || Math.min(e.a[1], e.b[1]) > y1) continue;
    const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1], den = dx * ey - dy * ex, l = Math.hypot(ex, ey);
    const sa = (dx * (e.a[1] - a[1]) - dy * (e.a[0] - a[0])) / L, sb = (dx * (e.b[1] - a[1]) - dy * (e.b[0] - a[0])) / L;
    const ta = ((e.a[0] - a[0]) * dx + (e.a[1] - a[1]) * dy) / L / L, tb = ((e.b[0] - a[0]) * dx + (e.b[1] - a[1]) * dy) / L / L;
    if (Math.abs(sa) < 1e-6 && ta > 0 && ta < 1) ts.push(ta);
    if (Math.abs(sb) < 1e-6 && tb > 0 && tb < 1) ts.push(tb);
    if (Math.abs(den) > 1e-12 * L * l && sa * sb < 0 && Math.abs(sa) > 1e-6 && Math.abs(sb) > 1e-6) {
      const t = ((e.a[0] - a[0]) * ey - (e.a[1] - a[1]) * ex) / den;
      if (t * L > 2e-6 && t * L < L - 2e-6) return false;
    }
  }
  ts.sort((p, q) => p - q);
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - ts[i - 1] < 1e-7) continue;
    const t = (ts[i] + ts[i - 1]) / 2;
    if (!inClosed([a[0] + t * dx, a[1] + t * dy], poly, E)) return false;
  }
  return true;
}
function visibilityRegion(w, poly, E) {
  const [x0, y0, x1, y1] = bbox(poly), R = 6 * Math.hypot(x1 - x0, y1 - y0) + 10, sh = [];
  const far = d => { const l = Math.hypot(d[0], d[1]); return [w[0] + d[0] / l * R, w[1] + d[1] / l * R]; };
  for (const e of E) {
    const a = [e.a[0] - w[0], e.a[1] - w[1]], b = [e.b[0] - w[0], e.b[1] - w[1]], cr = a[0] * b[1] - a[1] * b[0], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (Math.abs(cr) / l < 5e-6) continue;
    const m = [a[0] / Math.hypot(...a) + b[0] / Math.hypot(...b), a[1] / Math.hypot(...a) + b[1] / Math.hypot(...b)];
    sh.push([ccw([e.a, e.b, far(b), far(m), far(a)])]);
  }
  return diff([poly], sh);
}
function reflexVertices(poly) {
  const out = [];
  poly.forEach((r, k) => {
    const q = k ? ccw(r).slice().reverse() : ccw(r), n = q.length;
    for (let i = 0; i < n; i++) {
      const a = q[(i - 1 + n) % n], b = q[i], c = q[(i + 1) % n];
      if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-9) out.push(b);
    }
  });
  return out;
}
// Огибание препятствий: расстояния от каждой опорной точки (воронка или внутренний угол) до ближайшей воронки
function anchors(drains, poly, E) {
  const A = drains.map((p, i) => ({ p, d: 0, src: i })).concat(reflexVertices(poly).map(p => ({ p, d: Infinity, src: -1 })));
  const done = new Set(), vis = new Map();
  for (;;) {
    let b = -1; A.forEach((a, i) => { if (!done.has(i) && a.d < Infinity && (b < 0 || a.d < A[b].d)) b = i; });
    if (b < 0) break;
    done.add(b);
    A.forEach((a, i) => {
      if (done.has(i)) return;
      const nd = A[b].d + cheb(A[b].p, a.p);
      if (nd < a.d - 1e-9 && visible(A[b].p, a.p, poly, E)) { a.d = nd; a.src = A[b].src; }
    });
  }
  return A.filter(a => a.d < Infinity).sort((a, b) => a.d - b.d);
}

/* Грань: poly (набор), dir (единичный вектор роста толщины), s0: s(p) = p·dir + s0 — расстояние до низа. */
function envelopeFacets(poly, drains) {
  const E = edgesOf(poly), A = anchors(drains, poly, E), bb = bbox(poly);
  const R = 3 * (bb[2] - bb[0] + bb[3] - bb[1]) + 10;
  A.forEach(a => { a.vis = visibilityRegion(a.p, poly, E); a.bb = bbox(a.vis.map(p => p[0])); });
  const found = new Map(), dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  A.forEach((w, iw) => dirs.forEach(u => {
    const v = [-u[1], u[0]], P = w.p;
    const cone = [[P, [P[0] + R * (u[0] + v[0]), P[1] + R * (u[1] + v[1])], [P[0] + R * (u[0] - v[0]), P[1] + R * (u[1] - v[1])]]].map(ccw);
    let reg = inter(w.vis, [cone]);
    if (!reg.length || areaPolys(reg) < 1e-6) return;
    const s0 = w.d - (P[0] * u[0] + P[1] * u[1]);
    A.forEach((o, io) => {
      if (io === iw || !reg.length) return;
      const rb = bbox(reg.map(p => p[0]));
      if (!bboxHit(rb, o.bb)) return;
      const e = io < iw ? EPS : -EPS;            // при равенстве грань остаётся у первой точки
      // где до o ближе: |x-xo|+do < s(x), |y-yo|+do < s(x)  — пересечение полуплоскостей
      const half = [];
      for (const [nx, ny] of dirs) {
        // (p-o)·n + do - s(p) < e  ->  p·(n-u) < e - do + s0 + o·n
        const m = [nx - u[0], ny - u[1]], c = e - o.d + s0 + o.p[0] * nx + o.p[1] * ny;
        half.push([m, c]);
      }
      let cut = [[rb[0] - 1, rb[1] - 1], [rb[2] + 1, rb[1] - 1], [rb[2] + 1, rb[3] + 1], [rb[0] - 1, rb[3] + 1]];
      for (const [m, c] of half) { cut = clipHalf(cut, m, c); if (cut.length < 3) return; }
      const c2 = inter(o.vis, [[ccw(cut)]]);
      if (c2.length) reg = diff(reg, c2);
    });
    if (!reg.length || areaPolys(reg) < 1e-6) return;
    const key = u.join() + '|' + Math.round(s0 * 1e4);
    if (!found.has(key)) found.set(key, { dir: u, s0, set: [], src: new Set() });
    const f = found.get(key); f.set.push(...reg); f.src.add(w.src);
  }));
  const F = [];
  for (const f of found.values()) for (const p of inter(offset(offset(union(f.set), -2e-4), 2e-4), f.set)) if (areaPolys([p]) > 1e-4) F.push({ poly: [p], dir: f.dir, s0: f.s0, kind: 'main' });
  return F;
}
function clipHalf(r, m, c) {            // оставить p·m <= c
  if (Math.abs(m[0]) + Math.abs(m[1]) < 1e-12) return c >= 0 ? r : [];
  const o = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], fa = a[0] * m[0] + a[1] * m[1] - c, fb = b[0] * m[0] + b[1] * m[1] - c;
    if (fa <= 0) o.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); o.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  return o;
}

// ---------- схема «ендовы и ромбы» (по программе klin.py) ----------
function valleyLines(drains) {
  const res = [];
  for (const ax of [0, 1]) {              // ax=1: ендова вдоль X (общий Y)
    const c = [...new Set(drains.map(d => Math.round(d[ax] * 1000) / 1000))].sort((a, b) => a - b), g = [];
    for (const v of c) if (g.length && v - g[g.length - 1][0] < 0.05) g[g.length - 1].push(v); else g.push([v]);
    const lines = g.map(x => x.reduce((a, b) => a + b, 0) / x.length);
    if (lines.every(l => drains.filter(d => Math.abs(d[ax] - l) < 0.06).length >= 2)) res.push({ ax, lines });
  }
  return res;
}
function diamondFacets(poly, drains, ax, lines, ratio) {
  const bb = bbox(poly), au = 1 - ax, F = [], dia = [];
  const mk = (u, v) => ax === 1 ? [u, v] : [v, u];
  const lo = bb[ax] - 1, hi = bb[ax + 2] + 1, u0 = bb[au] - 1, u1 = bb[au + 2] + 1;
  lines.forEach((v0, i) => {
    const vs = drains.filter(d => Math.abs(d[ax] - v0) < 0.06).map(d => d[au]).sort((a, b) => a - b);
    for (const side of [1, -1]) {
      const lim = side > 0 ? (i < lines.length - 1 ? (v0 + lines[i + 1]) / 2 : hi) : (i ? (v0 + lines[i - 1]) / 2 : lo);
      const band = inter([poly], [[ccw([mk(u0, v0), mk(u1, v0), mk(u1, lim), mk(u0, lim)])]]);
      if (areaPolys(band) > 1e-4) F.push({ poly: band, dir: mk(0, side), s0: -side * v0, kind: 'main' });
    }
    // отрезки ендовы внутри контура
    const thin = inter([poly], [[ccw([mk(u0, v0 - 1e-3), mk(u1, v0 - 1e-3), mk(u1, v0 + 1e-3), mk(u0, v0 + 1e-3)])]]);
    for (const t of thin) {
      const b = bbox(t), a = b[au], c = b[au + 2], ds = vs.filter(x => x > a - 1e-3 && x < c + 1e-3);
      if (!ds.length) continue;
      const cs = [[a, ds[0] - a]];
      for (let k = 1; k < ds.length; k++) cs.push([(ds[k] + ds[k - 1]) / 2, (ds[k] - ds[k - 1]) / 2]);
      cs.push([c, c - ds[ds.length - 1]]);
      for (const [cu, bh] of cs) {
        if (bh < 0.3) continue;
        const ah = bh / ratio, sl = Math.hypot(ah, bh);
        for (const qu of [-1, 1]) for (const qv of [-1, 1]) {
          const P = [cu + qu * bh, v0], Q = [cu, v0 + qv * ah], tri = [ccw([mk(cu, v0), mk(...P), mk(...Q)])];
          const reg = inter([poly], [tri]);
          if (areaPolys(reg) < 1e-3) continue;
          // внутренняя нормаль стороны ромба, к центру
          let n = [-(Q[1] - P[1]) / sl, (Q[0] - P[0]) / sl];
          if ((cu - P[0]) * n[0] + (v0 - P[1]) * n[1] < 0) n = [-n[0], -n[1]];
          const dir = mk(...n), o = mk(...P);
          dia.push({ poly: reg, dir, s0: -(o[0] * dir[0] + o[1] * dir[1]), kind: 'counter', base: { dir: mk(0, qv), s0: -qv * v0 } });
        }
      }
    }
  });
  return { main: F, dia };
}

// ---------- толщина ----------
/* Толщина над основанием в зависимости от расстояния s: клинья набора подряд, после каждого полного набора под клин добавляется плоская плита. На шве толщина не растёт. */
function thickness(s, seq, gap, cat = CATALOG) {
  const pl = cat.plates[seq[0]], d = perPlate(cat, seq), L = pl.run / 1000, P = L + gap / 1000;
  s = Math.max(0, s);
  const k = Math.floor(s / P + 1e-9);
  return pl.t0 + d * k + d * Math.min(1, (s - k * P) / L);
}

// ---------- раскладка ----------
function tileWedges(f, seq, gap, layerBase, out, cat) {
  const pl = cat.plates[seq[0]], L = pl.run / 1000, W = pl.across / 1000, g = gap / 1000, PL = L + g, PW = W + g;
  const u = f.dir, v = [-u[1], u[0]];
  const toXY = (s, t) => [(s - f.s0) * u[0] + t * v[0], (s - f.s0) * u[1] + t * v[1]];
  for (const poly of f.poly) {
    const st = poly[0].map(p => [p[0] * u[0] + p[1] * u[1] + f.s0, p[0] * v[0] + p[1] * v[1]]);
    const s0 = Math.max(0, Math.min(...st.map(p => p[0]))), s1 = Math.max(...st.map(p => p[0])), t0 = Math.min(...st.map(p => p[1])), t1 = Math.max(...st.map(p => p[1]));
    for (let k = Math.floor(s0 / PL + 1e-6); k * PL < s1 - 1e-6; k++) {
      const strip = inter([poly], [[ccw([toXY(k * PL, t0 - 1), toXY(k * PL + L, t0 - 1), toXY(k * PL + L, t1 + 1), toXY(k * PL, t1 + 1)])]]);
      if (!strip.length) continue;
      const mark = seq[k % seq.length], nf = Math.floor(k / seq.length), sh = (k % 2) * PW / 2 + (f.t0 || 0);
      for (let j = Math.floor((t0 - sh) / PW) ; sh + j * PW < t1; j++) {
        const t = sh + j * PW, rect = [toXY(k * PL, t), toXY(k * PL + L, t), toXY(k * PL + L, t + W), toXY(k * PL, t + W)];
        for (const q of inter(strip, [[ccw(rect)]])) {
          const a = areaPolys([q]); if (a < 2e-5) continue;
          out.push(piece(cat, mark, f.kind, layerBase + nf, k, q, a, toXY(k * PL, t), u, L, W, nf, f.base));
        }
      }
    }
  }
}
function piece(cat, mark, kind, layer, row, poly, area, o, u, run, across, nf, base) {
  const pl = cat.plates[mark], v = [-u[1], u[0]];
  let a0 = 1e9, a1 = -1e9, r0 = 1e9, r1 = -1e9, vol = 0;
  for (const p of poly[0]) { const x = (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], y = (p[0] - o[0]) * v[0] + (p[1] - o[1]) * v[1]; a0 = Math.min(a0, y); a1 = Math.max(a1, y); r0 = Math.min(r0, x); r1 = Math.max(r1, x); }
  // объём по фактической переменной толщине: площадь × толщина в центре тяжести
  poly.forEach((r, i) => { let A = 0, m = 0; for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length], c = p[0] * q[1] - q[0] * p[1]; A += c / 2; m += c * ((p[0] + q[0]) * u[0] + (p[1] + q[1]) * u[1]) / 6; }
    const s = Math.abs(A) < 1e-12 ? 0 : m / A - (o[0] * u[0] + o[1] * u[1]); vol += (i ? -1 : 1) * Math.abs(A) * (pl.t0 + (pl.t1 - pl.t0) * s / run) / 1000; });
  return { mark, flat: !pl.slope, kind, layer, row, poly, area, vol, origin: o, dir: u, run, across, nf, full: area > run * across * 0.9995, w: a1 - a0, a0, r0, r1, base };
}
function tileFlat(set, layer, kind, out, cat) {
  const mark = cat.filler[kind], pl = cat.plates[mark], L = pl.run / 1000, W = pl.across / 1000;
  if (!set.length) return;
  const b = bbox(set.map(p => p[0])), ox = Math.floor(b[0] / L) * L, oy = Math.floor(b[1] / W) * W;
  // сетка общая для всей кровли, каждый следующий слой сдвинут, чтобы швы не совпадали
  const dx = (layer % 3) * L / 3, dy = (layer % 2) * W / 2;
  for (let j = -1, y = oy - W + dy; y < b[3]; j++, y += W) {
    const strip = inter(set, [[[[b[0] - 1, y], [b[2] + 1, y], [b[2] + 1, y + W], [b[0] - 1, y + W]]]].map(p => p));
    if (!strip.length) continue;
    const jj = Math.round((y - dy) / W);
    for (let x = ox - 2 * L + dx + (Math.abs(jj) % 2) * L / 2; x < b[2]; x += L) {
      for (const q of inter(strip, [[[[x, y], [x + L, y], [x + L, y + W], [x, y + W]]]])) {
        const a = areaPolys([q]); if (a < 2e-5) continue;
        out.push(piece(cat, mark, kind, layer, jj, q, a, [x, y], [1, 0], L, W, 0, null));
      }
    }
  }
}
// зона слоя доборных m (1,2,...): там, где под клином лежит не меньше m плоских плит
function fillerZone(F, seq, gap, m, cat) {
  const need = seq.length * m * pitch(cat, seq, gap), z = [];
  for (const f of F) for (const p of f.poly) {
    const b = bbox(p), R = 2 * (b[2] - b[0] + b[3] - b[1]) + 10, u = f.dir, v = [-u[1], u[0]], c = [(need - f.s0) * u[0], (need - f.s0) * u[1]];
    const mt = ((b[0] + b[2]) / 2 - c[0]) * v[0] + ((b[1] + b[3]) / 2 - c[1]) * v[1], o = [c[0] + mt * v[0], c[1] + mt * v[1]];
    const far = 2 * R + Math.max(...p[0].map(q => q[0] * u[0] + q[1] * u[1] + f.s0)) - need;
    if (far < 2 * R) continue;
    z.push(...inter([p], [[ccw([[o[0] - R * v[0], o[1] - R * v[1]], [o[0] + far * u[0] - R * v[0], o[1] + far * u[1] - R * v[1]], [o[0] + far * u[0] + R * v[0], o[1] + far * u[1] + R * v[1]], [o[0] + R * v[0], o[1] + R * v[1]]])]]));
  }
  return z.length ? union(z) : [];
}
function maxS(F) { let m = 0; for (const f of F) for (const p of f.poly) for (const q of p[0]) m = Math.max(m, q[0] * f.dir[0] + q[1] * f.dir[1] + f.s0); return m; }

function layout(main, dia, gap, cat) {
  const pcs = [];
  for (const [F, seq, kind] of [[main, cat.main, 'main'], [dia, cat.counter, 'counter']]) {
    if (!F.length) continue;
    const n = Math.floor(Math.floor(maxS(F) / pitch(cat, seq, gap) - 1e-6) / seq.length);
    for (let m = 1; m <= n; m++) tileFlat(fillerZone(F, seq, gap, m, cat), m, kind, pcs, cat);
    F.forEach(f => tileWedges(f, seq, gap, 1, pcs, cat));
  }
  pcs.forEach((p, i) => { p.id = i + 1; });
  return pcs;
}

/* Подбор исходных плит: деталь занимает полосу во всю длину плиты вдоль уклона, поэтому толщина обрезка совпадает.
   Каждая исходная плита считается один раз. Пропил 5 мм. */
function nest(pcs, cat) {
  const KERF = 0.005, spec = {};
  let id = 0;
  for (const m of Object.keys(cat.plates)) {
    const ps = pcs.filter(p => p.mark === m); if (!ps.length) continue;
    const pl = cat.plates[m], W = pl.across / 1000, bins = [];
    let full = 0, reused = 0;
    ps.filter(p => p.full).forEach(p => { p.sheet = ++id; full++; });
    const R = pl.run / 1000;
    for (const p of ps.filter(p => !p.full).sort((a, b) => b.w - a.w || (b.r1 - b.r0) - (a.r1 - a.r0))) {
      const len = p.r1 - p.r0, flat = p.flat;
      let hit = null;
      for (const b of bins) { for (const f of b.free) if (f.w >= p.w - 1e-9 && (flat ? f.r1 - f.r0 >= len - 1e-9 : f.r0 <= p.r0 + 1e-9 && f.r1 >= p.r1 - 1e-9) && (!hit || f.w - p.w < hit.f.w - hit.w)) hit = { b, f, w: p.w }; if (hit) break; }
      if (hit) reused++; else { const f = { r0: 0, r1: R, t0: 0, w: W }, b = { id: ++id, free: [f], on: [] }; bins.push(b); hit = { b, f }; }
      const { b, f } = hit, r0 = flat ? f.r0 : p.r0, r1 = r0 + len; p.sheet = b.id; p.at = [r0, f.t0]; b.on.push(p);
      b.free.splice(b.free.indexOf(f), 1);
      if (f.w - p.w > KERF + 0.02) b.free.push({ r0: f.r0, r1: f.r1, t0: f.t0 + p.w + KERF, w: f.w - p.w - KERF });
      if (r0 - f.r0 > KERF + 0.02) b.free.push({ r0: f.r0, r1: r0 - KERF, t0: f.t0, w: p.w });
      if (f.r1 - r1 > KERF + 0.02) b.free.push({ r0: r1 + KERF, r1: f.r1, t0: f.t0, w: p.w });
    }
    // деталь одна на плите: она остаётся там же, где лежит на кровле, заводские кромки сохраняются
    for (const b of bins) if (b.on.length === 1) b.on[0].at = [b.on[0].r0, b.on[0].a0];
    const area = ps.reduce((s, p) => s + p.area, 0), vol = ps.reduce((s, p) => s + p.vol, 0), sheets = full + bins.length, one = pl.run * pl.across / 1e6;
    spec[m] = { mark: m, name: pl.name, role: pl.role, code: pl.code, size: SER.size(pl), full, cut: ps.length - full, reused, sheets, area, vol,
      buyVol: sheets * one * (pl.t0 + pl.t1) / 2000, waste: 1 - area / (sheets * one) };
  }
  return spec;
}

/* Карты раскроя. Координаты на плите: s — от тонкого края вдоль уклона, t — от правой кромки, если смотреть сверху от тонкого края к толстому. Метры.
   Одинаковые детали получают один номер, одинаковые плиты сводятся в одну карту. */
function onSheet(p) {
  const u = p.dir, v = [-u[1], u[0]], o = p.origin;
  return p.poly.map(r => r.map(q => { const x = q[0] - o[0], y = q[1] - o[1]; return [x * u[0] + y * u[1] - p.r0 + p.at[0], x * v[0] + y * v[1] - p.a0 + p.at[1]]; })).map(r => { // лишние точки на прямой стороне не нужны
    for (let i = 0; i < r.length && r.length > 3;) { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (Math.abs((r[i][0] - a[0]) * (b[1] - a[1]) - (r[i][1] - a[1]) * (b[0] - a[0])) / l < 1e-4) { r = r.filter((_, j) => j !== i); i = Math.max(0, i - 1); } else i++; }
    return r; });
}
function minWidth(r) { // наименьшая ширина детали
  let m = 1e9; r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-3) return; const d = r.map(p => ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l); m = Math.min(m, Math.max(...d) - Math.min(...d)); });
  return m;
}
function cutCards(pcs, cat) {
  const mm = x => Math.round(x * 1000) || 0, ringKey = (r, s, t) => { const q = r.map(p => mm(p[0] - s) + ' ' + mm(p[1] - t)).filter((x, i, a) => x !== a[(i + 1) % a.length]); let b = 0; q.forEach((x, i) => { if (x < q[b]) b = i; }); return q.slice(b).concat(q.slice(0, b)).join(','); };
  const by = new Map(); for (const p of pcs) if (!p.full) { if (!by.has(p.sheet)) by.set(p.sheet, []); by.get(p.sheet).push(p); }
  const cards = [], names = new Map(), num = {};
  for (const mark of Object.keys(cat.plates)) {
    const m = new Map();
    for (const [id, ps] of by) { if (ps[0].mark !== mark) continue;
      const parts = ps.map(p => { const poly = onSheet(p); return { p, poly, key: poly.map(r => ringKey(r, 0, 0)).join('|') }; }).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0), key = parts.map(x => x.key).join('/');
      if (m.has(key)) { const c = m.get(key); c.sheets.push(id); c.all.push(parts.map(x => x.p)); } else m.set(key, { mark, sheets: [id], parts, all: [parts.map(x => x.p)] }); }
    for (const c of [...m.values()].sort((a, b) => b.sheets.length - a.sheets.length || a.sheets[0] - b.sheets[0])) {
      c.no = cards.length + 1; c.count = c.sheets.length;
      c.parts.map((x, i) => ({ x, i })).sort((a, b) => a.x.p.at[1] - b.x.p.at[1] || a.x.p.at[0] - b.x.p.at[0]).forEach(({ x, i }) => {
        const k = mark + x.poly.map(r => ringKey(r, x.p.flat ? x.p.at[0] : 0, x.p.at[1])).join('|');
        if (!names.has(k)) names.set(k, `${mark}-${num[mark] = (num[mark] || 0) + 1}`);
        c.all.forEach(ps => { ps[i].card = c.no; ps[i].name = names.get(k); }); });
      c.parts = c.parts.map(x => ({ name: x.p.name, poly: x.poly, area: x.p.area, thin: minWidth(x.poly[0]) }));
      delete c.all; cards.push(c);
    }
  }
  return cards;
}

// ---------- линии: ендовы, коньки, перегибы ----------
function creases(facets) {
  const seg = [];
  facets.forEach((f, i) => { const b = bbox(f.poly.map(p => p[0])); f.poly.forEach(p => p.forEach(r => r.forEach((a, k) => { const c = r[(k + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > 0.02) seg.push({ i, a, b: c, l, d: [(c[0] - a[0]) / l, (c[1] - a[1]) / l], bb: [Math.min(a[0], c[0]) - 1e-3, Math.min(a[1], c[1]) - 1e-3, Math.max(a[0], c[0]) + 1e-3, Math.max(a[1], c[1]) + 1e-3] }); }))); });
  const out = [];
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) {
    const e = seg[i], f = seg[j];
    if (e.i === f.i || !bboxHit(e.bb, f.bb) || Math.abs(e.d[0] * f.d[1] - e.d[1] * f.d[0]) > 2e-3) continue;
    const off = p => Math.abs((p[0] - e.a[0]) * e.d[1] - (p[1] - e.a[1]) * e.d[0]), pr = p => (p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1];
    if (off(f.a) > 5e-4 && off(f.b) > 5e-4) continue;
    const t0 = Math.max(0, Math.min(pr(f.a), pr(f.b))), t1 = Math.min(e.l, Math.max(pr(f.a), pr(f.b)));
    if (t1 - t0 < 0.03) continue;
    const gi = facets[e.i].g, gj = facets[f.i].g, P = [e.a[0] + t0 * e.d[0], e.a[1] + t0 * e.d[1]], Q = [e.a[0] + t1 * e.d[0], e.a[1] + t1 * e.d[1]];
    // нормаль от грани i к грани j
    let n = [e.d[1], -e.d[0]]; const m = [(P[0] + Q[0]) / 2 + n[0] * 1e-3, (P[1] + Q[1]) / 2 + n[1] * 1e-3];
    if (facets[e.i].poly.some(p => inPoly(m, p))) n = [-n[0], -n[1]];
    const fi = -(gi[0] * n[0] + gi[1] * n[1]), fj = gj[0] * n[0] + gj[1] * n[1];
    if (Math.hypot(gi[0] - gj[0], gi[1] - gj[1]) < 1e-4) continue;
    const kind = fi > 1e-5 && fj > 1e-5 ? 'valley' : fi < -1e-5 && fj < -1e-5 ? 'ridge' : 'break';
    let sl = gi[0] * e.d[0] + gi[1] * e.d[1];
    out.push({ a: P, b: Q, kind, slope: Math.abs(sl) * 100, down: sl > 0 ? [-e.d[0], -e.d[1]] : e.d.slice() });
  }
  return mergeLines(out);
}
function mergeLines(L) {
  for (let ch = true; ch;) {
    ch = false;
    outer: for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; if (a.kind !== b.kind || Math.abs(a.slope - b.slope) > 0.01) continue;
      const la = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
      for (const [p, q] of [['a', 'a'], ['a', 'b'], ['b', 'a'], ['b', 'b']]) if (Math.hypot(a[p][0] - b[q][0], a[p][1] - b[q][1]) < 2e-3) {
        const A = a[p === 'a' ? 'b' : 'a'], B = b[q === 'a' ? 'b' : 'a'];
        if (segDist(a[p], A, B) < 1e-3 && Math.hypot(A[0] - B[0], A[1] - B[1]) > la && a.down[0] * b.down[0] + a.down[1] * b.down[1] > 0.99) { L[i] = { ...a, a: A, b: B }; L.splice(j, 1); ch = true; break outer; }
      }
    }
  }
  return L;
}

// ---------- запреты и места для воронок ----------
/* bans: {inner:bool, zones:[ring], facade:'none'|'all'|'edges'}; доступные стороны фасада edges:[номера сторон внешнего контура] */
function zoneConflicts(drains, poly, E, input) {
  const out = [], o = input.params.wallOffset;
  drains.forEach((d, i) => {
    const name = d.id || `В${i + 1}`, p = d.p;
    if (!inClosed(p, poly, E)) {
      const h = poly.slice(1).findIndex(r => inRing(p, r));
      out.push({ drain: name, zone: h >= 0 ? `отверстие О${h + 1}` : 'контур', text: h >= 0 ? `${name} стоит внутри отверстия О${h + 1}` : `${name} стоит за контуром кровли` }); return;
    }
    if (d.kind === 'facade') {
      const k = nearestEdge(p, poly[0]);
      if (k.d > 0.02) out.push({ drain: name, zone: 'фасад', text: `Выпуск ${name} стоит не на внешнем контуре` });
      else if (!facadeAllowed(input, k.i)) out.push({ drain: name, zone: `сторона ${k.i + 1}`, text: `Выпуск ${name} стоит на стороне ${k.i + 1}, где выпуски запрещены` });
      return;
    }
    if (input.bans.inner) out.push({ drain: name, zone: 'вся кровля', text: `${name} стоит внутри кровли, а внутренние воронки запрещены на всей площади` });
    input.bans.zones.forEach((z, k) => { if (inRing(p, z) || distEdges(p, edgesOf([z])) < 1e-6) out.push({ drain: name, zone: `З${k + 1}`, text: `${name} стоит в зоне запрета З${k + 1}` }); });
  });
  return out;
}
const facadeAllowed = (input, i) => input.bans.facade === 'all' || (input.bans.facade === 'edges' && input.bans.edges.includes(i));
function nearestEdge(p, r) { let b = { d: 1e9, i: -1 }; r.forEach((a, i) => { const d = segDist(p, a, r[(i + 1) % r.length]); if (d < b.d) b = { d, i }; }); return b; }

function candidates(poly, E, input, step) {
  const c = [], b = bbox(poly), o = input.params.wallOffset, zE = input.bans.zones.map(z => edgesOf([z]));
  let inside = 0, wall = 0, zone = 0;
  if (!input.bans.inner) {
    const nx = Math.ceil((b[2] - b[0]) / step / 2), ny = Math.ceil((b[3] - b[1]) / step / 2), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
    for (let i = -nx; i <= nx; i++) for (let j = -ny; j <= ny; j++) {
      const p = [mx + i * step, my + j * step];
      if (!inPoly(p, poly)) continue; inside++;
      if (distEdges(p, E) < o - 1e-6) { wall++; continue; }
      if (input.bans.zones.some((z, k) => inRing(p, z) || distEdges(p, zE[k]) < 1e-3)) { zone++; continue; }
      c.push({ p, kind: 'inner' });
    }
  }
  if (input.bans.facade !== 'none') poly[0].forEach((a, i) => {
    if (!facadeAllowed(input, input.edgeMap ? input.edgeMap[i] : i)) return;
    const q = poly[0][(i + 1) % poly[0].length], l = Math.hypot(q[0] - a[0], q[1] - a[1]), off = Math.min(0.5, l / 3), n = Math.max(1, Math.round((l - 2 * off) / step));
    for (let k = 0; k <= n; k++) { const t = (off + (l - 2 * off) * k / n) / l; c.push({ p: [a[0] + t * (q[0] - a[0]), a[1] + t * (q[1] - a[1])], kind: 'facade' }); }
  });
  return { list: c, inside, wall, zone };
}

/* Автоподбор: минимальное число воронок, при котором хватает толщины и площади; среди таких наименьший объём утеплителя.
   Перебор мест по сетке, затем поочерёдная перестановка. Это поиск, а не доказательство оптимума. */
function placer(poly, input, fixed, amax) {
  const E = edgesOf(poly), A = areaPolys([poly]), P = input.params, b = bbox(poly);
  const span = Math.max(b[2] - b[0], b[3] - b[1]);
  let step = Math.max(0.5, Math.sqrt(A / 260)); step = Math.round(step * 4) / 4;
  let cand = candidates(poly, E, input, step);
  if (cand.list.length < 20) cand = candidates(poly, E, input, Math.max(0.1, step / 4));
  if (!cand.list.length) return { cand };
  const refl = reflexVertices(poly), sg = Math.sqrt(A / 350), smp = [];
  for (let x = b[0] + sg / 2; x < b[2]; x += sg) for (let y = b[1] + sg / 2; y < b[3]; y += sg) if (inPoly([x, y], poly)) smp.push([x, y]);
  const nS = smp.length, cell = A / Math.max(1, nS);       // дальше идут вершины: они важны для толщины, но площади не имеют
  poly.forEach(r => r.forEach(p => smp.push(p)));
  const pool = fixed.map(f => ({ p: f.p, kind: f.kind, fix: f })).concat(cand.list), nr = refl.length;
  const RR = refl.map(() => new Float64Array(nr).fill(Infinity));
  for (let i = 0; i < nr; i++) { RR[i][i] = 0; for (let j = i + 1; j < nr; j++) if (visible(refl[i], refl[j], poly, E)) RR[i][j] = RR[j][i] = cheb(refl[i], refl[j]); }
  for (let k = 0; k < nr; k++) for (let i = 0; i < nr; i++) for (let j = 0; j < nr; j++) if (RR[i][k] + RR[k][j] < RR[i][j]) RR[i][j] = RR[i][k] + RR[k][j];
  const RS = refl.map((r, i) => { const d = new Float64Array(smp.length).fill(Infinity); smp.forEach((s, j) => { if (visible(r, s, poly, E)) d[j] = cheb(r, s); }); return d; });
  const RA = refl.map((_, i) => { const d = new Float64Array(smp.length).fill(Infinity); for (let k = 0; k < nr; k++) if (RR[i][k] < Infinity) for (let j = 0; j < smp.length; j++) { const q = RR[i][k] + RS[k][j]; if (q < d[j]) d[j] = q; } return d; });
  const D = pool.map(c => {
    const d = new Float64Array(smp.length); const vr = refl.map((r, i) => visible(c.p, r, poly, E) ? cheb(c.p, r) : Infinity);
    smp.forEach((s, j) => { let m = visible(c.p, s, poly, E) ? cheb(c.p, s) : Infinity; for (let i = 0; i < nr; i++) { const q = vr[i] + RA[i][j]; if (q < m) m = q; } d[j] = m; });
    return d;
  });
  const load = new Float64Array(pool.length);
  const cost = sel => {
    let mx = 0, sm = 0, over = 0; for (const c of sel) load[c] = 0;
    for (let j = 0; j < smp.length; j++) { let m = Infinity, w = -1; for (const c of sel) if (D[c][j] < m) { m = D[c][j]; w = c; } if (m > mx) mx = m; sm += m; if (j < nS && w >= 0) load[w] += cell; }
    let use = 0; for (const c of sel) { const u = load[c] / amax(pool[c].kind); use = Math.max(use, u); over += Math.max(0, u - 0.95); }
    return { mx, use, mean: sm / smp.length, v: sm / smp.length + 0.35 * mx + 40 * over };   // перегруз воронки дороже любой экономии утеплителя
  };
  const nf = fixed.length;
  function solve(k) {
    let sel = fixed.map((_, i) => i);
    const far = (i, sel) => sel.every(q => cheb(pool[i].p, pool[q].p) > Math.max(1.01, Math.min(2, span / k / 3)));
    while (sel.length < k) {
      let bi = -1, bv = Infinity;
      for (let i = nf; i < pool.length; i++) { if (sel.includes(i) || !far(i, sel)) continue; const v = cost([...sel, i]).v; if (v < bv - 1e-9) { bv = v; bi = i; } }
      if (bi < 0) return null; sel.push(bi);
    }
    let cur = cost(sel).v;
    for (let it = 0, ch = true; ch && it < 8; it++) {
      ch = false;
      for (let q = nf; q < sel.length; q++) {
        const rest = sel.filter((_, i) => i !== q); let bi = sel[q], bv = cur;
        for (let i = nf; i < pool.length; i++) { if (rest.includes(i) || !far(i, rest)) continue; const v = cost([...rest, i]).v; if (v < bv - 1e-6) { bv = v; bi = i; } }
        if (bi !== sel[q]) { sel[q] = bi; cur = bv; ch = true; }
      }
    }
    return { ...cost(sel), drains: sel.map(i => ({ p: pool[i].p, kind: pool[i].kind, fixed: i < nf, id: i < nf ? fixed[i].id : null })) };
  }
  return { cand, solve, area: A };
}

/* Места для схемы с ендовами: ровные линии, на каждой не меньше двух воронок */
function valleyPlacements(poly, input, sMax, aIn) {
  if (input.bans.inner) return [];
  const E = edgesOf(poly), b = bbox(poly), o = input.params.wallOffset, zE = input.bans.zones.map(z => edgesOf([z])), res = [];
  const ok = p => inPoly(p, poly) && distEdges(p, E) >= o - 1e-6 && !input.bans.zones.some((z, k) => inRing(p, z) || distEdges(p, zE[k]) < 1e-3);
  for (const ax of [1, 0]) {
    const au = 1 - ax, H = b[ax + 2] - b[ax], mk = (u, v) => ax ? [u, v] : [v, u];
    for (let nv = Math.max(1, Math.ceil(H / 2 / sMax - 1e-9)); nv <= Math.ceil(H / 2 / sMax) + 1; nv++) {
      const dr = []; let bad = false;
      for (let i = 0; i < nv && !bad; i++) {
        let best = null;
        for (const sh of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) {
          const v = b[ax] + (i + .5) * H / nv + sh, us = [];
          for (let u = b[au]; u <= b[au + 2]; u += 0.25) if (ok(mk(u, v))) us.push(u);
          if (us.length < 2) continue;
          const u0 = b[au], u1 = b[au + 2], band = areaPolys(inter([poly], [[ccw([mk(u0 - 1, b[ax] + i * H / nv), mk(u1 + 1, b[ax] + i * H / nv), mk(u1 + 1, b[ax] + (i + 1) * H / nv), mk(u0 - 1, b[ax] + (i + 1) * H / nv)])]])), n = Math.max(2, Math.ceil((u1 - u0) / 18), Math.ceil(band * 1.05 / aIn)), pick = [];
          for (let k = 0; k < n; k++) { const t = u0 + (k + .5) * (u1 - u0) / n; const q = us.reduce((a, c) => Math.abs(c - t) < Math.abs(a - t) ? c : a); if (!pick.some(z => Math.abs(z - q) < 2)) pick.push(q); }
          if (pick.length >= 2) { best = pick.map(u => ({ p: mk(u, v), kind: 'inner', fixed: false })); break; }
        }
        if (!best) bad = true; else dr.push(...best);
      }
      if (!bad) { res.push(dr); break; }
    }
  }
  return res;
}

// ---------- сборка варианта ----------
/* Уклон ендовы вдоль стороны ромба 1:r равен i / √(1 + r²). У пологих серий ромб 1:3 не даёт нужного уклона, поэтому без явного выбора человека ромб делается шире. */
function ratioFor(cat, P) {
  if (P.diamondRatio !== DEFAULTS.diamondRatio || !(P.valleyMin > 0)) return P.diamondRatio;
  const i = 100 * perPlate(cat, cat.main) / 1000 / pitch(cat, cat.main, P.gap), q = (i / (P.valleyMin + 0.02)) ** 2 - 1;
  return q > 2.25 ? Math.min(P.diamondRatio, Math.floor(Math.sqrt(q) * 10) / 10) : 1.5;
}
function rot(p, c, s) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
function build(scheme, poly, drains, P, cat = CATALOG) {
  const g = P.gap, grade = seq => seq ? perPlate(cat, seq) / 1000 / pitch(cat, seq, g) : 0, i1 = grade(cat.main), ic = grade(cat.counter);
  let main, dia = [], facets, ratio = 0;
  const pts = drains.map(d => d.p);
  if (scheme.type === 'envelope') { main = envelopeFacets(poly, pts); facets = main.map(f => ({ poly: f.poly, g: [f.dir[0] * i1, f.dir[1] * i1], kind: 'main' })); }
  else {
    const r = diamondFacets(poly, pts, scheme.ax, scheme.lines, ratio = ratioFor(cat, P)); main = r.main; dia = r.dia;
    const cover = dia.flatMap(d => d.poly);
    facets = main.map(f => ({ poly: diff(f.poly, cover), g: [f.dir[0] * i1, f.dir[1] * i1], kind: 'main' }))
      .concat(dia.map(f => ({ poly: f.poly, g: [f.base.dir[0] * i1 + f.dir[0] * ic, f.base.dir[1] * i1 + f.dir[1] * ic], kind: 'counter' }))).filter(f => areaPolys(f.poly) > 1e-3);
  }
  facets = facets.flatMap(f => f.poly.map(p => ({ ...f, poly: [p] })));
  const pieces = layout(main, dia, g, cat), spec = nest(pieces, cat), cards = cutCards(pieces, cat), lines = creases(facets);
  const height = p => { const h = heightAt(p); if (h !== null) return h; for (const e of [.004, .02]) for (let k = 0; k < 16; k++) { const q = heightAt([p[0] + e * Math.cos(k * Math.PI / 8), p[1] + e * Math.sin(k * Math.PI / 8)]); if (q !== null) return q; } return null; };
  const heightAt = p => {
    for (const f of main) for (const q of f.poly) if (inClosed(p, q)) {
      let h = thickness(p[0] * f.dir[0] + p[1] * f.dir[1] + f.s0, cat.main, g, cat);
      for (const d of dia) if (d.poly.some(x => inClosed(p, x))) { const s = p[0] * d.dir[0] + p[1] * d.dir[1] + d.s0; if (s > 1e-4) { h += thickness(s, cat.counter, g, cat); break; } }
      return h;
    }
    return null;
  };
  // характерные точки для отметок
  const marks = [], add = (p, t) => { if (marks.some(m => Math.hypot(m.p[0] - p[0], m.p[1] - p[1]) < 0.25)) return; const h = height(p); if (h !== null) marks.push({ p, h, t }); };
  drains.forEach(d => add(d.p, 'drain')); poly.forEach(r => r.forEach(p => add(p, 'corner'))); lines.filter(l => l.kind !== 'break').forEach(l => { add(l.a, 'line'); add(l.b, 'line'); });
  const net = pieces.reduce((s, p) => s + p.vol, 0);
  return { scheme: scheme.type, cat: cat.id, ratio, facets, lines, pieces, spec, cards, marks, height, drains, maxS: maxS(main), slopes: { main: i1 * 100, counter: ic * 100 }, volume: net, maxH: Math.max(...marks.map(m => m.h)), dia, main };
}

// ---------- главный расчёт ----------
function normalize(inp) {
  const params = { ...DEFAULTS, ...(inp.params || {}) }, bans = { inner: false, zones: [], facade: 'none', edges: [], ...(inp.bans || {}) };
  return { contour: inp.contour || [], holes: inp.holes || [], drains: (inp.drains || []).map((d, i) => ({ id: d.id || `В${i + 1}`, p: d.p, kind: d.kind || 'inner' })), mode: inp.mode || 'auto', bans, params, count: inp.count || 0 };
}
function validate(inp) {
  const e = [];
  if (inp.contour.length < 3) return ['Контур кровли не замкнут: нужно не меньше трёх точек'];
  if (selfIntersects(inp.contour)) e.push('Контур кровли пересекает сам себя');
  inp.holes.forEach((h, i) => {
    if (h.length < 3 || selfIntersects(h)) e.push(`Отверстие О${i + 1} построено неверно`);
    else if (Math.abs(areaPolys(inter([[h]], [[inp.contour]])) - Math.abs(areaRing(h))) > 1e-3) e.push(`Отверстие О${i + 1} выходит за контур кровли`);
    for (let j = 0; j < i; j++) if (areaPolys(inter([[h]], [[inp.holes[j]]])) > 1e-6) e.push(`Отверстия О${j + 1} и О${i + 1} накладываются`);
  });
  inp.bans.zones.forEach((z, i) => { if (z.length < 3 || selfIntersects(z)) e.push(`Зона З${i + 1} построена неверно`); });
  const p = inp.params;
  if (!(p.gap >= 0 && p.gap <= 5)) e.push('Зазор между клиньями должен быть от 0 до 5 мм');
  const cat = SER.of(p.series), low = cat && cat.plates[cat.main[0]].t1;
  if (!cat) return [...e, `Серии «${p.series}» нет в справочнике. Выберите производителя заново`];
  if (!(p.maxThickness >= low)) e.push(`Наибольшая толщина должна быть не меньше ${low} мм`);
  if (p.scheme === 'diamond' && !cat.counter) e.push(`У серии ${cat.title} нет плит контруклона, ромбы из неё не собрать. Выберите схему «Конверты к воронкам»`);
  if (!(p.q20 > 0) || !(p.rainN > 0) || !(p.qInner > 0) || !(p.qFacade > 0) || !(p.wallArea >= 0)) e.push('Проверьте данные о дожде и воронках: интенсивность, n и расходы должны быть больше нуля');
  if (Math.abs(areaRing(inp.contour)) > 20000) e.push('Кровля больше 20 000 м²: разбейте её на участки');
  return e;
}
function calculate(raw) {
  const T0 = Date.now(), inp = normalize(raw), P = inp.params;
  const res = { status: { input: 'ok', search: 'ok', geometry: 'ok', capacity: 'none' }, errors: [], conflicts: [], notes: [], variants: [], input: inp };
  const errs = validate(inp);
  if (errs.length) { res.status.input = 'error'; res.errors = errs; res.status.search = res.status.geometry = 'none'; return res; }
  const cat = SER.of(P.series);
  // поворот к главному направлению кровли
  let ang = 0;
  if (P.angle === 'auto') { const by = {}; inp.contour.forEach((a, i) => { const b = inp.contour[(i + 1) % inp.contour.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; t = Math.round((((t % 90) + 90) % 90) * 100) / 100 % 90; by[t] = (by[t] || 0) + l; }); const best = Object.keys(by).sort((a, b) => by[b] - by[a] || a - b)[0]; ang = best > 45 ? +best - 90 : +best; }
  else ang = +P.angle || 0;
  const th = ang * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), fw = p => ang ? rot(p, c, -s) : p.slice(), bw = p => ang ? rot(p, c, s) : p;
  const cont = inp.contour.map(fw), poly = [clean(cont), ...inp.holes.map(h => clean(h.map(fw)))];
  const L = { ...inp, contour: cont, bans: { ...inp.bans, zones: inp.bans.zones.map(z => z.map(fw)) } };
  L.edgeMap = poly[0].map((a, i) => { const b = poly[0][(i + 1) % poly[0].length]; return nearestEdge([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cont).i; });
  const E = edgesOf(poly), fixed = inp.drains.map(d => ({ ...d, p: fw(d.p), fixed: true }));
  fixed.forEach(d => { if (d.kind === 'facade') { const k = nearestEdge(d.p, poly[0]), a = poly[0][k.i], b = poly[0][(k.i + 1) % poly[0].length], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = ((d.p[0] - a[0]) * (b[0] - a[0]) + (d.p[1] - a[1]) * (b[1] - a[1])) / l2; if (k.d < 0.02) d.p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; } });
  res.angle = ang; res.area = areaPolys([poly]);
  res.conflicts = zoneConflicts(fixed.map(d => ({ ...d })), [cont, ...poly.slice(1)], edgesOf([cont, ...poly.slice(1)]), L);
  const outside = fixed.filter(d => !inClosed(d.p, poly, E));
  const usable = fixed.filter(d => !outside.includes(d));
  const step = pitch(cat, cat.main, P.gap), sMax = Math.max(0.5, (P.maxThickness - cat.plates[cat.main[0]].t0) / perPlate(cat, cat.main) * step);
  // какую площадь кровли может принять одна воронка при этом дожде, с учётом добавки от стен
  const share = res.area / (res.area + 0.3 * P.wallArea), amax = kind => (kind === 'facade' ? P.qFacade : P.qInner) * 1e4 / rainQ5(P) * share;
  const cap = inp.bans.inner ? amax('facade') : inp.bans.facade === 'none' ? amax('inner') : Math.max(amax('inner'), amax('facade'));
  let more = null;
  const plans = [];     // {drains, type}
  if (inp.mode === 'fixed') {
    if (!usable.length) { res.status.search = 'impossible'; res.status.geometry = 'none'; res.errors.push('Режим «только мои воронки», но ни одной воронки внутри контура нет'); return res; }
    plans.push(usable);
  } else {
    const base = inp.mode === 'mixed' ? usable : [];
    const pl = placer(poly, L, base, amax);
    if (!pl.solve) {
      const why = [];
      if (inp.bans.inner) why.push('внутренние воронки запрещены на всей площади'); else if (pl.cand.inside) why.push(`внутри кровли все места закрыты: ${pl.cand.zone ? 'зонами запрета' : ''}${pl.cand.zone && pl.cand.wall ? ' и ' : ''}${pl.cand.wall ? `отступом ${P.wallOffset} м от краёв` : ''}`);
      why.push(inp.bans.facade === 'none' ? 'выпуски через фасад запрещены по всему периметру' : 'на разрешённых сторонах фасада места не нашлось');
      res.status.search = inp.bans.inner && inp.bans.facade === 'none' ? 'impossible' : 'notfound';
      if (!base.length) { res.status.geometry = 'none'; res.errors.push('Нет допустимых мест для водоприёмников: ' + why.join('; ') + '.'); return res; }
      res.notes.push('Добавить воронки негде: ' + why.join('; ') + '. Расчёт сделан только с заданными.'); plans.push(base);
    } else {
      const kMin = Math.max(P.minDrains, base.length, 1, base.length ? 0 : Math.ceil(res.area / cap - 1e-6)), kMax = Math.max(kMin + 6, P.maxDrains); let got = null; const tried = [];
      if (inp.count) { got = pl.solve(Math.max(inp.count, base.length)); if (!got) res.notes.push(`Разместить ${inp.count} водоприёмников не удалось: мало разрешённых мест.`); }
      else for (let k = kMin; k <= kMax; k++) { const r = pl.solve(k); if (!r) break; tried.push(r); if (r.mx <= sMax + 1e-6 && r.use <= 1) { got = r; break; } const n = tried.length; if (n > 3 && tried[n - 4].mx - r.mx < 0.02 * r.mx && (r.use <= 1 || tried[n - 4].use - r.use < 0.02)) break; if (Date.now() - T0 > 25000) break; }
      if (!got && tried.length) { const best = Math.min(...tried.map(r => r.mx)); const full = tried.filter(r => r.mx <= best * 1.03), low = Math.min(...full.map(r => r.use)); got = full.find(r => r.use <= Math.max(1, low * 1.02)); res.status.search = 'notfound';
        if (got.use > 1) res.notes.push('Развести дождь по разрешённым местам не удалось: хотя бы одна воронка перегружена. Разрешите больше мест или возьмите воронки с большей пропускной способностью.');
        if (got.mx > sMax) res.notes.push(`Уложиться в толщину ${P.maxThickness} мм не удалось: с разрешённых мест до самой дальней точки нужно около ${Math.ceil(thickness(got.mx, cat.main, P.gap, cat) / 5) * 5} мм. Увеличьте предел толщины или разрешите больше мест.`); }
      if (!got) { res.status.search = 'notfound'; res.status.geometry = 'none'; res.errors.push('Поиск не нашёл расстановку: разрешённых мест слишком мало для нужного числа водоприёмников.'); return res; }
      plans.push(got.drains);
      if (!inp.count) { const m2 = pl.solve(got.drains.length + 1); if (m2) plans.push(m2.drains); }
      if (!inp.count) more = pl.solve;
      if (!base.length && !inp.count) plans.push(...valleyPlacements(poly, L, sMax, amax('inner')));
    }
  }
  const nameNew = dr => { let n = 0; const used = new Set(fixed.map(d => d.id)); return dr.map(d => { if (d.id) return { ...d }; let id; do id = (d.kind === 'facade' ? 'Ф' : 'В') + (++n); while (used.has(id)); used.add(id); return { ...d, id }; }); };
  const V = root.RZVerify || (typeof require === 'function' ? require('./verify.js') : null);
  const seen = new Set();
  const evaluate = dr => {
    dr = nameNew(dr.slice().sort((a, b) => (b.fixed ? 1 : 0) - (a.fixed ? 1 : 0) || Math.round((b.p[1] - a.p[1]) * 10) || a.p[0] - b.p[0]));
    const schemes = [];
    if (P.scheme !== 'diamond') schemes.push({ type: 'envelope' });
    if (P.scheme !== 'envelope' && cat.counter) for (const l of valleyLines(dr.map(d => d.p))) schemes.push({ type: 'diamond', ...l });
    for (const sc of schemes) {
      const key = sc.type + (sc.ax ?? '') + dr.map(d => d.p.map(v => v.toFixed(2)).join()).sort().join(';'); if (seen.has(key)) continue; seen.add(key);
      const v = build(sc, poly, dr, P, cat);
      v.check = V.verify({ poly, drains: dr, pieces: v.pieces, gap: P.gap, valleyMin: P.valleyMin, maxThickness: P.maxThickness, plates: cat.plates });
      v.maxH = Math.max(v.maxH, v.check.facts.maxThickness);
      v.cap = hydraulics(dr, v.check.catchment, P);
      v.ok = v.check.ok && v.cap.ok && !res.conflicts.length;
      v.name = sc.type === 'envelope' ? 'Конверты к воронкам' : 'Ендовы с ромбами';
      v.sheets = Object.values(v.spec).reduce((a, x) => a + x.sheets, 0); v.buyVol = Object.values(v.spec).reduce((a, x) => a + x.buyVol, 0);
      res.variants.push(v);
    }
  };
  plans.forEach(evaluate);
  // точная площадь сбора могла оказаться больше прикидки: добавляем воронки, пока хватает мест
  if (more && !inp.count) for (let k = plans[0].length + 2, n = 0; n < 4 && res.variants.some(v => v.check.ok) && !res.variants.some(v => v.check.ok && v.cap.ok); n++, k++) { const r = more(k); if (!r) break; evaluate(r.drains); }
  if (!res.variants.length) { res.status.geometry = 'none'; res.errors.push('Для схемы с ендовами нужны хотя бы две воронки на каждой линии. Выберите схему «Конверты» или выровняйте воронки.'); return res; }
  // сначала прошедшие проверку, затем меньше воронок, затем меньше покупного объёма
  const fit = v => v.check.ok && v.cap.ok;
  res.variants.sort((a, b) => (fit(b) - fit(a)) || (b.check.ok - a.check.ok) || a.check.issues.filter(i => i.code !== 'thick').length - b.check.issues.filter(i => i.code !== 'thick').length || a.drains.length - b.drains.length || a.buyVol - b.buyVol);
  const good = res.variants.filter(fit); res.rejected = res.variants.length - good.length;
  if (good.length) { res.variants = good; if (res.status.search === 'notfound' && !inp.count) { res.status.search = 'ok'; res.notes = res.notes.filter(n => !/не удалось/.test(n)); } } else res.variants = res.variants.slice(0, 1);
  // не больше трёх, лучший по объёму обязательно среди них
  if (res.variants.length > 3) { const cheap = res.variants.slice().sort((a, b) => a.buyVol - b.buyVol)[0]; const pick = res.variants.slice(0, 3); if (!pick.includes(cheap)) pick[2] = cheap; res.variants = pick; }
  if (!res.variants[0].check.ok) res.status.geometry = 'failed';
  res.status.capacity = res.variants[0].cap.ok ? 'ok' : 'failed';
  if (res.conflicts.length) res.status.input = 'conflict';
  // назад в координаты чертежа
  if (ang) for (const v of res.variants) turnBack(v, bw);
  res.time = Date.now() - T0; res.catalog = `${cat.title}, сверено ${cat.checked}`; res.series = cat.id;
  return res;
}
function turnBack(v, bw) {
  const set = s => s.map(p => p.map(r => r.map(bw)));
  v.facets.forEach(f => { f.poly = set(f.poly); f.g = bw(f.g); });
  v.lines.forEach(l => { l.a = bw(l.a); l.b = bw(l.b); l.down = bw(l.down); });
  v.pieces.forEach(p => { p.poly = set([p.poly])[0]; p.origin = bw(p.origin); p.dir = bw(p.dir); });
  v.marks.forEach(m => { m.p = bw(m.p); }); v.drains = v.drains.map(d => ({ ...d, p: bw(d.p) }));
  v.check.issues.forEach(i => { if (i.p) i.p = bw(i.p); }); v.check.turn = bw;
}
/* Одна кровля, одни и те же воронки, все серии: отличаются только плиты. one(id) считает одну серию. */
function compareOne(raw, drains, id) {
  const r = calculate({ ...raw, mode: 'fixed', count: 0, drains: drains.map(d => ({ id: d.id, p: d.p, kind: d.kind })), params: { ...raw.params, series: id } });
  return { series: id, errors: r.errors, conflicts: r.conflicts.map(c => c.text), variants: r.variants.map(v => ({ scheme: v.scheme, name: v.name, ok: v.ok, maxH: v.maxH, sheets: v.sheets, buyVol: v.buyVol, slope: v.slopes.main, spec: v.spec, issues: [...v.cap.issues, ...v.check.issues].map(i => ({ code: i.code, text: i.text })) })) };
}
const api = { compareOne, SERIES: SER.BY, hydraulics, rainQ5, calculate, CATALOG, DEFAULTS, thickness, build, util: { inter, diff, union, offset, areaPolys, areaRing, bbox, inRing, inPoly, inClosed, segDist, edgesOf, selfIntersects, nearestEdge, ccw, clean } };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RZCore = api;
})(typeof self !== 'undefined' ? self : globalThis);
