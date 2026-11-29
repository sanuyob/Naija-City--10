import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const port=4202,origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await delay(250);}
  if(!ready)throw new Error('Vite server did not become ready.');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'?smoke=npc-dialogue',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready&&typeof window.__NAIJA_GAME__?.debugTalkNpcForSmoke==='function',null,{timeout:120000});
  const result=await page.evaluate(()=>window.__NAIJA_GAME__.debugTalkNpcForSmoke('ekiti-farm-hand','ekiti'));
  if(!result?.result?.ok)throw new Error('NPC interaction did not open: '+JSON.stringify(result));
  await page.waitForFunction(()=>!document.querySelector('#npc-dialogue')?.hidden,null,{timeout:10000});
  const initial=await page.locator('#npc-dialogue-options button').count();
  if(initial!==4)throw new Error('Expected four dialogue choices, got '+initial);
  await page.locator('[data-npc-dialogue-choice="area"]').click();
  const areaLine=await page.locator('#npc-dialogue-line').textContent();
  if(!/upland roads/i.test(areaLine))throw new Error('Area dialogue was not district-specific: '+areaLine);
  await page.locator('[data-npc-dialogue-choice="goodbye"]').click();
  if(!(await page.locator('#npc-dialogue').isHidden()))throw new Error('Goodbye did not close the dialogue panel.');
  if(errors.length)throw new Error('Browser errors: '+errors.join('; '));
  console.log(JSON.stringify({result:'PASS',npc:result.result.dialogue.speaker,choices:initial,areaResponse:areaLine,goodbyeCloses:true,browserErrors:errors},null,2));
}finally{await browser?.close();server.kill('SIGTERM');}
