// Расчёт идёт в отдельном потоке, чтобы страница не подвисала
let last = null;
onmessage = e => {
  const m = e.data;
  if (m.type === 'calc') {
    try {
      const r = RZCore.calculate(m.input); last = r;
      const out = { ...r, variants: r.variants.map(v => { const { height, main, dia, check, ...o } = v, { path, turn, ...c } = check; return { ...o, check: c }; }) };
      postMessage({ type: 'done', id: m.id, res: out });
    } catch (x) { postMessage({ type: 'fail', id: m.id, text: String(x && x.message || x) }); }
  } else if (m.type === 'cmp') {
    let r; try { r = RZCore.compareOne(m.input, m.drains, m.series); } catch (x) { r = { series: m.series, errors: ['Расчёт прервался: ' + String(x && x.message || x)], conflicts: [], variants: [] }; }
    postMessage({ type: 'cmp', res: r });
  } else if (m.type === 'path') {
    const v = last && last.variants[m.k]; if (!v) return;
    const a = (last.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), q = v.check.path([m.p[0] * c + m.p[1] * s, -m.p[0] * s + m.p[1] * c]);
    if (q) q.pts = q.pts.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]);
    postMessage({ type: 'path', path: q, p: m.p });
  }
};
