/* Грає в гру у справжньому браузері й ловить помилки.
   Один раз: npm install
   Запуск:   npm test      (потрібен встановлений Chrome)
   Знімки екрана: tests/shots/ */
const path=require('path'),fs=require('fs'),{chromium}=require('playwright-core');
(async()=>{
  const dir=path.join(__dirname,'shots');fs.mkdirSync(dir,{recursive:true});
  const exe=process.env.CHROME,b=await chromium.launch({...(exe?{executablePath:exe}:{channel:'chrome'}),args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  const errors=[],T=90000;
  const page=async o=>{const g=await(await b.newContext({reducedMotion:'reduce',...o})).newPage();g.on('pageerror',e=>errors.push(String(e)));await g.goto('file://'+path.join(__dirname,'../game/index.html').replace(/\\/g,'/').replace(/^([A-Za-z]:)/,'/$1'),{waitUntil:'domcontentloaded'});return g};
  const start=async g=>{await g.click('[data-a=fresh]');await g.waitForSelector('#scr.on',{timeout:T});await g.evaluate(()=>__t.A.close())};
  const end=async g=>{await g.evaluate(()=>document.querySelector('#end').click());await g.waitForFunction(()=>!__t.busy&&document.querySelector('#scr').classList.contains('on'),null,{timeout:T});await g.evaluate(()=>__t.A.close())};
  const g=await page({viewport:{width:1280,height:800}});
  await start(g);await g.screenshot({path:path.join(dir,'start.png')});
  for(let i=0;i<12;i++)await end(g);
  const turn=await g.evaluate(()=>__t.S.turn);
  for(const s of['help','europe','dipl','set']){await g.evaluate(n=>__t.scr(n),s);await g.screenshot({path:path.join(dir,s+'.png')});await g.evaluate(()=>__t.A.close())}
  await g.reload();await g.click('[data-a=cont]');await g.waitForFunction(()=>document.querySelector('#load').style.display=='none',null,{timeout:T});
  const back=await g.evaluate(()=>__t.S.turn);if(back!=turn)errors.push(`Після перезавантаження раунд ${back}, а був ${turn}`);
  await g.evaluate(()=>__t.A.menu());await g.click('[data-a=friends]');await g.waitForSelector('#fName');await g.screenshot({path:path.join(dir,'friends.png')});
  const m=await page({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await start(m);await m.screenshot({path:path.join(dir,'phone.png')});
  await b.close();
  if(errors.length){console.error('ПОМИЛКИ:\n'+errors.join('\n'));process.exit(1)}
  console.log('Усе гаразд, зіграно раундів:',turn-1);
})().catch(e=>{console.error(e);process.exit(1)});
