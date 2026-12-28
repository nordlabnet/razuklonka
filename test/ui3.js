const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());
const p=await b.newPage({viewport:{width:1360,height:1000},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').slice(0,600)));await p.route(/googleapis|gstatic/,r=>r.abort());
await p.goto(require('./browser.js').page);const done=async()=>{await p.waitForTimeout(500);await p.waitForFunction(()=>document.querySelector('.verdict')&&!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:30000})};
const set=async(id,v)=>{await p.fill(id,String(v));await p.press(id,'Tab');await done()};const cnt=()=>p.evaluate(()=>st.drains.length).catch(()=>null);
await done();const n=async t=>console.log(t,(await p.textContent('.verdict')),'|',(await p.textContent('#result')).slice(0,260));
await n('Москва:');await set('#p-q20',250);await n('q20 250, авто:');
await p.selectOption('#p-region','5');await done();console.log('n',await p.inputValue('#p-rainN'));await p.selectOption('#p-funnel','12');await done();console.log('q',await p.inputValue('#p-qInner'));await n('ЭКО:');
await set('#p-q20',80);await p.selectOption('#p-funnel','8');await done();
await p.click('[data-t=drain]');const bb=await p.locator('#svg').boundingBox();for(const[x,y]of[[.4,.6],[.6,.6]]){await p.mouse.click(bb.x+bb.width*x,bb.y+bb.height*y);await done()}
await p.uncheck('#allow-add').catch(()=>{});await done();await set('#p-q20',400);await n('заданные:');
await p.click('[data-w=slope]').catch(()=>{});await p.screenshot({path:'/tmp/o1.png'});
await p.locator('#p-q20').scrollIntoViewIfNeeded();await p.locator('#p-emergency').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/o2.png'});
await p.selectOption('#p-emergency','drains');await done();
for(const i of ['pdf','xlsx','dxf']){const[d]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.click('#b-'+i)]);await d.saveAs('/tmp/ov.'+i)}
await p.check('#allow-add');await done();await n('добавлять можно:');await b.close()})();
