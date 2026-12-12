import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {setTimeout as delay} from 'node:timers/promises';
const port=4177,remoteBaseUrl=process.env.SMOKE_BASE_URL?.trim().replace(/\/+$/,''),live=Boolean(remoteBaseUrl),origin=remoteBaseUrl||'http://127.0.0.1:'+port;
let server=null,browser=null;
try{
 if(!live){
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
  let ready=false;for(let i=0;i<50;i++){try{if((await fetch(origin)).ok){ready=true;break}}catch{}if(server.exitCode!==null)throw Error('Vite dev server exited '+server.exitCode);await delay(400)}
  if(!ready)throw Error('Vite dev server did not start');
 }
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto(origin+'/?smoke=male-locomotion',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.playerCharacterReady===true,null,{timeout:120000});
 if(live){
  const start=await page.evaluate(()=>window.__NAIJA_GAME__?.getPlayerState?.());
  await page.keyboard.down('w');await page.waitForTimeout(1100);
  const walking=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.()}));
  await page.keyboard.up('w');
  const moved=Math.hypot(walking.player.position[0]-start.position[0],walking.player.position[2]-start.position[2]);
  if(moved<.35||walking.player.horizontalSpeed<.7||String(walking.animation.activeClip).toLowerCase()!=='walk')throw Error('Live male player did not move with the browser movement control: '+JSON.stringify({moved,speed:walking.player.horizontalSpeed,clip:walking.animation.activeClip}));
  const sprintButton=page.locator('#sprint-button');
  await sprintButton.click();
  const sprintPressed=await sprintButton.getAttribute('aria-pressed');
  if(sprintPressed!=='true')throw Error('Live sprint toggle did not enter its pressed state: '+JSON.stringify({pressed:sprintPressed}));
  await page.waitForTimeout(180);
  await page.keyboard.down('w');
  try {
   await page.waitForFunction(()=>{
    const p=window.__NAIJA_GAME__?.getPlayerState?.(),a=window.__NAIJA_GAME__?.getHeroAnimationState?.();
    return Boolean(p?.running&&p.horizontalSpeed>=1.0&&String(a?.activeClip).toLowerCase()==='run');
   },null,{timeout:6000,polling:100});
  }catch(error){
   const diagnostic=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),sprintPressed:document.querySelector('#sprint-button')?.getAttribute('aria-pressed')}));
   throw new Error('Live sprint did not reach the running state after a confirmed toggle: '+JSON.stringify({diagnostic,error:error.message}));
  }
  const sprint=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.()}));
  await page.keyboard.up('w');await sprintButton.click();
  if(!sprint.player.running||sprint.player.horizontalSpeed<1.0||String(sprint.animation.activeClip).toLowerCase()!=='run')throw Error('Live sprint control did not activate the male player: '+JSON.stringify({running:sprint.player.running,speed:sprint.player.horizontalSpeed,clip:sprint.animation.activeClip}));
  if(errors.length)throw Error('Live browser errors: '+errors.join(' | '));
  console.log(JSON.stringify({pass:true,mode:'live-browser-controls',walkDistanceM:Number(moved.toFixed(2)),walkSpeedMps:Number(walking.player.horizontalSpeed.toFixed(2)),sprintSpeedMps:Number(sprint.player.horizontalSpeed.toFixed(2)),sprintClip:sprint.animation.activeClip,browserErrors:errors}));
 }else{
  const ready=await page.evaluate(()=>({debug:typeof window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke,source:window.__NAIJA_GAME__?.characterSource}));
  if(ready.debug!=='function'||ready.source!=='ara3dgen-the-gangster')throw Error('Male player smoke diagnostics did not attach: '+JSON.stringify(ready));
  await page.evaluate(()=>{const g=window.__NAIJA_GAME__;g.debugSetPlayerForSmoke([50,0,380],0);g.debugSetPlayerInputForSmoke(0,-1,false);});
  const walk=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceLocomotionForSmoke(90));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetPlayerInputForSmoke(0,0,false));
  const stop=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceLocomotionForSmoke(36));
  const walkClip=walk.trace.at(-1)?.clip?.toLowerCase(),stopClip=stop.trace.at(-1)?.clip?.toLowerCase();
  if(walk.player.horizontalSpeed<1.75||walk.player.horizontalSpeed>2.12||walkClip!=='walk')throw Error('Male player walk response failed: '+JSON.stringify({speed:walk.player.horizontalSpeed,clip:walkClip,target:walk.player.targetMoveSpeed}));
  if(stop.player.horizontalSpeed>.16||stopClip!=='idle')throw Error('Male player stopping response failed: '+JSON.stringify({speed:stop.player.horizontalSpeed,clip:stopClip}));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetPlayerInputForSmoke(0,-1,true));
  const sprint=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceLocomotionForSmoke(150));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetPlayerInputForSmoke(0,0,false));
  const sprintStop=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceLocomotionForSmoke(45));
  const sprintClip=sprint.trace.at(-1)?.clip?.toLowerCase();
  if(!sprint.player.running||sprint.player.horizontalSpeed<7.75||sprint.player.horizontalSpeed>8.1||sprintClip!=='run')throw Error('Male player sprint response failed: '+JSON.stringify({running:sprint.player.running,speed:sprint.player.horizontalSpeed,clip:sprintClip,target:sprint.player.targetMoveSpeed}));
  if(sprintStop.player.horizontalSpeed>.16||sprintStop.trace.at(-1)?.clip?.toLowerCase()!=='idle')throw Error('Male player sprint release did not settle: '+JSON.stringify({speed:sprintStop.player.horizontalSpeed,clip:sprintStop.trace.at(-1)?.clip}));
  if(errors.length)throw Error('Browser errors: '+errors.join(' | '));
  console.log(JSON.stringify({pass:true,mode:'local-controller-diagnostics',walkSpeedMps:Number(walk.player.horizontalSpeed.toFixed(2)),walkClip,stopSpeedMps:Number(stop.player.horizontalSpeed.toFixed(3)),sprintSpeedMps:Number(sprint.player.horizontalSpeed.toFixed(2)),sprintClip,sprintStopSpeedMps:Number(sprintStop.player.horizontalSpeed.toFixed(3)),browserErrors:errors}));
 }
}finally{if(browser)await browser.close();if(server)server.kill('SIGTERM');}