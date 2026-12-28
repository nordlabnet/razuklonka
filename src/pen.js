/* Построение полилинии с привязками. Чистая геометрия, без экрана: метры, градусы, угол от оси X против часовой стрелки.
   track — следующая точка по курсору и заданным числам, arc — дуга по концу и точке, rect — прямоугольник. */
(function (root) {
'use strict';
const D = 180 / Math.PI, sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = d => Math.hypot(d[0], d[1]), dir = g => [Math.cos(g / D), Math.sin(g / D)];
const n360 = g => ((g % 360) + 360) % 360, n180 = g => { g = n360(g); return g > 180 ? g - 360 : g; }, angOf = d => n360(Math.atan2(d[1], d[0]) * D);
const rnd = (x, s) => Math.round(x / s) * s, on = (a, u, t) => [a[0] + u[0] * t, a[1] + u[1] * t], fix = p => p.map(x => +x.toFixed(4) || 0);
// угол между двумя сторонами в точке b, 0–180
const between = (a, b, c) => Math.abs(n180(angOf(sub(a, b)) - angOf(sub(c, b))));

/* o: {pts: поставленные точки, c: курсор, tol: радиус привязки, lock: {len, ang, rel, dx, dy, x, y}, refs: {pts, dirs}, step: шаг длины, astep: шаг угла (0 — нет), ortho: только 0/45/90}
   → {p, len, ang, rel, dx, dy, close, why, guides: [[откуда, куда]]} */
function track(o) {
  const { pts, c, tol, lock = {}, step = .1, astep = 15 } = o, refs = o.refs || {}, n = pts.length, a = pts[n - 1], has = k => lock[k] != null, G = [];
  const near = (refs.pts || []).concat(pts.slice(0, -1));
  // выравнивание одной координаты по уже поставленным точкам
  const line = (v, i) => { let b = null; for (const q of near) { const d = Math.abs(q[i] - v); if (d < tol && (!b || d < b.d)) b = { d, q }; } return b; };
  if (!n) {
    let p = null, why = ''; for (const q of refs.pts || []) if (len(sub(q, c)) < tol * 1.4) { p = q.slice(); why = 'точка'; }
    if (!p) p = [0, 1].map(i => { const l = line(c[i], i); if (l) G.push(l.q); return l ? l.q[i] : rnd(c[i], step); });
    if (has('x')) p[0] = lock.x; if (has('y')) p[1] = lock.y;
    return { p: fix(p), why, guides: G.filter(q => Math.abs(q[0] - p[0]) < 1e-6 || Math.abs(q[1] - p[1]) < 1e-6).map(q => [q, p]) };
  }
  const prev = n > 1 ? angOf(sub(a, pts[n - 2])) : null, free = !Object.values(lock).some(x => x != null);
  const out = (p, x) => { p = fix(p); const d = sub(p, a), l = len(d); return { p, len: l, ang: l ? angOf(d) : 0, rel: prev == null || !l ? null : Math.abs(n180(angOf(d) - prev - 180)), dx: d[0], dy: d[1], why: '', close: false, guides: G.map(q => [q, p]), ...x }; };
  if (free) {
    if (n > 2 && len(sub(pts[0], c)) < tol * 1.6) return out(pts[0], { close: true, why: 'замкнуть' });
    let b = null; for (const q of near) { const d = len(sub(q, c)); if (d < tol && (!b || d < b.d) && len(sub(q, a)) > 1e-3) b = { d, q }; } if (b) return out(b.q, { why: 'точка' });
  }
  if (has('dx') || has('dy')) return out([0, 1].map(i => { const k = i ? 'dy' : 'dx'; if (has(k)) return a[i] + lock[k]; const l = line(c[i], i); if (l) { G.push(l.q); return l.q[i]; } return a[i] + rnd(c[i] - a[i], step); }));
  const v = sub(c, a), cd = len(v), ca = cd ? angOf(v) : prev == null ? 0 : prev + 90; let ang = null, why = '';
  if (has('ang')) ang = n360(lock.ang);
  else if (has('rel') && prev != null) { const s = [prev + 180 + lock.rel, prev + 180 - lock.rel]; ang = n360(Math.abs(n180(s[0] - ca)) <= Math.abs(n180(s[1] - ca)) ? s[0] : s[1]); }
  else { const T = []; // направления, к которым притягивает
    if (prev != null) T.push([prev + 90, '⊥ к стороне'], [prev - 90, '⊥ к стороне'], [prev, 'продолжение']);
    if (o.ortho) for (let g = 0; g < 360; g += 45) T.push([g, '']);
    else { for (const g of refs.dirs || []) T.push([g, '∥ стороне'], [g + 180, '∥ стороне'], [g + 90, '⊥ стороне'], [g - 90, '⊥ стороне']);
      for (let i = 1; i < n - 1; i++) { const g = angOf(sub(pts[i], pts[i - 1])); T.push([g, '∥ стороне'], [g + 180, '∥ стороне']); }
      if (astep) for (let g = 0; g < 360; g += astep) T.push([g, '']); else for (let g = 0; g < 360; g += 90) T.push([g, '']); }
    let b = null; for (const [g, w] of T) { let d = Math.abs(n180(g - ca)); if (!o.ortho && (d > 7 || Math.sin(d / D) * (has('len') ? lock.len : cd) > tol)) continue; if (w && !o.ortho) d -= 1; /* привязка к сторонам важнее шага угла */ if (!b || d < b.d - 1e-6) b = { d, g, w }; }
    if (b) { ang = n360(b.g); why = Math.abs(ang / 90 - Math.round(ang / 90)) < 1e-6 && b.w !== 'продолжение' ? '' : b.w; } }
  if (ang != null) { const u = dir(ang); if (has('len')) return out(on(a, u, lock.len), { why });
    const t = Math.max(0, v[0] * u[0] + v[1] * u[1]); let b = null;
    for (const q of near) for (const m of [[1, 0], [0, 1], u]) { const k = u[0] * m[0] + u[1] * m[1]; if (Math.abs(k) < .05) continue; const s = ((q[0] - a[0]) * m[0] + (q[1] - a[1]) * m[1]) / k, d = Math.abs(s - t); if (s > .01 && d < tol && (!b || d < b.d - 1e-6)) b = { d, s, q }; }
    if (b) G.push(b.q); return out(on(a, u, b ? b.s : Math.max(rnd(t, step), step)), { why }); }
  if (has('len')) return out(on(a, dir(Math.round(ca)), lock.len));
  const x = line(c[0], 0), y = line(c[1], 1); if (x || y) { if (x) G.push(x.q); if (y) G.push(y.q); return out([x ? x.q[0] : rnd(c[0], step), y ? y.q[1] : rnd(c[1], step)]); }
  return out(on(a, dir(Math.round(ca)), Math.max(rnd(cd, step), step)));
}

/* Дуга от a до b. Стрела h: плюс — выгнута влево от хода a→b. lock: {r, h}. prev — направление предыдущей стороны для касания. */
function arc(o) {
  const { a, b, c, tol, lock = {}, prev = null, step = .1 } = o, ch = sub(b, a), L = len(ch), g = angOf(ch), u = dir(g), v = [-u[1], u[0]], w = sub(c, a), x = w[0] * u[0] + w[1] * u[1] - L / 2, y = w[0] * v[0] + w[1] * v[1], s = y < 0 ? -1 : 1;
  // окружность через a, b и курсор: y0 — центр на серединном перпендикуляре
  let h = s * L / 2, why = ''; const q = Math.abs(y); if (q > 1e-6) { const y0 = (x * x + q * q - L * L / 4) / (2 * q), r = Math.hypot(L / 2, y0); h = s * (y0 + r); }
  h = s * Math.max(.01, Math.min(Math.abs(h), 5 * L));
  if (lock.h != null) h = s * Math.max(.001, Math.abs(lock.h));
  else if (lock.r != null) { const r = Math.max(lock.r, L / 2), z = Math.sqrt(r * r - L * L / 4), A = r - z, B = r + z; h = s * (Math.abs(q - A) <= Math.abs(q - B) ? A : B); }
  else { const M = [[s * L / 2, 'полукруг']]; if (prev != null) { const d = n180(prev - g); if (Math.abs(d) > 1 && Math.abs(d) < 179) M.unshift([L / 2 * Math.tan(d / 2 / D), 'касательная']); }
    const m = M.find(z => Math.abs(z[0] - h) < tol); if (m) { h = m[0]; why = m[1]; } else h = s * Math.max(rnd(Math.abs(h), step / 2), step / 2); }
  const H = Math.abs(h), r = (H * H + L * L / 4) / (2 * H), sweep = 4 * Math.atan(2 * H / L), sg = Math.sign(h), m = on(a, u, L / 2), C = on(m, v, h - sg * r), a0 = Math.atan2(a[1] - C[1], a[0] - C[0]);
  const n = Math.max(3, Math.min(24, Math.ceil(sweep / (2 * Math.acos(Math.max(0, 1 - .05 / r)))))), P = [];
  for (let i = 1; i < n; i++) { const t = a0 - sg * sweep * i / n; P.push(fix([C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)])); }
  P.push(fix(b)); return { pts: P, r, h: H, sweep: sweep * D, long: r * sweep, why, top: on(m, v, h), n };
}

// прямоугольник по двум углам; w, h — стороны без знака, сторона по курсору
function rect(a, t, lock = {}) {
  const sx = t.dx < 0 ? -1 : 1, sy = t.dy < 0 ? -1 : 1, w = lock.w != null ? Math.abs(lock.w) : Math.abs(t.dx), h = lock.h != null ? Math.abs(lock.h) : Math.abs(t.dy);
  return { pts: [a, [a[0] + sx * w, a[1]], [a[0] + sx * w, a[1] + sy * h], [a[0], a[1] + sy * h]].map(fix), w, h };
}
// наклонный: сторона a–b и глубина в сторону курсора
function slanted(a, b, c, lock = {}, step = .1) {
  const g = angOf(sub(b, a)), v = dir(g + 90), w = sub(c, a), y = w[0] * v[0] + w[1] * v[1], s = y < 0 ? -1 : 1, h = lock.h != null ? Math.abs(lock.h) : Math.max(step, rnd(Math.abs(y), step));
  return { pts: [a, b, on(b, v, s * h), on(a, v, s * h)].map(fix), h };
}
// новая длина стороны i: соседние стороны сохраняют направление
function resize(r, i, L) {
  const n = r.length, q = r.map(p => p.slice()), a = r[i], b = r[(i + 1) % n], l = len(sub(b, a)), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], e = on(a, u, L); q[(i + 1) % n] = fix(e);
  if (n > 3) { const c = r[(i + 2) % n], d = r[(i + 3) % n], s = sub(c, b), t = sub(d, c), k = s[0] * t[1] - s[1] * t[0]; let p = [c[0] + e[0] - b[0], c[1] + e[1] - b[1]];
    if (Math.abs(k) > 1e-6 * len(s) * len(t)) { const z = ((d[0] - e[0]) * t[1] - (d[1] - e[1]) * t[0]) / k; if (z > 1e-6) p = on(e, s, z); } q[(i + 2) % n] = fix(p); }
  return q;
}
// перетаскивание вершины: выравнивание по соседям
function dragTo(c, P, N, others, tol, step = .1) {
  const G = [], p = [0, 1].map(i => { let b = null; for (const q of [P, N, ...others]) { const d = Math.abs(q[i] - c[i]); if (d < tol && (!b || d < b.d - 1e-9)) b = { d, q }; } if (b) G.push(b.q); return b ? b.q[i] : rnd(c[i], step); });
  return { p: fix(p), guides: G.map(q => [q, fix(p)]) };
}
const api = { track, arc, rect, slanted, resize, dragTo, between, angOf, n180, n360 };
if (typeof module !== 'undefined' && module.exports) module.exports = api; root.RZPen = api;
})(typeof self !== 'undefined' ? self : globalThis);
