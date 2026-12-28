const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());
const p=await b.newPage({viewport:{width:1360,height:860},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').slice(0,300)));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text()));
await p.route(/googleapis|gstatic/,r=>r.abort());
await p.goto(require('./browser.js').page);const done=()=>p.waitForFunction(()=>document.querySelector('.verdict')&&!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:30000});
await done();await p.screenshot({path:'/tmp/s1.png'});await p.click('[data-w=wedges]');await p.screenshot({path:'/tmp/s2.png'});
for(const i of ['pdf','dxf','xlsx','json']){const[d]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.click('#b-'+i)]).catch(e=>[null]);if(d)await d.saveAs('/tmp/out.'+i);console.log(i,!!d,await p.textContent('#hint'))}
// рисование своей кровли с вводом длины
await p.click('[data-t=contour]');const bb=await p.locator('#svg').boundingBox();const c=async(x,y)=>p.mouse.click(bb.x+bb.width*x,bb.y+bb.height*y);
await c(.2,.8);await p.mouse.move(bb.x+bb.width*.6,bb.y+bb.height*.8);await p.keyboard.type('14.5');await p.keyboard.press('Enter');await c(.75,.4);await c(.5,.15);await c(.42,.5);await c(.15,.35);await p.keyboard.press('Enter');
await p.waitForTimeout(400);await done();console.log('своя кровля:',await p.textContent('#result'));
// зона запрета и воронка в ней
await p.click('[data-t=zone]');await c(.4,.6);await c(.55,.6);await c(.55,.75);await c(.4,.75);await p.keyboard.press('Enter');
await p.click('[data-t=drain]');await c(.47,.68);await p.waitForTimeout(500);await done();console.log(await p.textContent('#result li'));await p.screenshot({path:'/tmp/s3.png'});
await p.click('#allow-add');await p.waitForTimeout(500);await done();
await p.setInputFiles('#file','/tmp/out.dxf').catch(()=>{});await p.waitForTimeout(600);await done();console.log('dxf назад:',await p.textContent('.verdict'),await p.textContent('#hint'));
await p.check('#ban-inner');await p.waitForTimeout(500);await done();console.log(await p.textContent('#result'));
await p.selectOption('#ban-facade','edges');await p.click('[data-t=sides]');
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(300);console.log('ширина',await p.evaluate(()=>document.documentElement.scrollWidth));await p.screenshot({path:'/tmp/s4.png'});
await b.close()})();
