const C=require('../src/core.js');
const R=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const show=(n,r)=>{console.log('\n##',n,'|',JSON.stringify(r.status),r.time+'ms','ang',r.angle);r.errors.concat(r.conflicts.map(c=>'КОНФЛИКТ '+c.text),r.notes).forEach(e=>console.log('  !',e));
 r.variants.forEach(v=>console.log('  ',v.name,v.ok?'OK':'BAD','drains',v.drains.map(d=>d.id+'('+d.p.map(x=>x.toFixed(2))+(d.fixed?'*':'')+')').join(' '),'pcs',v.pieces.length,'sheets',v.sheets,'vol',v.volume.toFixed(1),'buy',v.buyVol.toFixed(1),'h',v.maxH.toFixed(0),'slope',v.check.facts.minSlope?.toFixed(2),'pond',v.check.facts.pond.toFixed(1),v.check.issues.map(i=>i.text).join('; ')))};
module.exports={C,R,show};
if(require.main===module){
const rect=R(0,0,20,12);
show('auto rect',C.calculate({contour:rect}));
show('one facade side',C.calculate({contour:rect,bans:{inner:true,facade:'edges',edges:[0]}}));
show('fixed two',C.calculate({contour:rect,mode:'fixed',drains:[{p:[4,6]},{p:[16,6]}]}));
show('mixed one',C.calculate({contour:rect,mode:'mixed',drains:[{p:[4,6]}]}));
const L=[[0,0],[24,0],[24,10],[12,10],[12,22],[0,22]];
show('L hole zone',C.calculate({contour:L,holes:[R(4,4,2,2)],bans:{zones:[R(14,2,6,6)]}}));
show('fixed in ban',C.calculate({contour:rect,mode:'fixed',drains:[{p:[4,6]},{p:[16,6]}],bans:{zones:[R(3,5,2,2)]}}));
show('nothing',C.calculate({contour:rect,bans:{inner:true}}));
show('odd',C.calculate({contour:[[0,0],[18,-3],[26,5],[20,11],[24,19],[11,16],[6,22],[-3,12],[3,8]],holes:[[[10,6],[12,5],[13,8],[11,9]]]}));
show('rot',C.calculate({contour:rect.map(([x,y])=>[x*Math.cos(.5)-y*Math.sin(.5),x*Math.sin(.5)+y*Math.cos(.5)])}));
const k={contour:[[0,0],[0,13.2414],[22,13.2414],[22,5.2414],[13,5.2414],[13,-2.7586],[0,-2.7586]].reverse(),mode:'fixed',drains:[[0.3,12.941],[21.7,12.941],[0.3,-2.459],[12.7,-2.459]].map(p=>({p})),params:{diamondRatio:4,valleyMin:.5,scheme:'diamond',minDrains:2}};
const r=C.calculate(k);show('klin.py L',r);const v=r.variants[0];const a={};v.pieces.forEach(p=>{const q=p.kind+p.mark;a[q]=(a[q]||0)+p.area});console.log(a,'klin: A151.45 B124.97 D298.38 | J28.7 K18.45 D12.11');
}
