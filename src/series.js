/* Справочник серий клиновидной изоляции. Геометрия плит из каталогов производителей, сверено 28.12.2026.
   Плита: run — длина вдоль уклона, across — поперёк, t0 и t1 — тонкий и толстый край, мм; pack — штук в упаковке, если производитель это указал.
   main и counter — порядок плит от низкого места вверх, filler — плоская плита под клин; её толщина равна подъёму всего набора.
   Если у производителя одна буква стоит на плитах с разным уклоном, ключ различает их: A4 — плита A с уклоном 4,2 %. */
(function (root) {
'use strict';
const LIST = [];
const wedge = (run, across, t0, t1, slope, pack, code) => ({ run, across, t0, t1, slope, pack: pack || 0, code: code || '' });
const flat = (run, across, t, pack, code) => ({ run, across, t0: t, t1: t, slope: 0, pack: pack || 0, code: code || '' });
function add(s) {
  for (const k in s.plates) { const p = s.plates[k]; p.name = p.name || k; p.role = !p.slope ? 'Плоский добор' : (s.counter || []).includes(k) ? 'Контруклон' : 'Основной уклон'; }
  s.checked = '2026-12-28'; s.title = `${s.brand} ${s.series}`; LIST.push(s);
}
const TN = 'https://www.tn.ru/catalogue/', WOOL = 'Каменная вата';

add({ id: 'tn_xps', brand: 'ТЕХНОНИКОЛЬ', series: 'CARBON PROF SLOPE', material: 'XPS', url: TN + 'ekstruzionnyy-penopolistirol/tehnonikol_carbon_prof_slope/',
  plates: { A: wedge(1200, 600, 10, 35, 2.1, 0, '062545'), B: wedge(1200, 600, 35, 60, 2.1, 0, '062543'), J: wedge(600, 1200, 10, 35, 4.2, 0, '062544'), K: wedge(600, 1200, 35, 60, 4.2, 0, '062546'), D: flat(1180, 580, 50, 8, '582406') },
  main: ['A', 'B'], counter: ['J', 'K'], filler: { main: 'D', counter: 'D' } });

for (const [id, n, u] of [['tn_cx', 'СХ/СХ', 'skh-skh'], ['tn_cxm', 'СХМ/СХМ', 'skhm-skhm']]) add({ id, brand: 'ТЕХНОНИКОЛЬ', series: 'LOGICPIR SLOPE ' + n, material: 'PIR', url: `${TN}teploizolyatsionnye-plity-pir/plity-teploizolyatsionnye-logicpir-${u}-slope/`,
  plates: { A: wedge(1200, 600, 10, 30, 1.7), B: wedge(1200, 600, 30, 50, 1.7), J: wedge(1200, 600, 10, 50, 3.4), K: wedge(1200, 600, 50, 90, 3.4), C40: { ...flat(1200, 600, 40), name: 'C 40 мм' }, C80: { ...flat(1200, 600, 80), name: 'C 80 мм' } },
  main: ['A', 'B'], counter: ['J', 'K'], filler: { main: 'C40', counter: 'C80' } });

const wool21 = () => ({ A: wedge(1200, 600, 30, 55, 2.1), B: wedge(1200, 600, 55, 80, 2.1), A4: { ...wedge(600, 1200, 15, 40, 4.2), name: 'A 4,2 %' }, B4: { ...wedge(600, 1200, 40, 65, 4.2), name: 'B 4,2 %' }, C: flat(1200, 600, 50) });
const wool = { material: WOOL, main: ['A', 'B'], counter: ['A4', 'B4'], filler: { main: 'C', counter: 'C' } };
add({ id: 'pr', brand: 'ТЕХНОНИКОЛЬ', series: 'ТЕХНОРУФ Н ПРОФ КЛИН', url: TN + 'kamennaya-vata-tekhnonikol/tehnoruf_klin_1_7/', plates: wool21(), ...wool });
add({ id: 'ex', brand: 'ТЕХНОНИКОЛЬ', series: 'ТЕХНОРУФ В ЭКСТРА КЛИН', url: TN + 'kamennaya-vata-tekhnonikol/tekhnoruf-v-ekstra-klin-1-7/', plates: wool21(), ...wool });

add({ id: 'pen', brand: 'ПЕНОПЛЭКС', series: 'УКЛОН', material: 'XPS', url: 'https://www.penoplex.ru/katalog/penopleks-uklon/',
  plates: { A1: wedge(1185, 585, 10, 30, 1.7, 20), A2: wedge(1185, 585, 30, 50, 1.7, 10), B1: wedge(585, 1185, 10, 30, 3.4, 20), B2: wedge(585, 1185, 30, 50, 3.4, 10), D: flat(1185, 585, 40) },
  main: ['A1', 'A2'], counter: ['B1', 'B2'], filler: { main: 'D', counter: 'D' } });

// контруклон лежит сверху, под мембраной, поэтому взяты J и K для верхнего слоя: 20–40 и 40–60 мм
add({ id: 'pirro', brand: 'PirroGroup', series: 'PirroSlope', material: 'PIR', url: 'https://pirrogroup.ru/resheniya/klinovidnye-pir-plity-pirroslope.html',
  plates: { A: wedge(600, 1200, 10, 20, 1.7, 16), B: wedge(600, 1200, 20, 30, 1.7, 10), C: wedge(600, 1200, 30, 40, 1.7, 8), D: wedge(600, 1200, 40, 50, 1.7, 8), J: wedge(600, 1200, 20, 40, 3.4, 12), K: wedge(600, 1200, 40, 60, 3.4, 6), Q: flat(1200, 600, 40, 7) },
  main: ['A', 'B', 'C', 'D'], counter: ['J', 'K'], filler: { main: 'Q', counter: 'Q' } });

for (const [id, n] of [['hot', 'Руф Н Клин'], ['hotpro', 'Руф Н ПРО Клин']]) {
  add({ id, brand: 'ХотРок', series: n + ' 2,1 %', url: 'https://razuklonka.ru/', plates: wool21(), ...wool });
  add({ id: id + '17', brand: 'ХотРок', series: n + ' 1,7 %', url: 'https://razuklonka.ru/', material: WOOL, plates: { A: wedge(1200, 600, 30, 50, 1.7), B: wedge(1200, 600, 50, 70, 1.7), C: flat(1200, 600, 40) },
    main: ['A', 'B'], counter: null, filler: { main: 'C' } }); // контруклон 3,4 % в каталоге не найден
}
add({ id: 'iso', brand: 'ISOROC', series: 'КЛИН', url: 'https://www.isoroc.ru/produkciya/stroitelnaya-izolyaciya/klinovidnaya-teploizolyaciya-isoroc-klin',
  plates: { A: wedge(1000, 600, 25, 50, 2.5), B: wedge(1000, 600, 50, 75, 2.5), A4: { ...wedge(600, 1000, 25, 50, 4.2), name: 'A 4,2 %' }, B4: { ...wedge(600, 1000, 50, 75, 4.2), name: 'B 4,2 %' }, C: flat(1000, 600, 50) }, ...wool });

const BY = Object.fromEntries(LIST.map(s => [s.id, s]));
const size = p => `${Math.max(p.run, p.across)}×${Math.min(p.run, p.across)}×${p.slope ? p.t0 + '–' + p.t1 : p.t0}`;
const api = { LIST, BY, of: id => BY[id], size, isWool: s => s.material === WOOL };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RZSeries = api;
})(typeof self !== 'undefined' ? self : globalThis);
