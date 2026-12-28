const {C,R}=require('./run.js'),V=require('../src/verify.js');
const rect=R(0,0,20,12),D=[{p:[4,6]},{p:[16,6]}];let fail=0;
const T=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)fail++};
for(const scheme of ['envelope','diamond']){
 const v=C.calculate({contour:rect,mode:'fixed',drains:D,params:{scheme}}).variants[0];
 const q=(pieces,o={})=>V.verify({poly:[rect],drains:v.drains,pieces,gap:5,valleyMin:.6,maxThickness:210,plates:C.CATALOG.plates,...o});
 T(scheme+' исправная',q(v.pieces).ok);
 const w=v.pieces.findIndex(p=>p.mark==='B'&&p.full&&p.kind==='main'),d=v.pieces.findIndex(p=>p.mark==='D'&&p.full),t=(n,ps,o)=>{const r=q(ps,o);T(scheme+' '+n,!r.ok,r.issues.map(i=>i.text).join('; '))};
 t('убрана плита B',v.pieces.filter((_,i)=>i!==w)); t('убрана плита D',v.pieces.filter((_,i)=>i!==d));
 t('плита B заменена на A',v.pieces.map((p,i)=>i===w?{...p,mark:'A'}:p));
 t('клин развёрнут',v.pieces.map((p,i)=>i===w?{...p,dir:[-p.dir[0],-p.dir[1]],origin:[p.origin[0]+1.2*p.dir[0],p.origin[1]+1.2*p.dir[1]]}:p));
 t('плита сдвинута на 100 мм',v.pieces.map((p,i)=>i===w?{...p,origin:[p.origin[0]+.1,p.origin[1]],poly:p.poly.map(r=>r.map(a=>[a[0]+.1,a[1]]))}:p));
 t('воронка не в низине',v.pieces,{drains:[{id:'В1',p:[5.5,7]},v.drains[1]]});
}
let v=C.calculate({contour:rect,mode:'fixed',drains:D,params:{scheme:'diamond',diamondRatio:3.65}}).variants[0];
T('ендова 0,55 % при норме 0,6 % отклонена',v.check.issues.some(i=>i.code==='slope'),v.check.facts.minSlope.toFixed(3));
v=C.calculate({contour:rect,mode:'fixed',drains:D,params:{scheme:'diamond'}}).variants[0];
T('ромб без контруклона отклонён',!V.verify({poly:[rect],drains:v.drains,pieces:v.pieces.filter(p=>p.kind==='main'),gap:5,valleyMin:.6,maxThickness:210,plates:C.CATALOG.plates}).ok);
// контрольные высоты из задания
const g=C.thickness;T('A,B,D+A,D+B',[0,1.2,2.4,3.6,4.8].map(s=>+g(s,['A','B'],0).toFixed(6)).join()==='10,35,60,85,110');T('J,K',[0,.6,1.2].map(s=>g(s,['J','K'],0)).join()==='10,35,60');T('A на 600 = 22,5',g(.6,['A','B'],0)===22.5);
// сценарии
let r=C.calculate({contour:rect});T('1 авто: внутренние',r.variants[0].ok&&r.variants[0].drains.every(d=>d.kind==='inner'));
r=C.calculate({contour:rect,bans:{inner:true,facade:'edges',edges:[0]}});T('2 одна сторона: причина',r.notes.length>0&&r.variants[0].drains.every(d=>d.kind==='facade'&&Math.abs(d.p[1])<1e-6),r.notes[0]);
r=C.calculate({contour:rect,bans:{inner:true,facade:'edges',edges:[0]},params:{maxThickness:300}});T('2б одна сторона, 300 мм',r.variants[0].ok,r.variants[0].name);
r=C.calculate({contour:rect,mode:'fixed',drains:D});T('3 две заданные',r.variants.every(v=>v.drains.length===2&&v.drains[0].p+''==='4,6'&&v.drains[1].p+''==='16,6'));
r=C.calculate({contour:rect,mode:'mixed',drains:[D[0]]});T('4 одна закреплена',r.variants.every(v=>v.drains[0].p+''==='4,6'&&v.drains.length>=2));
const L=[[0,0],[24,0],[24,10],[12,10],[12,22],[0,22]],h=R(4,4,2,2),z=R(14,2,6,6);r=C.calculate({contour:L,holes:[h],bans:{zones:[z]}});T('5 Г-образная',r.variants[0].ok&&r.variants.every(v=>v.drains.every(d=>!C.util.inRing(d.p,z))&&v.pieces.every(p=>C.util.areaPolys(C.util.inter([p.poly],[[h]]))<1e-5)));
r=C.calculate({contour:rect,mode:'fixed',drains:D,bans:{zones:[R(3,5,2,2)]}});T('6 конфликт',r.status.input==='conflict'&&!r.variants[0].ok&&r.variants[0].drains[0].p+''==='4,6',r.conflicts[0].text);
r=C.calculate({contour:rect,bans:{inner:true}});T('7 мест нет',r.status.search==='impossible',r.errors[0]);
console.log('ошибок:',fail);
