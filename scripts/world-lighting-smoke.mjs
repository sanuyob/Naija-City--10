import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const port=4204,origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await delay(250);}
  if(!ready)throw new Error('Vite server did not become ready.');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'?smoke=world-lighting',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready&&typeof window.__NAIJA_GAME__?.debugGetWorldLightingStateForSmoke==='function',null,{timeout:120000});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.debugGetWorldLightingStateForSmoke?.().environmentLighting?.ready===true,null,{timeout:60000});
  await page.waitForFunction(()=>window.__NAIJA_GAME__?.debugGetWorldLightingStateForSmoke?.().postProcessing?.enabled===true,null,{timeout:30000});
  const lightingState=await page.evaluate(()=>window.__NAIJA_GAME__.debugGetWorldLightingStateForSmoke());
  const environment=lightingState.environmentLighting;
  const post=lightingState.postProcessing;
  if(environment.source!=='Poly Haven · Noon Grass · 1K HDR'||environment.license!=='CC0 1.0 Universal'||environment.atlasSize<256||!environment.active)throw new Error('Poly Haven image-based environment lighting did not initialize: '+JSON.stringify(environment));
  if(!post?.enabled||!post.ssao||!post.bloom||post.ssaoRadiusMetres>3||post.bloomIntensity<=0)throw new Error('HDR camera post-processing did not initialize with restrained SSAO and bloom: '+JSON.stringify(post));
  await page.evaluate(()=>{window.__NAIJA_GAME__.debugSetPlayerForSmoke([0,0,0],0);window.__NAIJA_GAME__.debugSetLightingDistrictForSmoke('yaba');window.__NAIJA_GAME__.debugSetWorldTimeForSmoke(12);});
  const day=await page.evaluate(()=>window.__NAIJA_GAME__.debugGetWorldLightingStateForSmoke());
  if(!day.celestial.sunDisc||day.celestial.moonDisc||day.nightLighting.extraLights!==0||day.nightLighting.night||day.nightLighting.glowingWindows!==0)throw new Error('Daylight scene did not show the sun or did not disable local lights: '+JSON.stringify(day));
  if(day.nightLighting.windowMeshesPrepared<1)throw new Error('No building glazing was prepared for warm night emission: '+JSON.stringify(day.nightLighting));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetWorldTimeForSmoke(22));
  const yabaNight=await page.evaluate(()=>window.__NAIJA_GAME__.debugGetWorldLightingStateForSmoke());
  if(!yabaNight.celestial.moonDisc||yabaNight.celestial.sunDisc||!yabaNight.nightLighting.night||yabaNight.nightLighting.extraLights<1||yabaNight.nightLighting.activeDistrict!=='yaba'||yabaNight.nightLighting.glowingWindows<1||yabaNight.nightLighting.windowMaterialVariants<1)throw new Error('Yaba night lights or moon failed: '+JSON.stringify(yabaNight));
  await page.evaluate(()=>{window.__NAIJA_GAME__.debugSetPlayerForSmoke([-250,0,650],0);window.__NAIJA_GAME__.debugSetLightingDistrictForSmoke('ekiti');});
  await page.waitForTimeout(150);
  const ekitiNight=await page.evaluate(()=>window.__NAIJA_GAME__.debugGetWorldLightingStateForSmoke());
  if(ekitiNight.nightLighting.activeDistrict!=='ekiti'||ekitiNight.nightLighting.extraLights<1)throw new Error('Night lighting did not switch to Ekiti: '+JSON.stringify(ekitiNight.nightLighting));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetWorldTimeForSmoke(12));
  const returnedDay=await page.evaluate(()=>window.__NAIJA_GAME__.debugGetWorldLightingStateForSmoke());
  if(returnedDay.nightLighting.extraLights!==0||!returnedDay.celestial.sunDisc)throw new Error('Daylight reset left district lights on: '+JSON.stringify(returnedDay));
  if(errors.length)throw new Error('Browser errors: '+errors.join('; '));
  console.log(JSON.stringify({result:'PASS',environmentLighting:environment,postProcessing:post,day:{sunVisible:day.celestial.sunDisc,localLights:day.nightLighting.extraLights,windowMeshes:day.nightLighting.windowMeshesPrepared},yabaNight:{moonVisible:yabaNight.celestial.moonDisc,activeDistrict:yabaNight.nightLighting.activeDistrict,localLights:yabaNight.nightLighting.extraLights,glowingWindows:yabaNight.nightLighting.glowingWindows,windowMaterialVariants:yabaNight.nightLighting.windowMaterialVariants},ekitiNight:{activeDistrict:ekitiNight.nightLighting.activeDistrict,localLights:ekitiNight.nightLighting.extraLights},returnedDay:{sunVisible:returnedDay.celestial.sunDisc,localLights:returnedDay.nightLighting.extraLights},browserErrors:errors},null,2));
}finally{await browser?.close();server.kill('SIGTERM');}
