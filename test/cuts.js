// Карты раскроя: детали внутри плиты, не пересекаются, пропил на месте, толщина и форма как на кровле, счёт сходится
const {C,R}=require('./run.js'),U=C.util;let bad=0;const E=(n,t)=>{if(bad++<20)console.log('ОШИБКА',n,t)};
const rot=(c,a)=>c.map(([x,y])=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]);
const L=[[0,0],[24,0],[24,10],[12,10],[12,22],[0,22]],T={'20x12':{contour:R(0,0,20,12)},'Г':{contour:L},'Г с шахтой':{contour:L,holes:[R(4,4,2,2)]},'косая':{contour:[[0,0],[18,2],[21,11],[9,15],[-2,9]]},'поворот':{contour:rot(R(0,0,20,12),.5)},'зазор 0':{contour:R(0,0,15,9),params:{gap:0}},'звезда':{contour:[[0,0],[18,-3],[26,5],[20,11],[24,19],[11,16],[6,22],[-3,12],[3,8]],holes:[[[10,6],[12,5],[13,8],[11,9]]]}};
for(const n in T)for(const v of C.calculate({...T[n],params:{maxThickness:400,...T[n].params}}).variants){const pl=C.CATALOG.plates,cut=v.pieces.filter(p=>!p.full);
 const by={};cut.forEach(p=>(by[p.sheet]=by[p.sheet]||[]).push(p));
 for(const id in by){const ps=by[id],m=pl[ps[0].mark],sh=[[R(0,0,m.run/1000,m.across/1000)]];const Q=ps.map(p=>{
   // независимый пересчёт: вершина на плите -> вершина на кровле, и толщина по месту
   const u=p.dir,w=[-u[1],u[0]];return p.poly.map(r=>r.map(q=>{const x=q[0]-p.origin[0],y=q[1]-p.origin[1],s=x*u[0]+y*u[1],t=x*w[0]+y*w[1],S=s-p.r0+p.at[0],Z=t-p.a0+p.at[1];if(p.mark!=='D'&&Math.abs(S-s)>1e-6)E(n,'толщина '+p.name);return[S,Z]}))});
  Q.forEach((q,i)=>{if(ps[i].mark!==ps[0].mark)E(n,'разные марки на плите '+id);if(U.areaPolys(U.diff([q],sh))>1e-5)E(n,`${ps[i].name} вылезла за плиту ${id}: ${U.areaPolys(U.diff([q],sh))}`);
   if(Math.abs(U.areaPolys([q])-ps[i].area)>1e-5)E(n,'площадь '+ps[i].name);
   for(let j=0;j<i;j++){const a=U.bbox(q),b=U.bbox(Q[j]),g=Math.max(a[0]-b[2],b[0]-a[2],a[1]-b[3],b[1]-a[3]);if(g<.005-2e-6)E(n,`пропил ${ps[i].name}/${ps[j].name} ${(g*1000).toFixed(2)} мм`)}});}
 const cs=v.cards.reduce((s,c)=>s+c.count,0),sh=Object.values(v.spec).reduce((s,x)=>s+x.sheets-x.full,0);if(cs!==sh||cs!==Object.keys(by).length)E(n,`карт ${cs}, плит ${sh}`);
 const A={},B={};cut.forEach(p=>A[p.name]=(A[p.name]||0)+1);v.cards.forEach(c=>c.parts.forEach(p=>B[p.name]=(B[p.name]||0)+c.count));for(const k in {...A,...B})if(A[k]!==B[k])E(n,`${k}: на плане ${A[k]}, в картах ${B[k]}`);
 // одинаковый номер = одинаковые размеры
 const dim={};cut.forEach(p=>{const k=[p.w,p.r1-p.r0,p.area*10].map(x=>Math.round(x*500)/500);if(p.mark!=='D')k.push(p.r0);const d=dim[p.name]=dim[p.name]||k;if(k.some((x,i)=>Math.abs(x-d[i])>.0121))E(n,p.name+' разные размеры '+k+' / '+d)});
 // карта = то, что лежит на плите
 v.cards.forEach(c=>c.sheets.forEach(id=>{const a=by[id].map(p=>p.name).sort()+'',b=c.parts.map(p=>p.name).sort()+'';if(a!==b||by[id].some(p=>p.card!==c.no))E(n,'карта '+c.no)}));
 console.log(n,'|',v.name,'| резаных',cut.length,'плит',cs,'карт',v.cards.length,'номеров',Object.keys(A).length,'уже 10 мм',cut.filter(p=>v.cards[p.card-1].parts.find(q=>q.name===p.name).thin<.01).length);}
console.log('ошибок',bad);process.exit(bad?1:0);
