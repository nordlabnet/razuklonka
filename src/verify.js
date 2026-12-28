/* Независимая проверка. Не знает, как строилась раскладка: берёт только плиты, каталог, контур и воронки,
   заново складывает толщины и пускает по поверхности воду. */
(function (root) {
'use strict';
const CL = root.ClipperLib || (typeof require === 'function' ? require('clipper-lib') : null);
const S = 1e6;
const ringArea = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const orient = (r, hole) => (ringArea(r) > 0) === !hole ? r : r.slice().reverse();
const toP = poly => poly.map((r, i) => orient(r, i > 0).map(p => ({ X: Math.round(p[0] * S), Y: Math.round(p[1] * S) })));
const pathsArea = ps => ps.reduce((a, p) => a + CL.Clipper.Area(p), 0) / S / S;
function op(t, a, b) { const c = new CL.Clipper(), o = new CL.Paths(); c.AddPaths(a, 0, true); if (b.length) c.AddPaths(b, 1, true); c.Execute(t, o, 1, 1); return o; }
function grow(ps, d) { const c = new CL.ClipperOffset(4, 250), o = new CL.Paths(); c.AddPaths(ps, CL.JoinType.jtMiter, CL.EndType.etClosedPolygon); c.Execute(o, d * S); return o; }
function inside(x, y, poly) {
  let c = false;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
function nearest(x, y, poly) {
  let b = null, bd = 1e9;
  for (const r of poly) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l)) : 0, vx = p[0] + t * dx - x, vy = p[1] + t * dy - y, d = Math.hypot(vx, vy);
    if (d < bd) { bd = d; b = [vx, vy]; }
  }
  return { d: bd, v: b };
}
const box = poly => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of poly[0]) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };

function verify(q) {
  const { poly, drains, pieces, gap, plates } = q, g = gap / 1000, issues = [], facts = {};
  // уклоны и ступень на краю контруклона берём из каталога
  const pls = kind => [...new Set(pieces.filter(p => p.kind === kind && plates[p.mark].slope).map(p => p.mark))].map(m => plates[m]), top = a => Math.max(0, ...a), mW = pls('main'), cW = pls('counter');
  const sm = top(mW.map(c => c.slope)) || 2.1, sc = top(cW.map(c => c.slope)), edge = cW.length ? Math.min(...cW.map(c => c.t0)) + top(cW.map(c => c.t1 - c.t0)) + 1 : 0;
  const flat = p => !plates[p.mark].slope;
  const bad = (code, text, p) => issues.push({ code, text, p });
  const roof = toP(poly), A = pathsArea(roof);
  // 1. покрытие, наложения, выход за контур
  const layers = {};
  for (const p of pieces) { const k = p.kind + (flat(p) ? 'D' + p.layer : 'W'); (layers[k] = layers[k] || []).push(p); }
  for (const k in layers) {
    const all = layers[k].flatMap(p => toP(p.poly)), sum = layers[k].reduce((a, p) => a + pathsArea(toP(p.poly)), 0), un = op(1, all, []), ua = pathsArea(un);
    if (sum - ua > 1e-3 + A * 1e-6) bad('overlap', `Плиты накладываются друг на друга: ${(sum - ua).toFixed(3)} м²`);
    const out = pathsArea(op(2, un, roof)); if (out > 1e-3) bad('outside', `Плиты выходят за контур или в отверстие: ${out.toFixed(3)} м²`);
    if (k === 'mainW') { const gapA = op(2, roof, grow(un, g + 4e-4)), a = pathsArea(gapA); facts.uncovered = a; if (a > 2e-3 + A * 1e-5) { const b = gapA.slice().sort((x, y) => Math.abs(CL.Clipper.Area(y)) - Math.abs(CL.Clipper.Area(x)))[0]; bad('hole', `Не закрыто плитами ${a.toFixed(3)} м²`, [b[0].X / S, b[0].Y / S]); } }
  }
  if (!layers.mainW) bad('hole', 'Нет плит основного уклона');
  // 2. поверхность по плитам
  const [x0, y0, x1, y1] = box(poly), h = Math.max(0.05, Math.sqrt(A / 90000)), nx = Math.ceil((x1 - x0) / h), ny = Math.ceil((y1 - y0) / h), N = nx * ny;
  const Z = new Float64Array(N), dom = new Uint8Array(N), nw = new Uint8Array(N), ct = new Uint8Array(N);
  // точки чуть сдвинуты от середины ячейки, по-разному вдоль X и Y: иначе они попадают ровно на стык плоских плит, и плита считается дважды или ни разу
  const X = i => x0 + (i % nx + .4863) * h, Y = i => y0 + (Math.floor(i / nx) + .5219) * h;
  for (let i = 0; i < N; i++) dom[i] = inside(X(i), Y(i), poly) ? 1 : 0;
  const thick = (p, x, y) => { const c = plates[p.mark], s = (x - p.origin[0]) * p.dir[0] + (y - p.origin[1]) * p.dir[1]; return c.t0 + (c.t1 - c.t0) * Math.max(0, Math.min(1, s / (c.run / 1000))); };
  const eachCell = (b, f) => { const i0 = Math.max(0, Math.floor((b[0] - x0) / h - .5)), i1 = Math.min(nx - 1, Math.ceil((b[2] - x0) / h)), j0 = Math.max(0, Math.floor((b[1] - y0) / h - .5)), j1 = Math.min(ny - 1, Math.ceil((b[3] - y0) / h)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i); };
  for (const p of pieces) eachCell(box(p.poly), c => {
    if (!dom[c] || !inside(X(c), Y(c), p.poly)) return;
    Z[c] += thick(p, X(c), Y(c));
    if (!flat(p)) { if (p.kind === 'main') nw[c]++; else ct[c]++; }
  });
  // швы считаем заполненными вровень с краем плиты
  const fill = new Map();
  for (const p of pieces) if (!flat(p)) { const b = box(p.poly), e = 1.5 * g + 1.5e-3; eachCell([b[0] - e, b[1] - e, b[2] + e, b[3] + e], c => {
    if (!dom[c] || (p.kind === 'main' ? nw[c] : ct[c])) return;
    const n = nearest(X(c), Y(c), p.poly); if (n.d > e) return;
    const k = c * 2 + (p.kind === 'main' ? 0 : 1); if (!fill.has(k)) fill.set(k, []); fill.get(k).push({ t: thick(p, X(c), Y(c)) }); }); }
  const closed = layers.counterW ? grow(grow(op(1, layers.counterW.flatMap(p => toP(p.poly)), []), 2 * g + 5e-4), -2 * g - 5e-4).map(r => r.map(p => [p.X / S, p.Y / S])) : [];
  const add = [];
  for (const [k, L] of fill) { const c = k >> 1; if (k & 1 && !inside(X(c), Y(c), closed)) continue; add.push([c, k & 1, L.map(a => a.t)]); }
  // из соседних плит берём ту, что продолжает поверхность вокруг шва
  const seam = new Set(add.map(a => a[0]));
  for (const [c, cnt, T] of add) {
    const near = []; for (const o of [-nx - 1, -nx, -nx + 1, -1, 1, nx - 1, nx, nx + 1]) { const d = c + o; if (d >= 0 && d < N && dom[d] && !seam.has(d) && (!cnt || ct[d])) near.push(Z[d]); }
    near.sort((a, b) => a - b); const m = near.length ? near[near.length >> 1] : Infinity;
    Z[c] += near.length ? T.reduce((a, t) => Math.abs(Z[c] + t - m) < Math.abs(Z[c] + a - m) ? t : a) : Math.max(...T);
    // шов уже 1,5 зазора заполняется вровень с соседними плитами
    if (near.length) Z[c] = Math.max(near[0], Math.min(near[near.length - 1], Z[c]));
    if (cnt) ct[c] = 1; else nw[c] = 1;
  }
  // 3. уступы между соседними точками
  let mxStep = 0, at = -1;
  for (let c = 0; c < N; c++) if (dom[c]) for (const o of [1, nx]) { const d = c + o; if (d >= N || !dom[d] || (o === 1 && (c + 1) % nx === 0)) continue; const s = Math.abs(Z[c] - Z[d]) - 10 * (sm + sc) * h - (ct[c] !== ct[d] ? edge : 0); if (s > mxStep) { mxStep = s; at = c; } }
  if (mxStep > 2) bad('step', `Уступ на поверхности около ${mxStep.toFixed(0)} мм`, [X(at), Y(at)]);
  // 4. вода: заливка от воронок вверх
  const lev = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-1), own = new Int16Array(N).fill(-1), sink = new Uint8Array(N), heap = [];
  const push = (l, c) => { let i = heap.length; heap.push([l, c]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  drains.forEach((d, k) => { let b = -1, bd = 1e9; eachCell([d.p[0] - 3 * h, d.p[1] - 3 * h, d.p[0] + 3 * h, d.p[1] + 3 * h], c => { if (!dom[c]) return; const r = Math.hypot(X(c) - d.p[0], Y(c) - d.p[1]); if (r < bd) { bd = r; b = c; } if (r < Math.max(0.1, h)) { sink[c] = 1; if (lev[c] === Infinity) { lev[c] = Z[c]; own[c] = k; push(Z[c], c); } } }); if (b >= 0 && lev[b] === Infinity) { sink[b] = 1; lev[b] = Z[b]; own[b] = k; push(Z[b], b); } });
  const nb = []; for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if (dx || dy) nb.push([dx, dy]);
  const around = (c, f) => { const i = c % nx, j = (c - i) / nx; for (const [dx, dy] of nb) { const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const d = b * nx + a; if (dom[d]) f(d, dx && dy ? Math.SQRT2 : 1); } };
  while (heap.length) { const [l, c] = pop(); if (l > lev[c]) continue; around(c, d => { if (lev[d] < Infinity) return; lev[d] = Math.max(l, Z[d]); par[d] = c; own[d] = own[c]; push(lev[d], d); }); }
  const tol = 1.5 + 10 * sm * h * 1.2; let pond = 0, pc = -1, pa = 0, dead = 0, dc = -1, cells = 0, zmax = 0;
  for (let c = 0; c < N; c++) if (dom[c]) { cells++; zmax = Math.max(zmax, Z[c]); if (lev[c] === Infinity) { dead++; dc = c; continue; } const d = lev[c] - Z[c]; if (d > tol) pa++; if (d > pond) { pond = d; pc = c; } }
  if (pond > tol) bad('pond', `Застой воды: глубина до ${pond.toFixed(0)} мм, площадь ${(pa * h * h).toFixed(1)} м²`, [X(pc), Y(pc)]);
  if (dead * h * h > 0.05) bad('dead', `С участка ${(dead * h * h).toFixed(1)} м² вода не доходит ни до одного водоприёмника`, [X(dc), Y(dc)]);
  // 5. уклон вдоль пути воды
  const next = new Int32Array(N).fill(-1);
  for (let c = 0; c < N; c++) if (dom[c] && !sink[c]) { let b = par[c], s = 1e-9; around(c, (d, l) => { const v = (Z[c] - Z[d]) / l; if (v > s) { s = v; b = d; } }); next[c] = b; }
  // площадь сбора считаем по пути воды, а не по порядку заливки
  const seen = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (dom[c] && lev[c] < Infinity && !seen[c]) { const way = []; let d = c; while (!sink[d] && !seen[d] && next[d] >= 0 && way.length < N) { seen[d] = 1; way.push(d); d = next[d]; } for (const w of way) own[w] = own[d]; }
  let ms = 1e9, msT = 0, mc = -1; const skip = Math.max(1, Math.floor(cells / 9000));
  for (let c = 0, k = 0; c < N; c++) if (dom[c] && !sink[c] && lev[c] < Infinity && k++ % skip === 0) {
    let d = c, n = 0, r = 0; while (next[d] >= 0 && r < 6 && n++ < 3000) { d = next[d]; r = Math.hypot(X(d) - X(c), Y(d) - Y(c)); }
    if (r < 2) continue; const s = (Z[c] - Z[d]) / r / 10, t = 2 * sm * h / r; if (s + t < ms + msT) { ms = s; msT = t; mc = c; }
  }
  if (mc >= 0 && ms + msT < q.valleyMin) bad('slope', `Уклон на пути воды ${ms.toFixed(2)} % меньше требуемых ${q.valleyMin} %`, [X(mc), Y(mc)]);
  if (zmax > q.maxThickness + 1.5) bad('thick', `Толщина ${Math.round(zmax)} мм больше заданного предела ${q.maxThickness} мм`);
  const catch_ = drains.map((d, k) => { let n = 0; for (let c = 0; c < N; c++) if (own[c] === k) n++; return { id: d.id, area: cells ? n / cells * A : 0 }; });
  catch_.forEach(c => { if (c.area < 0.01) bad('idle', `К водоприёмнику ${c.id} вода не стекает`); });
  return { ok: !issues.length, issues, facts: { ...facts, step: h, pond, minSlope: mc >= 0 ? ms : null, maxThickness: zmax, tolerance: tol, points: cells }, catchment: catch_,
    path(p) { // путь воды из точки, в координатах раскладки
      const i = Math.floor((p[0] - x0) / h), j = Math.floor((p[1] - y0) / h); if (i < 0 || j < 0 || i >= nx || j >= ny || !dom[j * nx + i]) return null;
      let c = j * nx + i, n = 0; const o = [[p[0], p[1], Z[c]]]; while (next[c] >= 0 && n++ < 20000) { c = next[c]; o.push([X(c), Y(c), Z[c]]); } return { pts: o, drain: own[c] >= 0 && sink[c] ? drains[own[c]].id : null };
    } };
}
const api = { verify };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RZVerify = api;
})(typeof self !== 'undefined' ? self : globalThis);
