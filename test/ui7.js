// «Очистить»: каждый пункт, отмена, перезагрузка, рисование после очистки
const {chromium}=require('./browser.js');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}).catch(()=>chromium.launch());let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'ОШИБКА',n,x)};
const p=await b.newPage({viewport:{width:1500,height:1000}});p.on('pageerror',e=>{bad++;console.log('ERR',e.message)});await p.route(/googleapis|gstatic/,r=>r.abort());await p.goto(process.argv[2]||require('./browser.js').page);
const V=()=>p.textContent('.verdict'),S=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rz-project-1')||'null')),H=()=>p.textContent('#hint'),C=v=>p.selectOption('#t-clear',v);
const done=async()=>{await p.waitForTimeout(500);await p.waitForFunction(()=>!/Считаю/.test(document.querySelector('.verdict').textContent),null,{timeout:40000})};await done();
const bb=await p.locator('#svg').boundingBox();const at=(x,y)=>p.mouse.click(bb.x+bb.width*x,bb.y+bb.height*y);await p.click('[data-t=drain]');await at(.4,.7);await done();await p.check('#ban-inner');await done();await p.fill('#p-gap','2');await p.press('#p-gap','Tab');await done();
let s=await S();const full=JSON.stringify(s);ok('подготовка',s.drains.length===1&&s.inner&&s.params.gap===2&&s.zones.length===1);
await C('drains');await done();s=await S();ok('только воронки',!s.drains.length&&s.inner&&s.zones.length===1&&s.params.gap===2);await p.click('#t-undo');await done();ok('отмена',JSON.stringify(await S())===full);
await C('bans');await done();s=await S();ok('воронки и запреты',!s.drains.length&&!s.inner&&!s.zones.length&&s.holes.length===1&&s.params.gap===2,await V());await p.click('#t-undo');await done();ok('отмена',JSON.stringify(await S())===full);
await C('params');await done();s=await S();ok('настройки',s.params.gap===5&&s.drains.length===1&&await p.inputValue('#p-gap')==='5');await C('params');ok('повторно',/нечего/.test(await H()));await p.click('#t-undo');await done();
await C('all');ok('подсказка',/Всё очищено/.test(await H()));await p.waitForTimeout(700);s=await S();ok('всё',!s.contour.length&&!s.drains.length&&!s.zones.length&&s.params.gap===5,await V());ok('выгрузка закрыта',await p.isDisabled('#b-pdf'));ok('подсказка держится',/Всё очищено/.test(await H()));await p.screenshot({path:'/tmp/k1.png'});
await p.click('#b-help');await p.click('[data-h=close]');await p.reload();await p.waitForTimeout(800);ok('после перезагрузки пусто',/пока нет/.test(await V()));
await p.click('[data-t=contour]');for(const[x,y]of[[.3,.3],[.7,.3],[.7,.7],[.3,.7],[.3,.3]]){await at(x,y);await p.waitForTimeout(80)}await done();ok('новая кровля считается',(await S()).contour.length===4,await V());
await C('all');await p.waitForTimeout(60);await p.click('#t-undo');await done();ok('отмена полной очистки',(await S()).contour.length===4&&/пройдена/.test(await V()),await V());
await p.selectOption('#t-shape','П-образная');await p.waitForTimeout(450);await C('all');await p.waitForTimeout(4000);ok('очистка во время расчёта',/пока нет/.test(await V())&&await p.locator('#busy').isHidden());
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(200);ok('ширина',await p.evaluate(()=>document.documentElement.scrollWidth)===390);console.log('ошибок',bad);await b.close()})();
