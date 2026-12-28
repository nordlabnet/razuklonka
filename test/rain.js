const {C,R}=require('./run.js');let bad=0;const T=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)bad++};
const P=o=>({...C.DEFAULTS,...o});
// пример из методики ТЕХНОНИКОЛЬ: 12000 м² кровли, 800 м² стен, Самара 72,2, n 0,71, воронка 12 л/с -> 20 шт
let h=C.hydraulics([{id:'x',p:[0,0]}],[{area:12000}],P({q20:72.2,rainN:.71,qInner:12,wallArea:800}));T('пример Самара',Math.abs(h.Q/12-19.7)<.05&&Math.ceil(h.Q/12)===20,(h.Q/12).toFixed(2));
// вручную: 80*4^0,71=214,07; 120 м² -> 2,569 л/с
let r=C.calculate({contour:R(0,0,20,12),mode:'fixed',drains:[{p:[5,6]},{p:[15,6]}],params:{q20:80}}),v=r.variants[0];T('240 м², две воронки',v.ok&&Math.abs(v.cap.Q-240*80*Math.pow(4,.71)/1e4)<1e-6,v.cap.list.map(x=>x.Q.toFixed(2)).join());
r=C.calculate({contour:R(0,0,40,24),mode:'fixed',drains:[{p:[4,12]},{p:[36,12]}],params:{q20:80,maxThickness:900}});v=r.variants[0];T('заданные перегружены, не сдвинуты',!v.ok&&v.check.ok&&r.status.capacity==='failed'&&v.drains.length===2&&v.drains[0].p+''==='4,12',v.cap.issues.map(i=>i.text).join('; '));
r=C.calculate({contour:R(0,0,40,24),mode:'mixed',drains:[{p:[4,12]},{p:[36,12]}],params:{q20:80,maxThickness:900}});v=r.variants[0];T('с разрешением добавляет',v.ok&&v.drains.length>2&&v.drains[0].p+''==='4,12',v.drains.length+' '+v.cap.list.map(x=>x.Q.toFixed(1)).join());
for(const q20 of [80,130,300]){r=C.calculate({contour:R(0,0,24,16),params:{q20,maxThickness:400}});v=r.variants[0];T('автоподбор q20='+q20,v.ok,'воронок '+v.drains.length+', загрузка '+Math.max(...v.cap.list.map(x=>x.use)).toFixed(2)+' '+v.name)}
const z=R(6,0,12,16);r=C.calculate({contour:R(0,0,24,16),bans:{zones:[z]},params:{q20:200,maxThickness:400}});v=r.variants[0];T('перегруз и зона запрета',v.ok&&r.variants.every(v=>v.drains.every(d=>!C.util.inRing(d.p,z))),'воронок '+v.drains.length);
r=C.calculate({contour:R(0,0,20,12),mode:'fixed',drains:[{p:[10,6]}],params:{maxThickness:400}});T('одна воронка: замечание',r.variants[0].cap.issues.some(i=>i.code==='count'));
r=C.calculate({contour:R(0,0,20,12),mode:'fixed',drains:[{p:[10,6]},{p:[10.6,6]}],params:{maxThickness:400}});T('ближе 1 м',r.variants[0].cap.issues.some(i=>i.code==='near'));
r=C.calculate({contour:R(0,0,16,10),params:{q20:9000}});T('невыполнимо: объяснение',!r.variants[0]?.ok,JSON.stringify([r.notes,r.errors]));
console.log('ошибок',bad);
