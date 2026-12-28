const C=require('../src/cities.js'),{C:K,R}=require('./run.js');let bad=0;const T=(n,c,x='')=>{if(!c){bad++}console.log(c?'ok  ':'FAIL',n,x)};
T('городов',C.LIST.length===153&&new Set(C.LIST.map(c=>c.name)).size===153);
T('у каждого есть значение и n',C.LIST.every(c=>(c.map||c.book)&&c.n>0&&(c.map==null||c.map%5===0&&c.map>=20&&c.map<=150)&&(c.book==null||c.book>20&&c.book<160)));
const g=n=>C.find(n);T('Москва 80 по карте (пример НИИ ВОДГЕО)',g('Москва').map===80&&g('Москва').n===.71);
T('Самара 72,2 и n 0,71 (методика ТЕХНОНИКОЛЬ)',g('Самара').book===72.2&&g('Самара').n===.71);
T('Мурманск 24,4 и n 0,4 (пример ТЕХНОНИКОЛЬ)',g('Мурманск').book===24.4&&g('Мурманск').n===.4);
T('по умолчанию Москва, 91',C.of(K.DEFAULTS)?.name==='Москва'&&K.DEFAULTS.q20===91);T('большее из двух для всех городов',C.LIST.every(c=>c[C.pick(c,'max')]===Math.max(c.map||0,c.book||0)));T('изменено вручную',C.of({...K.DEFAULTS,q20:85})===null);
// Расчёт зависит только от q5 = 4^n·q20, поэтому хватает разных q5: крайние и 10 между ними
const all=[...new Set(C.LIST.flatMap(c=>['map','book'].map(s=>+(c[C.pick(c,s)]*4**c.n).toFixed(2))))].sort((a,b)=>a-b);let w=0;const N=11;
for(let i=0;i<=N;i++){const q5=all[Math.round(i*(all.length-1)/N)],r=K.calculate({contour:R(0,0,24,16),params:{q20:q5/4**.7,rainN:.7,maxThickness:400}}),v=r.variants[0];if(!v?.ok){w++;console.log('не найдено',q5)}}
T('кровля 24×16 решается от самого слабого до самого сильного дождя',!w,all[0]+'…'+all.at(-1));console.log('ошибок',bad);
