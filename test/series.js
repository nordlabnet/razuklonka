// Все серии: справочник непротиворечив, раскладка проходит независимую проверку, порча плит ловится, карты раскроя сходятся
const S=require('../src/series.js'),V=require('../src/verify.js'),{C,R}=require('./run.js'),U=C.util;let bad=0;const T=(n,c,x='')=>{if(!c){bad++;console.log('ОШИБКА',n,x)}};
for(const s of S.LIST){const p=s.plates;
 for(const [kind,seq] of [['main',s.main],['counter',s.counter]]){if(!seq)continue;const d=p[seq[0]].t1-p[seq[0]].t0;
  seq.forEach((m,i)=>{T(s.id+' '+m+' стык толщин',i===0||p[m].t0===p[seq[i-1]].t1);T(s.id+' '+m+' размеры набора',p[m].t1-p[m].t0===d&&p[m].run===p[seq[0]].run);T(s.id+' '+m+' уклон',Math.abs(d/p[m].run*100-p[m].slope)<.07,d/p[m].run*100)});
  T(s.id+' добор '+kind,p[s.filler[kind]].t0===d*seq.length&&!p[s.filler[kind]].slope)}}
const G=[[0,0],[24,0],[24,10],[12,10],[12,22],[0,22]],star=[[0,0],[18,-3],[26,5],[20,11],[24,19],[11,16],[6,22],[-3,12],[3,8]];
const roofs={'20x12':{contour:R(0,0,20,12)},'Г шахта':{contour:G,holes:[R(4,4,2,2)]},'звезда':{contour:star,holes:[[[10,6],[12,5],[13,8],[11,9]]]},'ромбы':{contour:R(0,0,20,12),mode:'fixed',drains:[{p:[4,6]},{p:[16,6]}],params:{scheme:'diamond'}},'фасад':{contour:R(0,0,16,10),bans:{inner:true,facade:'all'}}};
const only=process.argv.slice(2);for(const s of S.LIST){if(only.length&&!only.includes(s.id))continue;const row=[];for(const n in roofs){if(n==='ромбы'&&!s.counter)continue;for(const gap of [0,5]){const r=C.calculate({...roofs[n],params:{maxThickness:400,...roofs[n].params,series:s.id,gap}}),v=r.variants[0];
  T(`${s.id} ${n} зазор ${gap}`,v&&v.ok,JSON.stringify([r.errors,r.notes,v&&v.check.issues.map(i=>i.text),v&&v.cap.issues.map(i=>i.text)]));if(!v)continue;if(gap)row.push(`${n}: ${v.sheets} шт, ${v.buyVol.toFixed(1)} м³, ${Math.round(v.maxH)} мм, ${v.check.facts.minSlope.toFixed(2)} %`);
  T(`${s.id} ${n} чужие плиты`,v.pieces.every(p=>s.plates[p.mark]));
  for(const w of r.variants){const cs=w.cards.reduce((a,c)=>a+c.count,0),sh=Object.values(w.spec).reduce((a,x)=>a+x.sheets-x.full,0);T(`${s.id} ${n} карты`,cs===sh);
   const by={};w.pieces.filter(p=>!p.full).forEach(p=>(by[p.sheet]=by[p.sheet]||[]).push(p));for(const id in by){const m=s.plates[by[id][0].mark],box=[[R(0,0,m.run/1000,m.across/1000)]],Q=by[id].map(p=>{const u=p.dir,q=[-u[1],u[0]];return p.poly.map(r=>r.map(a=>{const x=a[0]-p.origin[0],y=a[1]-p.origin[1];return[x*u[0]+y*u[1]-p.r0+p.at[0],x*q[0]+y*q[1]-p.a0+p.at[1]]}))});Q.forEach((q,i)=>{T(`${s.id} ${n} деталь за плитой`,U.areaPolys(U.diff([q],box))<1e-5);for(let j=0;j<i;j++)T(`${s.id} ${n} детали внахлёст`,U.areaPolys(U.inter([q],[Q[j]]))<1e-6)})}
   // толщина ядра совпадает с толщиной, собранной по плитам
   T(`${s.id} ${n} толщина`,Math.abs(w.maxH-w.check.facts.maxThickness)<12,w.maxH+' / '+w.check.facts.maxThickness)}
  if(gap&&n==='20x12'){const q=ps=>V.verify({poly:[roofs[n].contour],drains:v.drains,pieces:ps,gap,valleyMin:.6,maxThickness:400,plates:s.plates}),i=v.pieces.findIndex(p=>p.full&&p.kind==='main'&&p.mark===s.main[1]);
   T(s.id+' убрана плита',!q(v.pieces.filter((_,k)=>k!==i)).ok);T(s.id+' чужая плита',!q(v.pieces.map((p,k)=>k===i?{...p,mark:s.main[0]}:p)).ok);const L=s.plates[s.main[1]].run/1000;T(s.id+' развёрнут клин',!q(v.pieces.map((p,k)=>k===i?{...p,dir:p.dir.map(x=>-x),origin:p.origin.map((x,e)=>x+L*p.dir[e])}:p)).ok);
   const f=v.pieces.findIndex(p=>p.flat&&p.full);if(f>=0)T(s.id+' убран добор',!q(v.pieces.filter((_,k)=>k!==f)).ok)}}}
 console.log(s.title.padEnd(42),row.join(' | '))}
T('нет контруклона: объяснение',/нет плит контруклона/.test(C.calculate({contour:R(0,0,20,12),params:{series:'hot17',scheme:'diamond'}}).errors[0]));T('неизвестная серия',C.calculate({contour:R(0,0,20,12),params:{series:'x'}}).errors.length===1);
console.log('ошибок',bad);
