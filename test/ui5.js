// раскрой на странице: вид, поиск, щелчок по плите, выгрузки
const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());
const p=await b.newPage({viewport:{width:1500,height:1000},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').slice(0,400)));await p.route(/googleapis|gstatic/,r=>r.abort());
await p.goto(process.argv[2]||require('./browser.js').page);const done=async()=>{await p.waitForTimeout(500);await p.waitForFunction(()=>document.querySelector('.verdict')&&!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:40000})};
await done();await p.click('[data-w=wedges]');for(let i=0;i<6;i++)await p.click('#z-in');await p.waitForTimeout(200);await p.screenshot({path:'/tmp/r1.png'});
const bb=await p.locator('#svg').boundingBox();let h='';for(let i=0;i<40&&!/Деталь/.test(h);i++){await p.mouse.click(bb.x+bb.width*(.2+.015*i),bb.y+bb.height*(.3+.01*i));h=await p.textContent('#hint')}console.log('щелчок:',h);
await p.click('[data-w=cuts]');console.log(await p.textContent('#cut-n'),'|',await p.locator('#cut-list svg').count());await p.screenshot({path:'/tmp/r2.png'});
await p.fill('#cut-q','');console.log(await p.textContent('#cut-n'));await p.screenshot({path:'/tmp/r3.png'});
await p.fill('#cut-q','j-3');console.log('j-3',await p.textContent('#cut-n'));await p.fill('#cut-q','');
for(const i of ['pdf','xlsx','dxf','json']){const[d]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#b-'+i)]);await d.saveAs('/tmp/r.'+i)}
await p.click('[data-t=drain]');console.log('после инструмента карты скрыты:',await p.locator('#cuts').isHidden());await p.click('[data-t=select]');await p.click('[data-w=cuts]');
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(300);console.log('ширина',await p.evaluate(()=>document.documentElement.scrollWidth));await p.locator('#stage').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/r4.png'});await b.close()})();
