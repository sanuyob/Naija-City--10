import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const port=4206,origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await delay(250);}
  if(!ready)throw new Error('Vite server did not become ready.');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  await page.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{configurable:true,get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{configurable:true,get:()=>8});});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'?smoke=foliage-highmem',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready&&typeof window.__NAIJA_GAME__?.debugUpdateFoliageForSmoke==='function',null,{timeout:120000});
  await page.evaluate(()=>{window.__NAIJA_GAME__.debugSetPlayerForSmoke([0,0,0],0);window.__NAIJA_GAME__.debugUpdateFoliageForSmoke([0,0,0],'yaba');});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.getFoliageState?.().loadedDistrict==='yaba',null,{timeout:60000});
  const yaba=await page.evaluate(()=>window.__NAIJA_GAME__.getFoliageState());
  if(yaba.lowMemoryDevice||yaba.treeCount+yaba.bushCount+yaba.grassCount<24||yaba.instancedGroups<12)throw new Error('High-memory Yaba density did not reach the expected full roadside vegetation pass: '+JSON.stringify(yaba));
  await page.evaluate(()=>{window.__NAIJA_GAME__.debugSetPlayerForSmoke([-250,0,650],0);window.__NAIJA_GAME__.debugUpdateFoliageForSmoke([-250,0,650],'ekiti');});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.getFoliageState?.().loadedDistrict==='ekiti',null,{timeout:90000});
  const ekiti=await page.evaluate(()=>window.__NAIJA_GAME__.getFoliageState());
  if(ekiti.lowMemoryDevice||ekiti.cropCount<90||ekiti.instancedGroups<12)throw new Error('High-memory Ekiti crop-row density did not load: '+JSON.stringify(ekiti));
  if(errors.length)throw new Error('Browser errors: '+errors.join('; '));
  console.log(JSON.stringify({result:'PASS',deviceProfile:'8GB simulated browser profile',yaba:{trees:yaba.treeCount,bushes:yaba.bushCount,grass:yaba.grassCount,instances:yaba.instanceCount,visible:yaba.visibleInstanceCount,groups:yaba.instancedGroups,lod0:yaba.lod0Instances,lod1:yaba.lod1Instances},ekiti:{trees:ekiti.treeCount,bushes:ekiti.bushCount,grass:ekiti.grassCount,crops:ekiti.cropCount,instances:ekiti.instanceCount,visible:ekiti.visibleInstanceCount,groups:ekiti.instancedGroups,lod0:ekiti.lod0Instances,lod1:ekiti.lod1Instances},browserErrors:errors},null,2));
}finally{await browser?.close();server.kill('SIGTERM');}
