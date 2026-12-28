// случайные кровли: сколько принято проверкой, какие отказы, время
const {C,R}=require('./run.js');let seed=+process.argv[3]||7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
const n=+process.argv[2]||60;let ok=0,t=[],bad=[],kinds={};
for(let i=0;i<n;i++){const k=3+Math.floor(rnd()*12),A=8+rnd()*14,B=6+rnd()*12;let a=[...Array(k)].map(()=>rnd()*2*Math.PI).sort((x,y)=>x-y);
 let c;if(i%4===0){const w=8+rnd()*20,h=8+rnd()*14,x=2+rnd()*(w-5),y=2+rnd()*(h-5);c=[[0,0],[w,0],[w,y],[x,y],[x,h],[0,h]]}
 else if(i%4===1){const w=12+rnd()*18,h=9+rnd()*10,p=3+rnd()*2,q=w-3-rnd()*2,y=3+rnd()*(h-5);c=[[0,0],[w,0],[w,h],[q,h],[q,y],[p,y],[p,h],[0,h]]}
 else c=a.map(t=>{const r=.45+.55*rnd();return[Math.round(A*r*Math.cos(t)*100)/100,Math.round(B*r*Math.sin(t)*100)/100]});
 if(C.util.areaRing(c)<30||C.util.selfIntersects(c)){i--;continue}
 const holes=[];if(rnd()<.4){const b=C.util.bbox([c]);for(let z=0;z<20;z++){const x=b[0]+rnd()*(b[2]-b[0]),y=b[1]+rnd()*(b[3]-b[1]),h=R(x,y,1.2,1.2);if(h.every(p=>C.util.inRing(p,c)&&C.util.edgesOf([c]).every(e=>C.util.segDist(p,e.a,e.b)>.3))&&Math.abs(C.util.areaPolys(C.util.inter([[h]],[[c]]))-1.44)<1e-3){holes.push(h);break}}}
 const inp={contour:c,holes,params:process.argv[4]?{series:process.argv[4],maxThickness:400}:{}};let r;try{r=C.calculate(inp)}catch(e){bad.push([i,'EXC '+e.stack.slice(0,200)]);continue}
 t.push(r.time||0);const v=r.variants[0];if(v&&v.check.ok){ok++;kinds[v.name]=(kinds[v.name]||0)+1}else bad.push([i,r.status.search,r.errors.join(),v?.name,v?.check.issues.map(x=>x.text+' @'+(x.p||[]).map(q=>q.toFixed(2))).join('; '),JSON.stringify(inp)]);
}
t.sort((a,b)=>a-b);console.log('ok',ok,'/',n,kinds,'median',t[t.length>>1],'p95',t[Math.floor(t.length*.95)]);bad.forEach(b=>console.log(b.join(' | ')));
