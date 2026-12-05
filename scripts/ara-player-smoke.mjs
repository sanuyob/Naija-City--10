import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
const port=4175,origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try{
 let ready=false;for(let i=0;i<40;i++){try{if((await fetch(origin)).ok){ready=true;break}}catch{}if(server.exitCode!==null)throw Error('preview exited '+server.exitCode);await delay(500)}
 if(!ready)throw Error('preview did not start');
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto(origin+'?smoke=ara',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready===true,null,{timeout:90000});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.playerCharacterReady===true,null,{timeout:60000});
 await page.waitForFunction(()=>window.__NAIJA_RENDER_DIAGNOSTICS__?.drawCallCount>0,null,{timeout:30000});
 const state=await page.evaluate(()=>{const g=window.__NAIJA_GAME__;return {ready:g.ready,playerCharacterReady:g.playerCharacterReady,characterSource:g.characterSource,characterGeometry:g.characterGeometry,characterLoadError:g.characterLoadError,animations:g.heroAnimations,defaults:g.heroDefaultClips,rig:g.getHeroRigSnapshot?.(),meshes:g.getHeroMeshSnapshot?.(),mainCharacterId:g.mainCharacterId,mainCharacterName:g.mainCharacterName,hero01Role:g.hero01Role,heroNpc:g.getHeroNpcState?.(),traversal:g.getTraversalState?.(),physics:g.getPhysicsState?.(),vfx:g.getVfxState?.(),audio:g.getAudioState?.(),drawCalls:window.__NAIJA_RENDER_DIAGNOSTICS__?.drawCallCount,canvas:{w:document.querySelector('#application')?.width,h:document.querySelector('#application')?.height},gate:document.querySelector('#rpg-interface')?.classList.contains('character-required'),picker:!!document.querySelector('#player-character-file'),panel:document.querySelector('#panel-content')?.innerText,status:document.querySelector('#status')?.textContent,assetStatus:document.querySelector('#asset-status')?.textContent,
  startupPreload:g.startupPreload,dataOptimization:g.dataOptimization,characterForwardCorrection:g.characterForwardCorrection,
  objective:!!document.querySelector('.objective'),parkourButton:!!document.querySelector('#parkour-button'),
  loadingHidden:document.querySelector('#city-loading')?.hidden,
  cameraActualDistance:g.getPlayerState?.().cameraActualDistance,
  surfacePatches:g.surfacePatches,
  surfaceProbes:{
   asphalt:g.getGroundProbe?.([0,1,0],[0,-1,0])?.surface,
   concrete:g.getGroundProbe?.([-6.1,1,0],[-6.1,-1,0])?.surface,
   grass:g.getGroundProbe?.([-9.1,1,0],[-9.1,-1,0])?.surface,
   wet:g.getGroundProbe?.([1.25,1,-34],[1.25,-1,-34])?.surface
  }}});
 const weaponUi=await page.evaluate(()=>{
  const root=document.querySelector('#rpg-interface');
  return {
   controls:root?.querySelectorAll('[data-loadout="weapons"],.radial-weapons-item,.weapon').length||0,
   visibleText:root?.innerText||''
  };
 });
 if(weaponUi.controls>0||/\bweapons?\b/i.test(weaponUi.visibleText))throw Error('Weapons UI must be absent from the public game build: '+JSON.stringify(weaponUi));
 
 const fieldKit=await page.evaluate(()=>window.__NAIJA_GAME__?.getFieldEquipmentState?.());
 const allowedFieldItems=['field-radio','repair-kit','survey-beacon','scout-drone'];
 const forbiddenFieldItems=(fieldKit?.items||[]).filter(item=>/weapon|ammo|firearm|gun|blade|combat/i.test([item.id,item.name,item.kind,item.description].join(' ')));
 if(fieldKit?.mode!=='non-combat-field-equipment'||fieldKit.items?.length!==allowedFieldItems.length||fieldKit.items.some(item=>!allowedFieldItems.includes(item.id))||forbiddenFieldItems.length) {
  throw Error('Public field equipment must remain utility-only: '+JSON.stringify({mode:fieldKit?.mode,items:fieldKit?.items?.map(item=>({id:item.id,name:item.name,kind:item.kind})),forbiddenFieldItems}));
 }
 if(String(state.assetStatus||'').includes('Environment startup failed')||String(state.status||'').includes('Could not start'))throw Error('Game startup failed: '+JSON.stringify({status:state.status,assetStatus:state.assetStatus}));
 if(!state.playerCharacterReady||state.characterSource!=='ara-3d-gen-female-preset'||state.characterGeometry!=='rigged-glb')throw Error('Ara GLB not active: '+JSON.stringify(state));
 if(!['Ara_LadderMount','Ara_LadderClimb','Ara_LadderDismount'].every(name=>state.animations.includes(name)))throw Error('Ara ladder traversal clips were not bound to her real skeleton: '+JSON.stringify(state.animations));
 
 const araParkourClips=['Ara_StepUp','Ara_VaultLow','Ara_VaultHigh','Ara_Mantle','Ara_LedgeHang','Ara_LedgeShimmyLeft','Ara_LedgePullUp','Ara_WallRun','Ara_WallHop','Ara_DropDown','Ara_Landing','Ara_Roll','Ara_DodgeLeft','Ara_DodgeRight'];
 if(!araParkourClips.every(name=>state.animations.includes(name)))throw Error('Ara-native parkour clip set is incomplete: '+JSON.stringify({missing:araParkourClips.filter(name=>!state.animations.includes(name)),animations:state.animations}));
 const expectedAraActions={step:'Ara_StepUp',vault:'Vault over obstacle',climb:'Climb up ledge',ledgeHang:'Ara_LedgeHang',ledgeShimmy:'Ara_LedgeShimmyLeft',ledgePullUp:'Climb up ledge',wallRun:'Ara_WallRun',drop:'Ara_DropDown',landing:'Jump land',roll:'Forward roll',dodgeLeft:'Side dodge left',dodgeRight:'Side dodge right'};
 for(const [action,clip] of Object.entries(expectedAraActions))if(state.defaults?.[action]!==clip)throw Error('Ara default action '+action+' is not bound to '+clip+': '+JSON.stringify(state.defaults));
 if(Math.abs(state.characterForwardCorrection-180)>.01)throw Error('Ara forward-facing correction failed: '+JSON.stringify(state.characterForwardCorrection));
 const smallStartup=Boolean(state.dataOptimization?.lowMemoryDevice||state.dataOptimization?.lowDataMode);
 const expectedStartupBuildings=smallStartup?8:15,expectedStartupBytes=smallStartup?6.5:12;
 if(state.startupPreload?.total!==expectedStartupBuildings||state.startupPreload?.loaded!==expectedStartupBuildings||state.startupPreload?.bytes>expectedStartupBytes*1024*1024||state.startupPreload?.failed!==0||!state.startupPreload?.ready||!state.loadingHidden)throw Error('Nearby Yaba startup preload exceeded its device-adaptive '+expectedStartupBuildings+'-building/'+expectedStartupBytes+' MiB budget or did not finish: '+JSON.stringify({preload:state.startupPreload,loadingHidden:state.loadingHidden}));
 if(state.dataOptimization?.startupBuildingRadiusMetres!==(smallStartup?20:35)||state.dataOptimization?.startupBuildings!==expectedStartupBuildings||state.dataOptimization?.startupBuildingBytes>expectedStartupBytes*1024*1024||!state.dataOptimization?.hero01NpcDeferred)throw Error('Mobile first-play download budgets are not active: '+JSON.stringify(state.dataOptimization));
 if(state.objective||state.parkourButton)throw Error('Obstructive objective HUD or duplicate parkour button remains in active controls');
 if(!(state.cameraActualDistance>0&&state.cameraActualDistance<4.6))throw Error('Third-person camera did not initialize at the closer chase distance: '+state.cameraActualDistance);
 const initialCameraMode=await page.evaluate(()=>window.__NAIJA_GAME__?.getCameraMode?.());
 if(initialCameraMode!=='third-person'||state.cameraMode==='first-person')throw Error('Third-person must remain the default camera mode: '+JSON.stringify({initialCameraMode,state:state.cameraMode}));
 const cameraToggle=page.locator('#camera-view-toggle');
 const cameraToggleGeometry=await cameraToggle.evaluate(node=>({
  exists:true,display:getComputedStyle(node).display,visibility:getComputedStyle(node).visibility,
  rect:(()=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()
 }));
 if(!(await cameraToggle.isVisible()))throw Error('Mobile camera-view toggle is not visible: '+JSON.stringify(cameraToggleGeometry));
 await cameraToggle.click();
 const firstPersonState=await page.evaluate(()=>({
  mode:window.__NAIJA_GAME__?.getCameraMode?.(),
  playerMode:window.__NAIJA_GAME__?.getPlayerState?.().cameraMode,
  characterVisible:window.__NAIJA_GAME__?.getPlayerState?.().visible,
  reticle:getComputedStyle(document.querySelector('.fps-reticle')).display,
  button:document.querySelector('#camera-view-toggle')?.textContent?.trim(),
  pressed:document.querySelector('#camera-view-toggle')?.getAttribute('aria-pressed')
 }));
 if(firstPersonState.mode!=='first-person'||firstPersonState.playerMode!=='first-person'||firstPersonState.characterVisible!==false||firstPersonState.reticle==='none'||firstPersonState.button!=='VIEW · 1P'||firstPersonState.pressed!=='true') {
  throw Error('First-person mode did not hide the full-body rig and enable the FPS HUD: '+JSON.stringify(firstPersonState));
 }
 await page.keyboard.press('v');
 const thirdPersonState=await page.evaluate(()=>({
  mode:window.__NAIJA_GAME__?.getCameraMode?.(),
  characterVisible:window.__NAIJA_GAME__?.getPlayerState?.().visible,
  button:document.querySelector('#camera-view-toggle')?.textContent?.trim(),
  pressed:document.querySelector('#camera-view-toggle')?.getAttribute('aria-pressed'),
  reticle:getComputedStyle(document.querySelector('.fps-reticle')).display
 }));
 if(thirdPersonState.mode!=='third-person'||thirdPersonState.characterVisible!==true||thirdPersonState.button!=='VIEW · 3P'||thirdPersonState.pressed!=='false'||thirdPersonState.reticle!=='none') {
  throw Error('V hotkey did not restore third-person view and its character model: '+JSON.stringify(thirdPersonState));
 }
 if(JSON.stringify(state.surfaceProbes)!==JSON.stringify({asphalt:'asphalt',concrete:'concrete',grass:'grass',wet:'wet'}))throw Error('Surface raycasts failed: '+JSON.stringify(state.surfaceProbes));
 if((state.rig?.boneCount??0)<50||(state.rig?.skinnedMeshCount??0)<1)throw Error('Ara rig invalid: '+JSON.stringify(state.rig));
 if(!state.audio?.available||!state.audio.effects.includes('footstep')||state.audio.mode!=='procedural-web-audio')throw Error('Player audio system unavailable: '+JSON.stringify(state.audio));
 // Run touch locomotion on the same clear flat apron used by the fixed-step gait checks.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 await page.waitForTimeout(100);
 const joystickBox=await page.locator('#move-joystick').boundingBox();
 if(!joystickBox)throw Error('Mobile movement joystick is not visible');
 const joystickCenter={x:joystickBox.x+joystickBox.width/2,y:joystickBox.y+joystickBox.height/2};
 await page.mouse.move(joystickCenter.x,joystickCenter.y);
 await page.mouse.down();
 await page.mouse.move(joystickCenter.x,joystickCenter.y-joystickBox.height*.30,{steps:8});
 await page.waitForTimeout(1350);
 const walkState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),audio:window.__NAIJA_GAME__?.getAudioState?.(),feet:window.__NAIJA_GAME__?.getHeroFootPositions?.(),limbs:window.__NAIJA_GAME__?.getHeroLimbPositions?.()}));
 if(!walkState.player?.moving||walkState.animation?.activeClip!=='Walk'||Math.hypot(walkState.player.position[0],walkState.player.position[2])<.001)throw Error('Touch joystick did not produce real Ara walking movement: '+JSON.stringify(walkState));
 if(!walkState.feet?.left?.every(Number.isFinite)||!walkState.feet?.right?.every(Number.isFinite)||walkState.player.footPlacementHits<1)throw Error('Animated foot contact/foot-bone sampling did not register: '+JSON.stringify(walkState));
 if(!['leftSoleToe','leftSoleHeel','rightSoleToe','rightSoleHeel'].every(key=>walkState.limbs?.[key]?.every(Number.isFinite)))throw Error('Blender sole-contact landmarks did not load into PlayCanvas: '+JSON.stringify(walkState.limbs));
 const walkPlayback=walkState.animation?.locomotionPlaybackRates?.walk;
 const walkEvaluatorSpeed=walkState.animation?.evaluatorClips?.find(clip=>clip.trackName==='Walk')?.speed;
 if(!Number.isFinite(walkPlayback)||Math.abs(walkPlayback-walkState.player.horizontalSpeed/1.515)>.06||!Number.isFinite(walkEvaluatorSpeed)||Math.abs(walkEvaluatorSpeed-walkPlayback)>.06)throw Error('Walk clip playback is not synchronized to measured player speed: '+JSON.stringify({player:walkState.player,animation:walkState.animation}));
 await page.mouse.up();
 // Fixed-step locomotion check: normal walk should settle near the authored
 // 1.515 m/s cadence, then return to Idle after the input is released.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 await page.keyboard.down('w');
 const calibratedWalk=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(90));
 await page.keyboard.up('w');
 const calibratedStop=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(30));
 if(calibratedWalk?.player?.horizontalSpeed<1.3||calibratedWalk?.player?.horizontalSpeed>1.75||calibratedWalk?.trace?.at(-1)?.clip!=='Walk'||calibratedStop?.player?.horizontalSpeed>.12||calibratedStop?.trace?.at(-1)?.clip!=='Idle')throw Error('Ara normal walk cadence/start-stop response is outside its tuned range: '+JSON.stringify({walk:calibratedWalk?.player,walkClip:calibratedWalk?.trace?.at(-1)?.clip,stop:calibratedStop?.player,stopClip:calibratedStop?.trace?.at(-1)?.clip}));
 // Reverse input moves backward along the current heading without sideways sliding.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 await page.mouse.move(joystickCenter.x,joystickCenter.y);
 await page.mouse.down();
 await page.mouse.move(joystickCenter.x,joystickCenter.y+joystickBox.height*.30,{steps:8});
 await page.waitForTimeout(450);
 const reverseState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.()}));
 await page.mouse.up();
 if(!reverseState.player?.moving||reverseState.player.position[2]<=.001||Math.abs(Math.abs(reverseState.player.facingYaw)-180)>28)throw Error('Backward joystick movement must turn Ara to face her travel direction: '+JSON.stringify(reverseState));
 // Horizontal drag must translate Ara sideways relative to the camera, not
 // rotate her in place like an autonomous NPC.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 await page.mouse.move(joystickCenter.x,joystickCenter.y);
 await page.mouse.down();
 await page.mouse.move(joystickCenter.x+joystickBox.width*.30,joystickCenter.y,{steps:8});
 await page.waitForTimeout(450);
 const strafeState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.()}));
 await page.mouse.up();
 if(!strafeState.player?.moving||Math.abs(strafeState.player.position[0])<.01||Math.abs(Math.abs(strafeState.player.facingYaw)-90)>28) {
   throw Error('Horizontal joystick input must make Ara face the direction of travel instead of sliding sideways: '+JSON.stringify(strafeState));
 }
 // Drag the world camera, then push forward: movement must follow the new
 // camera view rather than the old character heading.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 const canvasBox=await page.locator('#application').boundingBox();
 await page.mouse.move(canvasBox.x+canvasBox.width*.72,canvasBox.y+canvasBox.height*.48);
 await page.mouse.down();
 await page.mouse.move(canvasBox.x+canvasBox.width*.84,canvasBox.y+canvasBox.height*.48,{steps:6});
 await page.mouse.up();
 const beforeCameraMove=await page.evaluate(()=>window.__NAIJA_GAME__?.getPlayerState?.());
 await page.mouse.move(joystickCenter.x,joystickCenter.y);
 await page.mouse.down();
 await page.mouse.move(joystickCenter.x,joystickCenter.y-joystickBox.height*.30,{steps:8});
 await page.waitForTimeout(500);
 const cameraRelativeState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.()}));
 await page.mouse.up();
 const expectedForward=[-Math.sin(beforeCameraMove.cameraYaw),-Math.cos(beforeCameraMove.cameraYaw)];
 const cameraDisplacement=[cameraRelativeState.player.position[0]-beforeCameraMove.position[0],cameraRelativeState.player.position[2]-beforeCameraMove.position[2]];
 const cameraAlignment=cameraDisplacement[0]*expectedForward[0]+cameraDisplacement[1]*expectedForward[1];
 if(!cameraRelativeState.player?.moving||cameraAlignment<.06) {
   throw Error('Forward joystick movement did not follow the rotated camera: '+JSON.stringify({beforeCameraMove,cameraRelativeState,cameraAlignment}));
 }
 // Releasing the stick should rapidly settle the player's horizontal velocity.
 await page.mouse.up();
 await page.waitForTimeout(450);
 const releasedState=await page.evaluate(()=>window.__NAIJA_GAME__?.getPlayerState?.());
 if(releasedState?.moving||releasedState?.horizontalSpeed>.55) {
   throw Error('Player kept moving too long after releasing the joystick: '+JSON.stringify(releasedState));
 }
 const sprintButton=page.locator('#sprint-button');
 if(!(await sprintButton.isVisible()))throw Error('Mobile sprint control is not visible');
 // Run the sprint-button check on flat test ground, clear of the Yaba curb-step triggers.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 await page.mouse.move(joystickCenter.x,joystickCenter.y);
 await page.mouse.down();
 // Fill analog travel without crossing the 1.15x rim threshold; this keeps the following sprint-button tap isolated from stick-latched sprint.
 await page.mouse.move(joystickCenter.x,joystickCenter.y-joystickBox.height*.38,{steps:8});
 const sprintBox=await sprintButton.boundingBox();
 const sprintStartSteps=await page.evaluate(()=>window.__NAIJA_GAME__?.getPhysicsState?.().player?.steps||0);
 await sprintButton.dispatchEvent('pointerdown',{pointerId:93,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:sprintBox.x+sprintBox.width/2,clientY:sprintBox.y+sprintBox.height/2});
 await sprintButton.dispatchEvent('pointerup',{pointerId:93,pointerType:'touch',isPrimary:true,button:0,buttons:0,clientX:sprintBox.x+sprintBox.width/2,clientY:sprintBox.y+sprintBox.height/2});
 // A real touch also emits click after pointerup; send it explicitly for this
 // synthetic pointer test so the de-duplication guard can reset normally.
 await sprintButton.dispatchEvent('click');
 const sprintAdvance=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(45,1/60));
 if(!sprintAdvance?.animationSystemAvailable||sprintAdvance.trace?.length!==45)throw Error('Deterministic sprint stepper is unavailable: '+JSON.stringify(sprintAdvance));
 const sprintProgress=await page.evaluate(()=>({
  player:window.__NAIJA_GAME__?.getPlayerState?.(),
  animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),
  physics:window.__NAIJA_GAME__?.getPhysicsState?.(),
  button:{pressed:document.querySelector('#sprint-button')?.getAttribute('aria-pressed'),disabled:document.querySelector('#sprint-button')?.disabled}
 }));
 const sprintSteps=sprintProgress.physics?.player?.steps||0;
 if(sprintSteps<sprintStartSteps+16||sprintProgress.player?.horizontalSpeed<6.2||sprintProgress.player?.targetMoveSpeed<6.8||sprintProgress.player?.running!==true||sprintProgress.animation?.activeClip!=='Run') {
  throw Error('Mobile sprint input did not reach the tuned 7.2 m/s running state: '+JSON.stringify({startSteps:sprintStartSteps,sprintSteps,sprintProgress}));
 }
 const runState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),pressed:document.querySelector('#sprint-button')?.getAttribute('aria-pressed')}));
 await page.mouse.up();
 if(!runState.player?.running||!runState.player?.sprintEnabled||runState.animation?.activeClip!=='Run'||runState.pressed!=='true'||runState.player.horizontalSpeed<1.8)throw Error('Mobile sprint tap did not sustain a running state: '+JSON.stringify(runState));
 const runPlayback=runState.animation?.locomotionPlaybackRates?.run;
 const runEvaluatorSpeed=runState.animation?.evaluatorClips?.find(clip=>clip.trackName==='Run')?.speed;
 if(!Number.isFinite(runPlayback)||Math.abs(runPlayback-runState.player.horizontalSpeed/3.55)>.06||!Number.isFinite(runEvaluatorSpeed)||Math.abs(runEvaluatorSpeed-runPlayback)>.06)throw Error('Run clip playback is not synchronized to measured player speed: '+JSON.stringify({player:runState.player,animation:runState.animation}));
 await sprintButton.tap();
 const sprintOff=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),pressed:document.querySelector('#sprint-button')?.getAttribute('aria-pressed')}));
 if(sprintOff.player?.sprintEnabled||sprintOff.pressed!=='false')throw Error('Second sprint tap did not disable sprint: '+JSON.stringify(sprintOff));
 if(!walkState.audio?.available)throw Error('Audio did not initialise after the first gameplay gesture: '+JSON.stringify(walkState.audio));
 for(const clip of ['Idle','Walk','Run','Jump','Jump start','Jump (in air)','Jump land','Vault over obstacle','Climb up ledge','Forward roll','Side dodge left','Side dodge right','Ara_Crouch','Ara_CrouchWalk'])if(!state.animations.includes(clip))throw Error('Missing animation '+clip+': '+state.animations.join(', '));
 const animationChecks=await page.evaluate(()=>{
  const g=window.__NAIJA_GAME__,play=window.__NAIJA_PLAY_HERO_ANIMATION__;
  const cases=[
   ['Hero01_Walk','Walk'],['Hero01_Sprint','Run'],['Hero01_JumpStart','Jump start'],['Hero01_Jump','Jump (in air)'],
   ['Hero01_Landing','Jump land'],['Hero01_VaultLow','Vault over obstacle'],['Hero01_Mantle','Climb up ledge'],
   ['Hero01_Roll','Forward roll'],['Hero01_DodgeLeft','Side dodge left'],['Hero01_DodgeRight','Side dodge right']
  ];
  return cases.map(([alias,expected])=>{const played=play(alias,1);return {alias,expected,played,activeClip:g.getHeroAnimationState().activeClip};});
 });
 const failedAnimations=animationChecks.filter(item=>!item.played||item.activeClip!==item.expected);
 if(failedAnimations.length)throw Error('Animation alias mapping failed: '+JSON.stringify(failedAnimations));
 await page.evaluate(()=>window.__NAIJA_PLAY_HERO_ANIMATION__?.('Hero01_Idle',1));
 await page.waitForTimeout(1250);
 const collisionProbe=await page.evaluate(()=>window.__NAIJA_GAME__?.debugProbeWorldCollisionForSmoke?.());
 if(!collisionProbe?.buildingBlocked||!collisionProbe?.roadwayClear||collisionProbe.corridorProxies<55)throw Error('Full environment collision proxy coverage failed: '+JSON.stringify(collisionProbe));
 const bulletCollision=await page.evaluate(()=>window.__NAIJA_GAME__?.debugProbeBulletCollisionForSmoke?.());
 if(!bulletCollision?.stoppedByBuilding||bulletCollision.endX>=bulletCollision.buildingBoundaryX)throw Error('Live Bullet movement did not stop at the building proxy: '+JSON.stringify(bulletCollision));
 await page.waitForTimeout(400);
 const crouchStarted=await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetCrouchedForSmoke?.(true));
 // Advance the real PlayCanvas animation system deterministically instead of
 // relying on requestAnimationFrame timing in a background headless tab.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(72,1/60));
 const crouchState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),physics:window.__NAIJA_GAME__?.getPhysicsState?.().player,animation:window.__NAIJA_GAME__?.getHeroAnimationState?.(),rig:window.__NAIJA_GAME__?.getHeroRigSnapshot?.()}));
 const standingHipsY=state.rig?.bones?.find(bone=>bone.name==='Hips')?.position?.[1];
 const crouchedHipsY=crouchState.rig?.bones?.find(bone=>bone.name==='Hips')?.position?.[1];
 const crouchedSpineX=crouchState.rig?.bones?.find(bone=>bone.name==='Spine2')?.rotation?.[0];
 if(!crouchStarted||!crouchState.player?.crouched||Math.abs(crouchState.physics?.capsuleHeight-1.22)>.01||crouchState.animation?.activeClip!=='Ara_Crouch'||!(crouchedHipsY<standingHipsY-.05)||Math.abs(crouchedSpineX)>15)throw Error('Ara crouch animation/capsule/rig pose failed: '+JSON.stringify({crouchState,standingHipsY,crouchedHipsY}));
 const crouchJoystick=await page.locator('#move-joystick').boundingBox();
 await page.mouse.move(crouchJoystick.x+crouchJoystick.width/2,crouchJoystick.y+crouchJoystick.height/2);
 await page.mouse.down();
 await page.mouse.move(crouchJoystick.x+crouchJoystick.width/2,crouchJoystick.y+crouchJoystick.height*.16,{steps:7});
 await page.waitForTimeout(650);
 const crouchWalkState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),physics:window.__NAIJA_GAME__?.getPhysicsState?.().player,animation:window.__NAIJA_GAME__?.getHeroAnimationState?.()}));
 await page.mouse.up();
 if(!crouchWalkState.player?.moving||!crouchWalkState.player?.crouched||Math.abs(crouchWalkState.physics?.capsuleHeight-1.22)>.01||crouchWalkState.animation?.activeClip!=='Ara_CrouchWalk')throw Error('Crouch-walking animation/controller failed: '+JSON.stringify(crouchWalkState));
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([-12.3,0,-82],90));
 const standBlocked=await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetCrouchedForSmoke?.(false));
 if(standBlocked!==false)throw Error('Crouch controller allowed standing inside an obstructed building footprint');
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 const standRestored=await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetCrouchedForSmoke?.(false));
 const standState=await page.evaluate(()=>({player:window.__NAIJA_GAME__?.getPlayerState?.(),physics:window.__NAIJA_GAME__?.getPhysicsState?.().player}));
 if(!standRestored||standState.player?.crouched||Math.abs(standState.physics?.capsuleHeight-1.8)>.01)throw Error('Standing capsule did not restore after crouch: '+JSON.stringify(standState));
 const jumpPhysics=await page.evaluate(()=>window.__NAIJA_GAME__?.debugJumpPhysicsForSmoke?.());
 if(!jumpPhysics||jumpPhysics.airborne.position[1]<.82||jumpPhysics.airborne.position[1]>1.2||!jumpPhysics.landed.grounded||jumpPhysics.landed.position[1]!==0)throw Error('Jump/landing physics must reach a controlled ~0.9 m jump and settle cleanly: '+JSON.stringify(jumpPhysics));
 if((jumpPhysics.vfx?.byType?.jump||0)<1||(jumpPhysics.vfx?.byType?.landing||0)<1)throw Error('Jump/landing VFX events did not fire: '+JSON.stringify(jumpPhysics.vfx));
 // Use the same Jump touch action as the player: at an obstacle it must parkour.
 await page.evaluate(()=>{window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([0,0,0],0);});
 const jumpBox=await page.locator('#jump-button').boundingBox();
 await page.locator('#jump-button').dispatchEvent('pointerdown',{pointerId:90,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:jumpBox.x+jumpBox.width/2,clientY:jumpBox.y+jumpBox.height/2});
 const jumpActionClip=await page.evaluate(()=>window.__NAIJA_GAME__?.getHeroAnimationState?.().activeClip);
 const parkour=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceTraversalForSmoke?.(60));
 if(!parkour?.traversal?.lastTraversal||parkour.traversal.lastTraversal.type!=='step'||parkour.traversal.traversalsStarted<1||parkour.traversal.traversalsCompleted<1||parkour.player.position[1]<.3||jumpActionClip!=='Ara_StepUp')throw Error('Jump touch action did not perform and complete nearby step parkour: '+JSON.stringify({parkour,jumpActionClip}));
 // Away from a traversal surface the same Jump button must perform an ordinary jump.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([0,0,45],0));
 const openJumpBox=await page.locator('#jump-button').boundingBox();
 await page.locator('#jump-button').dispatchEvent('pointerdown',{pointerId:91,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:openJumpBox.x+openJumpBox.width/2,clientY:openJumpBox.y+openJumpBox.height/2});
 const normalJump=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceTraversalForSmoke?.(7));
 if(!normalJump?.player||normalJump.player.grounded||normalJump.player.position[1]<.25)throw Error('Jump touch action did not fall back to an ordinary jump away from obstacles: '+JSON.stringify(normalJump));
 if(state.gate||state.picker)throw Error('Player import gate or old FBX picker remains visible');
 if(state.mainCharacterId!=='ara-female'||state.hero01Role!=='city-npc')throw Error('Character roles changed: '+JSON.stringify(state));
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.getHeroNpcState?.()?.moved===true,null,{timeout:30000});
 const npc=await page.evaluate(()=>window.__NAIJA_GAME__?.getHeroNpcState?.());
 if(npc?.isPlayer!==false||!npc?.moved||(npc?.rigged!==true&&!state.dataOptimization?.hero01NpcSkipped))throw Error('Hero 01 NPC role or low-memory fallback broken: '+JSON.stringify({npc,optimization:state.dataOptimization}));
 const audio=await page.evaluate(()=>window.__NAIJA_GAME__?.getAudioState?.());
 if(!audio?.unlocked||audio.state!=='running'||audio.played?.jump<1||audio.played?.landing<1||audio.played?.parkour<1)throw Error('Jump, landing and parkour sounds did not unlock or fire from real gameplay actions: '+JSON.stringify(audio));
  let screenshot=Buffer.alloc(0),screenshotWarning=null;
  try {
   const applicationBounds=await page.locator('#application').boundingBox();
   if(!applicationBounds||applicationBounds.width<=0||applicationBounds.height<=0)throw new Error('Game canvas has no visible bounds');
   screenshot=await page.screenshot({animations:'disabled',clip:applicationBounds,timeout:10000});
   await mkdir('out',{recursive:true});
   await writeFile('out/ara-player-smoke.png',screenshot);
  } catch(error) {
   // Screenshot capture is diagnostic evidence, not a gameplay pass/fail gate.
   screenshotWarning=String(error?.message||error);
  }
 const vfx=await page.evaluate(()=>window.__NAIJA_GAME__?.getVfxState?.());
 if(vfx?.poolSize!==24||vfx.active>vfx.poolSize||vfx.byType?.dust<1||vfx.byType?.jump<1||vfx.byType?.landing<1||vfx.byType?.parkour<1)throw Error('Bounded player VFX events/pool failed: '+JSON.stringify(vfx));
 const relevantErrors=errors.filter(e=>!e.includes('ammo.wasm.js')&&!e.includes('Failed to load resource: net::ERR_EMPTY_RESPONSE')); if(relevantErrors.length)throw Error('Browser errors: '+relevantErrors.join(' | '));
 console.log(JSON.stringify({pass:true,state,walkState,reverseState,runState,sprintOff,animationChecks,collisionProbe,bulletCollision,crouchState,crouchWalkState,standBlocked,standState,jumpPhysics,parkour,jumpActionClip,normalJump,npc,audio,vfx,screenshotBytes:screenshot.length,screenshotWarning,browserErrors:errors},null,2));
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { server.kill('SIGTERM'); } catch {}
}
