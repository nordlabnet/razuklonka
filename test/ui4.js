const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());
const p=await b.newPage({viewport:{width:1360,height:1000},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message));await p.route(/googleapis|gstatic/,r=>r.abort());
await p.goto(process.argv[2]||require('./browser.js').page);const done=async()=>{await p.waitForTimeout(400);await p.waitForFunction(()=>document.querySelector('.verdict')&&!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:30000})};
const S=async t=>console.log(t,await p.evaluate(()=>['p-city','p-q20src','p-q20','p-rainN'].map(i=>document.getElementById(i).value).concat(document.getElementById('p-region').selectedOptions[0].textContent,document.getElementById('city-note').textContent).join(' | ')));
await done();await S('старт');console.log('городов в списке',await p.locator('#p-city option').count());
for(const c of ['Самара','Екатеринбург','Калининград','Анадырь','Краснодар']){await p.selectOption('#p-city',c);await done();await S(c)}
await p.selectOption('#p-q20src','map');await done();await S('карта');await p.selectOption('#p-q20src','book');await done();await S('справочник');await p.locator('#p-city').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/c1.png'});
const[d]=await Promise.all([p.waitForEvent('download'),p.click('#b-json')]);await d.saveAs('/tmp/c.json');const[x]=await Promise.all([p.waitForEvent('download'),p.click('#b-pdf')]);await x.saveAs('/tmp/c.pdf');
await p.fill('#p-q20','120');await p.press('#p-q20','Tab');await done();await S('вручную');
await p.setInputFiles('#file','/tmp/c.json');await done();await S('из файла');
await p.selectOption('#p-city','Анадырь');await done();await S('Анадырь, справочник');
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(200);console.log('ширина',await p.evaluate(()=>document.documentElement.scrollWidth));await p.locator('#p-city').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/c2.png'});await b.close()})();
