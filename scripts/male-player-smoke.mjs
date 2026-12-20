import {chromium} from 'playwright';
import {startPagesPreview} from './pages-preview-server.mjs';
const remoteBaseUrl=process.env.SMOKE_BASE_URL?.trim().replace(/\/+$/,'');
let preview=null,browser=null;
const gameBaseUrl=remoteBaseUrl?remoteBaseUrl+'/':(preview=await startPagesPreview({port:4176})).baseUrl;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto(gameBaseUrl+'?smoke=male-player',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready===true,null,{timeout:120000});
 await page.waitForFunction(()=>window.__NAIJA_RPG_PAUSED__===false||!!document.querySelector('#city-intro .city-intro-enter'),null,{timeout:15000});
 await page.evaluate(()=>document.querySelector('#city-intro .city-intro-enter')?.click());
 await page.waitForFunction(()=>window.__NAIJA_RPG_PAUSED__===false,null,{timeout:10000});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.playerCharacterReady===true,null,{timeout:60000});
 await page.keyboard.down('w');
 try {
  try {
   await page.waitForFunction(()=>{
    const player=window.__NAIJA_GAME__?.getPlayerState?.();
    return player?.grounded&&player?.moving&&player?.footPlacementHits>0&&player?.footstepContacts>=2;
   },null,{timeout:40000,polling:100});
  } catch(error) {
   const diagnostic=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),paused:window.__NAIJA_RPG_PAUSED__}));
   throw new Error('Grounded keyboard locomotion did not produce both foot contacts: '+JSON.stringify({diagnostic,error:error.message}));
  }
 } finally {
  await page.keyboard.up('w');
 }
 const state=await page.evaluate(()=>{const g=window.__NAIJA_GAME__;return {
  ready:g.ready,playerCharacterReady:g.playerCharacterReady,source:g.characterSource,geometry:g.characterGeometry,
  characterLoadError:g.characterLoadError,mainCharacterId:g.mainCharacterId,mainCharacterName:g.mainCharacterName,
  hero01Role:g.hero01Role,animations:g.heroAnimations,defaults:g.heroDefaultClips,rig:g.getHeroRigSnapshot?.(),
  limbs:g.getHeroLimbPositions?.(),physics:g.getPhysicsState?.(),traversal:g.getTraversalState?.(),
  animation:g.getHeroAnimationState?.(),player:g.getPlayerState?.(),visualScale:g.characterVisualScale,visualGroundOffset:g.characterVisualGroundOffset,startup:g.startupPreload
 };});
 if(!state.playerCharacterReady||state.source!=='ara3dgen-the-gangster'||state.geometry!=='rigged-glb'||state.mainCharacterId!=='male-player'||state.mainCharacterName!=='The Gangster'||state.characterLoadError)throw Error('Male player did not become the active character: '+JSON.stringify({source:state.source,mainCharacterId:state.mainCharacterId,characterLoadError:state.characterLoadError,errors}));
 if((state.rig?.boneCount??0)<50||state.rig?.skinnedMeshCount<1)throw Error('Male humanoid skin is incomplete: '+JSON.stringify({rig:state.rig}));
 const required=['Idle','Crouch idle','Walk','Run','Jump start','Jump (in air)','Jump land','Vault over obstacle','Ledge hang','Climb up ledge','Forward roll','Side dodge left','Side dodge right','Ara_LadderMount','Ara_LadderClimb','Ara_LadderDismount','Ara_StepUp','Ara_VaultLow','Ara_VaultHigh','Ara_Mantle','Ara_LedgeHang','Ara_LedgeShimmyLeft','Ara_LedgePullUp','Ara_WallRun','Ara_WallHop','Ara_DropDown','Ara_Landing'];
 const missing=required.filter(name=>!state.animations.includes(name));
 if(missing.length)throw Error('Male rig is missing player/parkour clips: '+missing.join(', '));
 for(const key of ['step','vault','climb','ledgeHang','ledgePullUp','wallRun','drop','landing'])if(!state.defaults?.[key])throw Error('No player action binding for '+key+': '+JSON.stringify(state.defaults));
 if(state.hero01Role!=='city-npc'||state.physics?.player?.mode!=='ammo-bullet-capsule'||state.physics?.player?.capsuleHeight!==1.8||state.traversal?.enabled===false)throw Error('Existing NPC, 1.8m Bullet capsule or traversal system did not survive the character swap: '+JSON.stringify({hero01Role:state.hero01Role,physics:state.physics?.player,traversal:state.traversal?.enabled}));
 if(!Number.isFinite(state.visualScale)||state.visualScale<.87||state.visualScale>.92||state.visualGroundOffset<0||state.visualGroundOffset>.03)throw Error('Gangster visual scale/ground alignment does not match the existing capsule: '+JSON.stringify({visualScale:state.visualScale,visualGroundOffset:state.visualGroundOffset}));
 if((state.player?.footPlacementHits??0)<1||(state.player?.footstepContacts??0)<2)throw Error('Ara grounded locomotion did not register alternating left/right foot contacts for the Gangster rig: '+JSON.stringify(state.player));
 const limbNames=['leftHand','rightHand','leftFoot','rightFoot'];
 if(limbNames.some(name=>!state.limbs?.[name]?.every(Number.isFinite)))throw Error('Male humanoid semantic limb bindings are incomplete: '+JSON.stringify(state.limbs));
 if(errors.length)throw Error('Browser errors: '+errors.join(' | '));
 console.log(JSON.stringify({pass:true,source:state.source,mainCharacter:state.mainCharacterName,rig:{boneCount:state.rig.boneCount,skinnedMeshCount:state.rig.skinnedMeshCount},animations:state.animations.length,parkour:required.slice(3),defaultClips:state.defaults,playerPhysics:state.physics.player.mode,hero01Role:state.hero01Role,browserErrors:errors}));
}finally{if(browser)await browser.close();await preview?.close();}
