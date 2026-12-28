// инструкция: открывается, числа меняются с вариантом, закрывается, лист в PDF
const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());
const p=await b.newPage({viewport:{width:1500,height:1000},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message));await p.route(/googleapis|gstatic/,r=>r.abort());
await p.goto(process.argv[2]||require('./browser.js').page);await p.click('#b-help');console.log('до расчёта:',(await p.textContent('#help')).slice(-60));
const done=async()=>{await p.waitForTimeout(500);await p.waitForFunction(()=>document.querySelector('.verdict')&&!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:40000})};await done();
await p.screenshot({path:'/tmp/h1.png'});await p.click('[data-h=roof]');await p.screenshot({path:'/tmp/h2.png'});
const T=()=>p.textContent('#help');const a=await T();const n=await p.locator('.var').count();for(let i=0;i<n;i++){await p.locator('.var').nth(i).click();const t=await T();console.log(i,t!==a?'другой':'тот же',/ромб/i.test(t.split('Как резать')[1]),/undefined|NaN/.test(t))}
await p.click('[data-h=close]');console.log('закрыта',await p.locator('#help').isHidden());
await p.selectOption('#t-shape','Прямоугольник');await done();await p.selectOption('#p-scheme','diamond');await done();await p.click('#b-help');console.log((await T()).split('Как резать')[1].slice(0,3000));
const[d]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#b-pdf')]);await d.saveAs('/tmp/h.pdf');
await p.click('[data-t=drain]');console.log('инструмент закрывает',await p.locator('#help').isHidden());await p.click('[data-t=select]');await p.click('#b-help');
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(300);console.log('ширина',await p.evaluate(()=>document.documentElement.scrollWidth));await p.click('[data-h=roof]');await p.locator('#stage').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/h3.png'});await b.close()})();
