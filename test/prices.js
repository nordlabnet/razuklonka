// Цены: шаблон читается обратно, разные записи чисел и единиц, ошибки объясняются, стоимость сверена вручную
const P=require('../src/prices.js'),S=require('../src/series.js'),fs=require('fs');let bad=0;const T=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'ОШИБКА',n,c?'':x)};
const E=async(n,f,re)=>{try{await f();T(n,false,'ошибки нет')}catch(e){T(n,re.test(e.message),e.message)}};
(async()=>{
const t=P.template(),rows=t[0].rows,csv=(r,s=';')=>new TextEncoder().encode(r.map(x=>x.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(s)).join('\r\n')).buffer;
T('в шаблоне все плиты',rows.length-1===S.LIST.reduce((a,s)=>a+Object.keys(s.plates).length,0));
const fill=(k,p,u,n)=>{const r=rows.find(r=>r[0]===k).slice();r[6]=p;r[7]=u;if(n!==undefined)r[8]=n;return r};
let r=await P.read('a.csv',csv([rows[0],fill('pen:A1','1 234,50','упаковка'),fill('pen:A2',1234.5,'м3'),fill('tn_xps:A','1.234,50 ₽','за 1 м²'),fill('tn_xps:D','1,234.50','шт.')]));
T('числа',['pen:A1','pen:A2','tn_xps:A','tn_xps:D'].every(k=>r.prices[k].price===1234.5),JSON.stringify(r));T('единицы',['упаковка','м³','м²','шт'].join()===['pen:A1','pen:A2','tn_xps:A','tn_xps:D'].map(k=>r.prices[k].unit).join(),JSON.stringify(r));T('упаковка из каталога',r.prices['pen:A1'].pack===20);
r=await P.read('a.csv',csv([rows[0],['zzz:A','','','','','',5,'шт',''],fill('pr:A',-5,'шт'),fill('pr:B','много','шт'),fill('pr:C',10,'вагон'),fill('pr:A4',10,'упаковка',''),fill('pr:B4',7,'шт'),fill('pr:B4',8,'шт'),rows.find(r=>r[0]==='ex:A')]));
T('плохие строки пропущены с объяснением',r.count===1&&r.prices['pr:B4'].price===8&&r.notes.length===6,JSON.stringify(r));
await E('нет столбцов',()=>P.read('a.csv',csv([['a','b'],[1,2]])),/Скачайте шаблон/);await E('старый XLS',()=>P.read('a.xls',new Uint8Array([0xD0,0xCF,1,1]).buffer),/старый формат/);await E('битый XLSX',()=>P.read('a.xlsx',new Uint8Array([0x50,0x4B,...Array(60).fill(1)]).buffer),/не файл XLSX/);
const w=new Uint8Array(Buffer.from('EAEEE420F1F2F0EEEAE83BD6E5EDE02C203F3BD6E5EDE020E7E00D0A70656E3A41313B3130303BF8F2','hex'));r=await P.read('a.csv',w.buffer);T('CSV из Excel в кодировке 1251',r.prices['pen:A1']?.price===100,JSON.stringify(r));
// стоимость руками: ПЕНОПЛЭКС, 41 плита A1 по 20 в пачке, цена за м³ 10 000: 60 шт × 1,185 × 0,585 × 0,02 × 10 000
const spec={A1:{mark:'A1',sheets:41,size:''},D:{mark:'D',sheets:3,size:''}},pr={'pen:A1':{price:10000,unit:'м³',pack:0},'pen:D':{price:150,unit:'шт',pack:0}};
let c=P.cost('pen',spec,pr,true);T('целыми упаковками',Math.abs(c.total-(60*1.185*.585*.02*10000+450))<1e-6,c.total);c=P.cost('pen',spec,pr,false);T('поштучно',Math.abs(c.total-(41*1.185*.585*.02*10000+450))<1e-6,c.total);
c=P.cost('pen',{A1:spec.A1},{'pen:A1':{price:2000,unit:'упаковка',pack:20}},true);T('за упаковку',c.total===6000);c=P.cost('pen',{A1:spec.A1},{'pen:A1':{price:100,unit:'м²',pack:0}},false);T('за м²',Math.abs(c.total-41*1.185*.585*100)<1e-6);
c=P.cost('pen',spec,{'pen:A1':pr['pen:A1']},true);T('без одной цены суммы нет',c.total===null&&c.missing.join()==='D');
T('порча хранилища отсеяна',Object.keys(P.valid({'pen:A1':{price:'x',unit:'шт'},'no:X':{price:1,unit:'шт'},'pen:D':{price:5,unit:'шт',pack:3}})).join()==='pen:D');
for(const f of process.argv.slice(2)){r=await P.read(f,new Uint8Array(fs.readFileSync(f)).buffer);T('файл '+f.split('/').pop(),r.count===+f.match(/_(\d+)\./)[1]&&!r.notes.length&&Object.values(r.prices).every(q=>q.price>0),JSON.stringify([r.count,r.notes]))}
console.log('ошибок',bad)})();
