/* Цены: шаблон, чтение XLSX и CSV, стоимость ведомости. Файл читается в браузере и никуда не отправляется. */
(function (root) {
'use strict';
const SER = root.RZSeries || (typeof require === 'function' ? require('./series.js') : null);
const HEAD = ['Код строки', 'Производитель', 'Серия', 'Плита', 'Размер, мм', 'Назначение', 'Цена, ₽', 'Цена за', 'Штук в упаковке'];
const UNITS = ['шт', 'упаковка', 'м³', 'м²'];
const KEYS = new Set(SER.LIST.flatMap(s => Object.keys(s.plates).map(m => s.id + ':' + m)));
const plate = key => { const [id, m] = key.split(':'); return SER.BY[id].plates[m]; };

// ---------- шаблон: пустой или с уже загруженными ценами ----------
function template(prices) {
  const rows = SER.LIST.flatMap(s => Object.entries(s.plates).map(([m, p]) => { const q = prices && prices[s.id + ':' + m]; return [s.id + ':' + m, s.brand, s.series, p.name, SER.size(p), p.role, q ? q.price : '', q ? q.unit : 'шт', (q ? q.pack : p.pack) || '']; }));
  return [{ name: 'Цены', cols: [15, 17, 30, 10, 18, 17, 12, 12, 13], rows: [HEAD, ...rows], list: { ref: `H2:H${rows.length + 1}`, of: UNITS } },
    { name: 'Как заполнить', cols: [100], rows: [['Как заполнить'], ['Впишите цену в столбец «Цена, ₽» и выберите, за что она: шт, упаковка, м³ или м². Строки без цены оставьте пустыми.'], ['Все цены берите одинаково: либо все с НДС, либо все без НДС. Доставку и скидки учитывайте тоже одинаково.'], ['Цена за упаковку считается, только если заполнен столбец «Штук в упаковке». Числа, которые там уже стоят, взяты из каталогов, при заказе проверьте их.'], ['Столбец «Код строки» не меняйте, по нему страница узнаёт плиту. Строки можно переставлять и удалять.'], ['Чтобы сравнение вышло в рублях, у серии нужны цены на все плиты, которые попали в раскладку.'], ['Файл читается на вашем компьютере и никуда не отправляется.']] }];
}

// ---------- чтение ----------
const unesc = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (m, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()] ?? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1))));
const MAX = 4e7;
async function inflate(b) {
  if (typeof DecompressionStream === 'undefined') throw Error('браузер устарел и не читает XLSX, сохраните таблицу как CSV');
  const r = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) { r.cancel(); throw Error('таблица слишком большая'); } out.push(value); }
  const a = new Uint8Array(n); let o = 0; for (const x of out) { a.set(x, o); o += x.length; } return a;
}
async function unzip(u8) { // {имя: () => текст}
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; const stop = Math.max(0, e - 65535);
  while (e >= stop && d.getUint32(e, true) !== 0x06054b50) e--; if (e < stop || e < 0) throw Error('это не файл XLSX');
  const files = {}; let p = d.getUint32(e + 16, true);
  for (let i = d.getUint16(e + 10, true); i > 0; i--) { if (d.getUint32(p, true) !== 0x02014b50) throw Error('файл XLSX повреждён');
    const how = d.getUint16(p + 10, true), len = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), off = d.getUint32(p + 42, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    files[name.replace(/^\//, '')] = async () => { const s = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true), b = u8.subarray(s, s + len); if (how !== 0 && how !== 8) throw Error('неизвестное сжатие в файле'); return new TextDecoder().decode(how ? await inflate(b) : b); };
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); }
  return files;
}
const tags = (xml, t) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${t}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${t}>)`, 'g'))].map(m => ({ a: m[1] || '', x: m[2] || '' }));
const attr = (a, n) => { const m = a.match(new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`)); return m ? unesc(m[1] ?? m[2]) : ''; };
const texts = x => tags(x.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't').map(t => unesc(t.x)).join('');
async function readXLSX(u8) { // [[[ячейки]]] по листам
  const F = await unzip(u8), wb = F['xl/workbook.xml']; if (!wb) throw Error('в файле нет таблицы Excel');
  const shared = F['xl/sharedStrings.xml'] ? tags(await F['xl/sharedStrings.xml'](), 'si').map(s => texts(s.x)) : [], out = [];
  for (const n of Object.keys(F).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))) {
    const rows = []; for (const r of tags(await F[n](), 'row')) { const row = []; let at = 0; for (const c of tags(r.x, 'c')) { const ref = attr(c.a, 'r').match(/^[A-Z]+/); if (ref) at = [...ref[0]].reduce((s, h) => s * 26 + h.charCodeAt(0) - 64, 0) - 1; if (at > 500) break;
      const t = attr(c.a, 't'), v = (tags(c.x, 'v')[0] || {}).x; row[at++] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? texts(c.x) : t === 'e' || v == null ? '' : t === 'str' ? unesc(v) : t === 'b' ? '' : +v; } rows[(+attr(r.a, 'r') || rows.length + 1) - 1] = row; if (rows.length > 1e5) throw Error('в таблице слишком много строк'); }
    out.push(Array.from(rows, r => r || [])); }
  return out;
}
function readCSV(u8) {
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { t = new TextDecoder('windows-1251').decode(u8); }
  t = t.replace(/^\uFEFF/, ''); const first = t.split(/\r?\n/)[0], sep = [';', '\t', ','].reduce((a, c) => first.split(c).length > first.split(a).length ? c : a), rows = [[]]; let q = false, cell = '';
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c; }
  rows.at(-1).push(cell); return [rows];
}
const num = v => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[\s\u00A0\u202F₽]|руб\.?|р\./gi, ''); if (!s) return null; const t = /,\d{3}(,|\.)/.test(s) ? s.replace(/,/g, '') : s.replace(/\.(?=\d{3}(\.|,))/g, '').replace(',', '.'); return /^-?\d*\.?\d+$/.test(t) ? +t : NaN; };
const unit = v => { const s = String(v ?? '').toLowerCase().replace(/[\s.]/g, '').replace(/^за/, '').replace(/^1(?=\D)/, ''); return !s || /^(шт|штук|плит)/.test(s) ? 'шт' : /^(уп|пач)/.test(s) ? 'упаковка' : /^(м3|м³|m3|m³|куб)/.test(s) ? 'м³' : /^(м2|м²|m2|m²|кв)/.test(s) ? 'м²' : null; };

/* Таблица → { prices: {'pen:A1': {price, unit, pack}}, notes: [замечания], count } */
function parse(sheets) {
  const norm = v => String(v ?? '').toLowerCase().replace(/[^а-яёa-z]/g, ''); let rows = null, h = -1, col;
  for (const S of sheets) { h = S.findIndex(r => { const n = Array.from(r, norm); return n.includes('кодстроки') && n.some(x => /^цена(руб)?$/.test(x)); }); if (h >= 0) { rows = S; const n = Array.from(S[h], norm); col = { key: n.indexOf('кодстроки'), price: n.findIndex(x => /^цена(руб)?$/.test(x)), unit: n.indexOf('ценаза'), pack: n.indexOf('штуквупаковке') }; break; } }
  if (!rows) throw Error('нет столбцов «Код строки» и «Цена, ₽». Скачайте шаблон и впишите цены в него');
  const prices = {}, notes = []; let empty = 0;
  rows.slice(h + 1).forEach((r, i) => { const at = `строка ${h + 2 + i}`, key = String(r[col.key] ?? '').trim(), p = num(r[col.price]); if (!key && p == null) return;
    if (p == null) { empty++; return; } if (!KEYS.has(key)) { notes.push(`${at}: код «${key.slice(0, 30)}» не найден, цена пропущена`); return; }
    if (!(p > 0) || p > 1e8) { notes.push(`${at}, ${key}: цена не читается, пропущена`); return; }
    const u = unit(col.unit < 0 ? '' : r[col.unit]), k = num(col.pack < 0 ? '' : r[col.pack]), pack = k > 0 && Number.isInteger(k) ? k : 0;
    if (!u) { notes.push(`${at}, ${key}: непонятно, за что цена («${String(r[col.unit]).slice(0, 20)}»), пропущена`); return; }
    if (k != null && !pack) notes.push(`${at}, ${key}: число штук в упаковке не читается`);
    if (u === 'упаковка' && !pack) { notes.push(`${at}, ${key}: цена за упаковку, но не указано, сколько в ней штук, пропущена`); return; }
    if (prices[key]) notes.push(`${at}, ${key}: плита встречается второй раз, взята последняя цена`);
    prices[key] = { price: p, unit: u, pack }; });
  return { prices, notes, empty, count: Object.keys(prices).length };
}
async function read(name, buf) {
  const u8 = new Uint8Array(buf); if (u8.length > 1e7) throw Error('файл больше 10 МБ');
  if (u8[0] === 0xD0 && u8[1] === 0xCF) throw Error('это старый формат XLS, сохраните таблицу как XLSX');
  return parse(u8[0] === 0x50 && u8[1] === 0x4B ? await readXLSX(u8) : readCSV(u8));
}
const valid = o => { const r = {}; if (o && typeof o === 'object') for (const k in o) { const q = o[k]; if (KEYS.has(k) && q && q.price > 0 && UNITS.includes(q.unit)) r[k] = { price: +q.price, unit: q.unit, pack: q.pack > 0 ? Math.round(q.pack) : 0 }; } return r; };

// ---------- стоимость ----------
/* whole — покупать целыми упаковками там, где известно число штук. Возвращает строки, сумму и плиты без цены. */
function cost(series, spec, prices, whole) {
  const lines = [], missing = []; let total = 0;
  for (const s of Object.values(spec)) { const key = series + ':' + s.mark, q = prices[key], p = plate(key), pack = q && q.pack || p.pack, buy = whole && pack ? Math.ceil(s.sheets / pack) * pack : s.sheets, area = p.run * p.across / 1e6, one = !q ? null : q.unit === 'шт' ? q.price : q.unit === 'упаковка' ? q.price / q.pack : q.unit === 'м²' ? q.price * area : q.price * area * (p.t0 + p.t1) / 2000;
    if (one == null) missing.push(p.name); else total += one * buy; lines.push({ mark: s.mark, name: p.name, size: s.size, sheets: s.sheets, pack, packs: whole && pack ? buy / pack : null, buy, price: q ? q.price : null, unit: q ? q.unit : '', sum: one == null ? null : one * buy }); }
  return { lines, missing, total: missing.length ? null : total, known: lines.length - missing.length };
}
const api = { HEAD, UNITS, template, read, parse, readXLSX, readCSV, num, unit, valid, cost };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RZPrices = api;
})(typeof self !== 'undefined' ? self : globalThis);
