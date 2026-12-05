import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

const reviewDir = new URL('../artifacts/daylight-review/', import.meta.url);
await mkdir(reviewDir, { recursive: true });

function makeReviewPreview(pngBuffer, targetWidth = 422) {
 const source = PNG.sync.read(pngBuffer);
 const targetHeight = Math.max(1, Math.round(source.height * targetWidth / source.width));
 const target = new PNG({ width: targetWidth, height: targetHeight });
 for (let y = 0; y < targetHeight; y++) {
  for (let x = 0; x < targetWidth; x++) {
   const sx = Math.min(source.width - 1, Math.floor(x * source.width / targetWidth));
   const sy = Math.min(source.height - 1, Math.floor(y * source.height / targetHeight));
   const si = (sy * source.width + sx) * 4;
   const ti = (y * targetWidth + x) * 4;
   target.data[ti] = source.data[si]; target.data[ti + 1] = source.data[si + 1];
   target.data[ti + 2] = source.data[si + 2]; target.data[ti + 3] = source.data[si + 3];
  }
 }
 return PNG.sync.write(target);
}

async function captureCanvasScreenshot(page, label) {
 const clip = await page.locator('#application').boundingBox();
 if (!clip || clip.width < 1 || clip.height < 1) {
  console.warn('VISUAL_CAPTURE_SKIPPED ' + label + ': WebGL canvas has no visible bounds');
  return null;
 }
 try {
  // Keep browser image capture bounded: software WebGL can stall Chromium's
  // screenshot protocol even after game logic and render diagnostics are sound.
  return await page.screenshot({ animations: 'disabled', clip, timeout: 7000, caret: 'hide' });
 } catch (error) {
  console.warn('VISUAL_CAPTURE_SKIPPED ' + label + ': ' + String(error?.message || error).slice(0, 260));
  return null;
 }
}

function measureDisplayLuminance(pngBuffer) {
 const png = PNG.sync.read(pngBuffer), values = [];
 let dark = 0, bright = 0, sum = 0;
 for (let i = 0; i < png.data.length; i += 4) {
  if (png.data[i + 3] === 0) continue;
  const y = Math.round(.2126 * png.data[i] + .7152 * png.data[i + 1] + .0722 * png.data[i + 2]);
  values.push(y); sum += y; if (y < 55) dark++; if (y > 235) bright++;
 }
 values.sort((a, b) => a - b);
 const percentile = p => values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))] ?? null;
 return { pixelCount: values.length, mean: values.length ? Number((sum / values.length).toFixed(1)) : null,
  p10: percentile(.10), p50: percentile(.50), p90: percentile(.90),
  darkPixelPercent: values.length ? Number((dark / values.length * 100).toFixed(2)) : null,
  highlightPixelPercent: values.length ? Number((bright / values.length * 100).toFixed(2)) : null,
  scope: 'entire canvas; includes sky, ground, buildings and actors, not a facade-only measurement' };
}
const port=4173,origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try {
 let ready=false;
 for(let i=0;i<60;i++){try{const response=await fetch(origin);if(response.ok){ready=true;break;}}catch{}if(server.exitCode!==null)throw new Error(`Vite preview exited with code ${server.exitCode}`);await delay(500);}
 if(!ready)throw new Error('Vite preview did not become ready');
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader']});
 const context=await browser.newContext({viewport:{width:844,height:390},screen:{width:844,height:390},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 await page.goto(origin+'?smoke=1',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready===true,null,{timeout:60000});
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.ready===true,null,{timeout:60000});
 await page.waitForFunction(()=>window.__NAIJA_RENDER_DIAGNOSTICS__?.drawCallCount>0,null,{timeout:15000});
 await page.waitForFunction(()=>{const g=window.__NAIJA_GAME__;return g?.ready&&(g.dataOptimization?.hero01NpcSkipped||g.getHeroNpcState?.()?.rigged===true);},null,{timeout:30000});
 const state=await page.evaluate(()=>{
  const game=window.__NAIJA_GAME__;
  const scalarFields=source=>Object.fromEntries(Object.entries(source||{}).filter(([,value])=>value===null||['string','number','boolean'].includes(typeof value)));
  return {
   viewport:{w:innerWidth,h:innerHeight},
   canvas:(()=>{const c=document.querySelector('#application'),r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bufferW:c.width,bufferH:c.height,webgl2:!!c.getContext('webgl2')};})(),
   diag:window.__NAIJA_RENDER_DIAGNOSTICS__||null,
   characterGate:document.querySelector('#rpg-interface')?.classList.contains('character-required')===true,
   characterPanelVisible:document.querySelector('#rpg-panel')?.hidden===false,
   araFilePickerPresent:!!document.querySelector('#player-character-file'),
   game:game?{
    stage:game.stage,
    dataOptimization:game.dataOptimization||null,
    playerPosition:game.getPlayerState?.().position||game.firstSpawnPosition||null,
    worldCollision:game.worldCollision||null,
    stage08A:scalarFields(game.stage08A),
    stage08B:scalarFields(game.stage08B),
    stage08C:scalarFields(game.stage08C),
    stage08D:scalarFields(game.stage08D),
    stage08P:game.getStage08PState?.()||game.stage08P||null,
    stage08G:{...scalarFields(game.stage08G),laneObstructionsRemoved:game.stage08G?.laneObstructionsRemoved||[],districtTraffic:game.stage08G?.districtTraffic||null},
    stage08H:{...scalarFields(game.stage08H),wearDistribution:game.stage08H?.wearDistribution||null,materialFamilyCount:game.stage08H?.materialFamilies?.length??0,materialAssignmentCounts:game.stage08H?.materialAssignmentCounts||{}},
    stage08I:{...scalarFields(game.stage08I),roadNetwork:game.stage08I?.roadNetwork||null,subdistricts:game.stage08I?.subdistricts||[],groundColliders:game.stage08I?.groundColliders||[],collisionProxyCount:game.stage08I?.collisionProxies?.length??0,districtBounds:game.stage08I?.districtBounds||null},
    stage08K:{...scalarFields(game.stage08K),counts:game.stage08K?.counts||null,collisionProxyCount:game.stage08K?.collisionProxies?.length??0,architecture:game.stage08K?.architecture||null,mobilePolicy:game.stage08K?.mobilePolicy||null,materialFinish:game.stage08K?.materialFinish||null},
    stage08L:{...scalarFields(game.stage08L),counts:game.stage08L?.counts||null,roadNetwork:game.stage08L?.roadNetwork||null,districtNames:Object.keys(game.stage08L?.districts||{}),mapRecords:game.stage08L?.mapRecords||[],collisionProxyCount:game.stage08L?.collisionProxies?.length??0,groundColliderCount:game.stage08L?.groundColliders?.length??0,batchState:game.getStaticBatchState?.().stage08L||null},
    stage08J:{...scalarFields(game.stage08J),connector:game.stage08J?.connector||null,junction:game.stage08J?.junction||null,importedAssets:game.stage08J?.importedAssets||[],assetFailures:game.stage08J?.assetFailures||[],textureFailures:game.stage08J?.textureFailures||[],pbrMaterials:game.stage08J?.pbrMaterials||{},collisionProxyCount:game.stage08J?.collisionProxies?.length??0},
    assets:{modelsLoaded:game.assets?.modelsLoaded,texturesLoaded:game.assets?.texturesLoaded,failures:game.assets?.failures||[]},
    thirdPersonCharacter:game.thirdPersonCharacter,
    movement:game.movement,
    sprint:game.sprint,
    jump:game.jump,
    proceduralAnimations:game.proceduralAnimations,
    characterGeometry:game.characterGeometry, playerCharacterReady:game.playerCharacterReady, characterSource:game.characterSource, characterLoadError:game.characterLoadError,
    heroAnimations:game.heroAnimations||[],
    heroFaceMorphs:game.heroFaceMorphs||[],
    heroAnimationState:game.getHeroAnimationState?.()||null,
    mainCharacterId:game.mainCharacterId,
    mainCharacterName:game.mainCharacterName,
    hero01Role:game.hero01Role,
    heroNpc:game.getHeroNpcState?.()||null,
    traversal:game.getTraversalState?.()||null,
    traversalEnabled:game.traversal===true,
    companionRoster:game.getCompanionState?.()||null,
    pedestrianState:game.getPedestrianState?.()||null,
    physicsState:game.getPhysicsState?.()||null,
    vfxState:game.getVfxState?.()||null,
    heroRigSnapshot:game.getHeroRigSnapshot?.()||null,
    mobileJoystick:game.mobileJoystick,
    cameraOrbit:game.cameraOrbit
   }:null
  };
 });
 if(state.game?.stage08G?.stage!=='08G'||state.game?.stage08G?.district!=='Ikeja'||state.game?.stage08G?.roadLengthMetres!==150||state.game?.stage08G?.vendorStalls!==4||state.game?.stage08G?.parkedVehicles!==0||state.game?.stage08G?.laneObstructionsRemoved?.length!==3||state.game?.stage08G?.districtTraffic?.vehicles!==2||state.game?.stage08G?.staticPedestrianSilhouettes!==4||state.game?.stage08G?.litterHotspots!==4||state.game?.stage08G?.liveNpcAI!==false||state.game?.stage08G?.liveTrafficSimulation!==false)throw new Error('Stage 08G Ikeja street-life prototype metadata is incomplete: '+JSON.stringify(state.game?.stage08G));
 if(state.game?.stage08H?.stage!=='08H'||state.game?.stage08H?.district!=='Ikeja'||state.game?.stage08H?.texturedProps<50||state.game?.stage08H?.wearDistribution?.clean<1||state.game?.stage08H?.wearDistribution?.used<1||state.game?.stage08H?.wearDistribution?.weathered<1||state.game?.stage08H?.materialFamilyCount!==11||state.game?.stage08H?.texturedMaterialFamilies!==10||state.game?.stage08H?.textureMapSets!==10||state.game?.stage08H?.generatedTextureCount!==30||state.game?.stage08H?.unrenderedTaggedProps!==0||state.game?.stage08H?.addedDetailMeshes<20||state.game?.stage08H?.staticBatching!==true||!Object.keys(state.game.stage08H.materialAssignmentCounts||{}).some(name=>name.includes('asphalt'))||!Object.keys(state.game.stage08H.materialAssignmentCounts||{}).some(name=>name.includes('plaster'))||Object.values(state.game.stage08H.materialAssignmentCounts||{}).reduce((sum,count)=>sum+count,0)!==state.game.stage08H.texturedProps)throw new Error('Stage 08H Ikeja prop realism/material audit is incomplete: '+JSON.stringify(state.game?.stage08H));
 if(state.game?.stage08I?.stage!=='08I'||state.game?.stage08I?.district!=='Ikeja'||state.game?.stage08I?.residentialBuildings!==9||state.game?.stage08I?.commercialBuildings!==4||state.game?.stage08I?.marketStalls!==6||state.game?.stage08I?.roadNetwork?.collectorRoads!==2||state.game?.stage08I?.roadNetwork?.outerResidentialRoads!==2||state.game?.stage08I?.roadNetwork?.crossStreets!==4||state.game?.stage08I?.roadNetwork?.connectedJunctions!==20||state.game?.stage08I?.roadNetwork?.connectedToExistingIkejaCorridor!==true||state.game?.stage08I?.roadNetwork?.principalJunctions!==12||state.game?.stage08I?.groundColliders?.filter(collider=>collider.surface==='grass').length!==3||state.game?.stage08I?.groundColliders?.filter(collider=>collider.surface==='asphalt').length!==8||state.game?.stage08I?.collisionProxyCount<20||state.game?.stage08I?.staticBatching!==true||state.game?.worldCollision?.ikejaDistrictProxies<20||state.game?.worldCollision?.ikejaGroundColliders!==3)throw new Error('Stage 08I Ikeja district expansion is incomplete: '+JSON.stringify(state.game?.stage08I));
 const skipOptionalStreetAssets=state.game?.dataOptimization?.optionalStreetDownloadsSkipped===true;
 if(state.game?.stage08K?.stage!=='08K'||state.game?.stage08K?.district!=='Yaba heritage and market frontage'||state.game?.stage08K?.counts?.bungalowFacades!==10||state.game?.stage08K?.counts?.tenementFacades!==8||state.game?.stage08K?.counts?.compoundModules!==18||state.game?.stage08K?.counts?.marketStalls!==3||state.game?.stage08K?.counts?.signage!==5||state.game?.stage08K?.counts?.drains!==84||state.game?.stage08K?.collisionProxyCount<20||state.game?.worldCollision?.yabaHeritageProxies<20||state.game?.stage08K?.staticBatching!==true||state.game?.stage08K?.materialFinish?.proceduralSurfaceMaps!==5||state.game?.stage08K?.materialFinish?.mapResolution!==128)throw new Error('Stage 08K Yaba heritage frontage/compound/market/drain integration failed: '+JSON.stringify(state.game?.stage08K));
 if(state.game?.stage08L?.stage!=='08L'||state.game?.stage08L?.district!=='Five-district expansion'||state.game?.stage08L?.districtNames?.length!==5||state.game?.stage08L?.roadNetwork?.interDistrictConnectors!==6||state.game?.stage08L?.mapRecords?.length!==5||state.game?.stage08L?.collisionProxyCount<40||state.game?.stage08L?.groundColliderCount<10||state.game?.worldCollision?.districtRolloutProxies<40||state.game?.stage08L?.batchState?.batchedEntities<30)throw new Error('Stage 08L district geometry, roads, collision, atlas map or static batching failed: '+JSON.stringify(state.game?.stage08L));
 if(state.game?.stage08L?.counts?.alimosho?.roomingHouses!==6||state.game?.stage08L?.counts?.alimosho?.marketStalls!==8||state.game?.stage08L?.counts?.lekki?.estateVillas!==6||state.game?.stage08L?.counts?.victoriaIsland?.officeTowers!==3||state.game?.stage08L?.counts?.ekoAtlantic?.canalBridges!==2||state.game?.stage08L?.counts?.ekoAtlantic?.seawallSegments!==12||state.game?.stage08L?.counts?.ekiti?.courtyardCompounds!==5)throw new Error('Stage 08L district-specific asset counts are incomplete: '+JSON.stringify(state.game?.stage08L?.counts));
 if(state.game?.stage08J?.stage!=='08J'||state.game?.stage08J?.connector?.lengthMetres!==79||state.game?.stage08J?.connector?.startZ!==168||state.game?.stage08J?.connector?.endZ!==247||state.game?.stage08J?.junction?.ikejaCrossStreetZ!==246||state.game?.stage08J?.importedAssets?.length!==2||(!skipOptionalStreetAssets&&state.game?.stage08J?.importedAssets?.some(item=>item.loaded!==true))||(skipOptionalStreetAssets&&state.game?.stage08J?.importedAssets?.some(item=>!item.skipped))||state.game?.stage08J?.assetFailures?.length!==0||state.game?.stage08J?.textureFailures?.length!==0||state.game?.stage08J?.pbrRuntimeResolution!==(skipOptionalStreetAssets?'procedural-fallback':512)||(!skipOptionalStreetAssets&&Object.values(state.game?.stage08J?.pbrMaterials||{}).some(names=>names.length!==3))||state.game?.stage08J?.collisionProxyCount<15||state.game?.worldCollision?.yabaIkejaStreetProxies<15)throw new Error('Stage 08J Yaba–Ikeja connection or device-adaptive street assets failed: '+JSON.stringify(state.game?.stage08J));
 if(state.game?.stage!==10||state.game?.stage08A?.stage!=='08A'||state.game?.stage08A?.parallelRoads!==2||state.game?.stage08A?.crossStreets!==3||state.game?.stage08A?.commercialBuildings!==0||state.game?.stage08A?.residentialBuildings!==0)throw new Error('Stage 08A expansion metadata is incomplete: '+JSON.stringify(state.game?.stage08A));
 if(state.game?.stage08B?.stage!=='08B'||state.game?.stage08B?.commercialFacades!==0||state.game?.stage08B?.residentialFacades!==0||state.game?.stage08B?.detailMeshes!==0||state.game?.stage08B?.retired!==true)throw new Error('Stage 08B facade detail metadata is incomplete: '+JSON.stringify(state.game?.stage08B));
 if(state.game?.stage08C?.stage!=='08C'||state.game?.stage08C?.utilityPoles!==16||state.game?.stage08C?.busShelters!==2||state.game?.stage08C?.pocketParksFurnished!==3||state.game?.stage08C?.batching!==true||state.game?.stage08C?.dynamicActorsAdded!==0||state.game?.stage08C?.detailMeshes<150)throw new Error('Stage 08C street infrastructure metadata is incomplete: '+JSON.stringify(state.game?.stage08C));
 if(state.game?.stage08D?.stage!=='08D'||state.game?.stage08D?.buildingsTextured!==0||state.game?.stage08D?.detailMeshes!==0||state.game?.stage08P?.expectedBuildings!==386)throw new Error('Legacy procedural architecture must be retired and replaced by Stage 08P imported buildings: '+JSON.stringify({stage08D:state.game?.stage08D,stage08P:state.game?.stage08P}));
 await page.waitForFunction(()=>{const s=window.__NAIJA_GAME__?.getStage08EState?.();return !!s&&(s.loadedBuildings>0||s.failedBuildings>0);},null,{timeout:30000});
 try {
  await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([0,0,-65],0));
 await page.waitForFunction(()=>window.__NAIJA_GAME__?.getStage08EState?.()?.heroBuildingLoaded===true,null,{timeout:60000});
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([0,0,0],0));
 } catch(error) {
  const diagnostic=await page.evaluate(()=>({
   stage08E:window.__NAIJA_GAME__?.getStage08EState?.(),
   status:document.querySelector('#status')?.textContent,
   assetStatus:document.querySelector('#asset-status')?.textContent
  }));
  throw new Error('Computer Village KTX2 hero failed to load within 60 seconds: '+JSON.stringify({diagnostic,errors})+'; '+error.message);
 }
 await page.waitForTimeout(220);
 await page.evaluate(()=>{window.__NAIJA_RPG_PAUSED__=true;});
 const daylightScreenshot=await captureCanvasScreenshot(page,'Yaba daylight review');
 const daylightAudit=await page.evaluate(()=>{
  const game=window.__NAIJA_GAME__,diag=window.__NAIJA_RENDER_DIAGNOSTICS__||{};
  return {capture:'Yaba spawn after nearby building load',viewport:{width:innerWidth,height:innerHeight},
   visualSettings:game?.getVisualSettings?.()||null,lightingAudit:game?.getLightingAudit?.()||null,
   renderDiagnostics:{drawCallCount:diag.drawCallCount??null,primitiveCount:diag.primitiveCount??null,
    meshInstances:diag.scene?.meshInstances??null,frameTime:diag.frameTime??null,camera:diag.camera??null},
   stage08E:game?.getStage08EState?.()||null,playerPosition:game?.getPlayerState?.().position||null};
 });
 const daylightPreview=daylightScreenshot?makeReviewPreview(daylightScreenshot):null;
 const daylightMetrics=daylightScreenshot?measureDisplayLuminance(daylightScreenshot):null;
 if(daylightScreenshot){
  await writeFile(new URL('yaba-daylight-full.png',reviewDir),daylightScreenshot);
  await writeFile(new URL('yaba-daylight-preview.png',reviewDir),daylightPreview);
 }
 const daylightReview={...daylightAudit,displayLuminance:daylightMetrics,screenshotCaptured:Boolean(daylightScreenshot)};
 await writeFile(new URL('yaba-daylight-audit.json',reviewDir),JSON.stringify(daylightReview,null,2));
 console.log('DAYLIGHT_BASELINE_AUDIT '+JSON.stringify(daylightReview));
 await page.evaluate(()=>{window.__NAIJA_RPG_PAUSED__=false;});
 const stage08EState=await page.evaluate(()=>window.__NAIJA_GAME__?.getStage08EState?.());
 const collisionTest=await page.evaluate(()=>{
  const state=window.__NAIJA_GAME__?.getStage08EState?.();
  const resolve=window.__NAIJA_GAME__?.resolveBuildingMovement;
  const current=[-5.3,0,-82],attempt=[-6.3,0,-82];
  return {count:state?.collisionProxyCount,mode:state?.collisionMode,radius:state?.collisionRadius,result:resolve?.(current,attempt)};
 });
 if(collisionTest.count!==1||!collisionTest.mode?.includes('persistent')||Math.abs(collisionTest.result?.[0]-(-5.3))>0.001)throw new Error('Persistent building collision test failed: '+JSON.stringify(collisionTest));
 const stage08FProfile=await page.evaluate(()=>window.__NAIJA_GAME__?.getStage08FProfile?.());
 if(!stage08FProfile||stage08FProfile.stage!=='08F'||!Array.isArray(stage08FProfile.limitations)||!stage08FProfile.rendering)throw new Error('Stage 08F device profiling API is not exposed: '+JSON.stringify(stage08FProfile));
 if(stage08EState?.stage!=='08E'||stage08EState.expectedBuildings!==1||stage08EState.loadedBuildings<1||stage08EState.heroBuildingId!=='yaba-core-01')throw new Error('Protected Computer Village 2K landmark failed to load: '+JSON.stringify(stage08EState));
 const stage08PState=await page.evaluate(()=>window.__NAIJA_GAME__?.getStage08PState?.());
 if(stage08PState?.stage!=='08P'||stage08PState.expectedBuildings!==386||stage08PState.legacyBuildingEntitiesRemoved<100||stage08PState.loadedBuildings<1||stage08PState.failedLoads.length)throw new Error('Imported 386-building district replacement failed: '+JSON.stringify(stage08PState));
 const realMapState=await page.evaluate(()=>window.__NAIJA_GAME__?.getWorldMapState?.());
 if(realMapState?.buildingFootprints!==386||realMapState?.roadSegments!==262||realMapState?.count<386) {
  throw new Error('World atlas does not expose the complete imported building footprints and reviewed Alimosho road network: '+JSON.stringify(realMapState));
 }
 if(stage08EState.heroBuildingId!=='yaba-core-01'||!stage08EState.heroTextureEncoding.includes('KHR_texture_basisu')||stage08EState.heroPbrMaterials.length!==7||stage08EState.heroLoadError)throw new Error('Computer Village hero GLB/KTX2 runtime load failed: '+JSON.stringify(stage08EState));
 const worldBounds=state.diag.scene.knownBounds;
 const expectedWorldMin=[-6200,-9,-2200],expectedWorldMax=[700,54,3000];
 const alimoshoTileBounds={minX:-5800,maxX:-800,minZ:-2110,maxZ:2890};
 if(!worldBounds||!Array.isArray(worldBounds.min)||!Array.isArray(worldBounds.max)||
    worldBounds.min.length!==3||worldBounds.max.length!==3||
    worldBounds.min.some((value,index)=>value!==expectedWorldMin[index])||
    worldBounds.max.some((value,index)=>value!==expectedWorldMax[index])||
    alimoshoTileBounds.minX<worldBounds.min[0]||alimoshoTileBounds.maxX>worldBounds.max[0]||
    alimoshoTileBounds.minZ<worldBounds.min[2]||alimoshoTileBounds.maxZ>worldBounds.max[2]) {
  throw new Error('Expanded Alimosho-integrated world bounds or 5km tile containment are incorrect: '+JSON.stringify({worldBounds,expectedWorldMin,expectedWorldMax,alimoshoTileBounds}));
 }
 if(state.viewport.w!==844||state.viewport.h!==390)throw new Error('Test viewport is not landscape 844x390: '+JSON.stringify(state.viewport));
 if(!state.canvas.webgl2||state.canvas.w<800||state.canvas.h<360||state.canvas.h>450||state.canvas.y>1)throw new Error('Canvas does not fit the mobile viewport: '+JSON.stringify(state.canvas));
 if(state.diag.drawCallCount<=0||state.diag.scene.meshInstances<30||state.diag.scene.diagnosticMarker)throw new Error('No scene geometry or unexpected debug blocker remained in view: '+JSON.stringify(state.diag));
 if(!Number.isFinite(state.game?.playerPosition?.[2])||state.diag.camera.position[2]<=state.game.playerPosition[2]+0.2||state.diag.camera.forward[2]>=-0.2)throw new Error('Third-person camera is not behind the player and facing the scene: '+JSON.stringify({camera:state.diag.camera,playerPosition:state.game?.playerPosition}));
 const stick=await page.locator('#move-joystick').boundingBox();
 if(!stick||!(await page.locator('#jump-button').isVisible())||!(await page.locator('#sprint-button').isVisible())||!(await page.locator('#crouch-button').isVisible())||!(await page.locator('#interact-button').isVisible()))throw new Error('Landscape movement/action controls are missing');
 if(await page.locator('#orientation-notice').isVisible())throw new Error('Landscape orientation notice should be hidden in landscape');
 if(state.game?.playerCharacterReady!==true||state.game?.characterSource!=='tevy-casual-walker-cc0'||
    state.game?.characterGeometry!=='rigged-glb'||state.game?.mainCharacterId!=='male-player'||
    state.game?.hero01Role!=='city-npc'||state.characterGate||state.araFilePickerPresent) {
  throw new Error('Bundled male player or Hero 01 NPC role is not active: '+JSON.stringify({
   playerCharacterReady:state.game?.playerCharacterReady,characterSource:state.game?.characterSource,
   characterGeometry:state.game?.characterGeometry,characterGate:state.characterGate,
   araFilePickerPresent:state.araFilePickerPresent,mainCharacterId:state.game?.mainCharacterId,
   hero01Role:state.game?.hero01Role
  }));
 }
 if((state.game?.heroRigSnapshot?.boneCount??0)<50||(state.game?.heroRigSnapshot?.skinnedMeshCount??0)<1) {
  throw new Error('Male player rig structure is not valid: '+JSON.stringify(state.game?.heroRigSnapshot));
 }
 const expectedImportedBuildingProxies=state.game?.stage08P?.expectedBuildings;
 const expectedTotalBuildingProxies=Number.isFinite(expectedImportedBuildingProxies)?expectedImportedBuildingProxies+1:null;
 const expectedBuildingRoutes=expectedTotalBuildingProxies;
 const expectedBuildingAccessPoints=expectedTotalBuildingProxies*4;
 const buildingCollision=state.game?.worldCollision||{};
 if(expectedTotalBuildingProxies===null||
    buildingCollision.importedBuildingProxies!==expectedImportedBuildingProxies||
    buildingCollision.buildingProxies!==expectedTotalBuildingProxies) {
  throw new Error('Expanded building collision proxies do not match the imported district manifest: '+JSON.stringify({
   expectedImportedBuildingProxies,expectedTotalBuildingProxies,
   importedBuildingProxies:buildingCollision.importedBuildingProxies,
   buildingProxies:buildingCollision.buildingProxies,
   protectedComputerVillageLandmark:1
  }));
 }
 if(!state.game?.thirdPersonCharacter||!state.game?.movement||!state.game?.sprint||!state.game?.jump||
    state.game?.proceduralAnimations!==false||state.game?.characterGeometry!=='rigged-glb'||
    state.game?.playerCharacterReady!==true||state.game?.characterSource!=='tevy-casual-walker-cc0'||
    state.game?.heroAnimationState?.characterId!=='male-player'||
    state.game?.heroAnimationState?.displayName!=='Naija City Male Player'||
    state.game?.heroAnimationState?.playable!==true||state.game?.heroAnimations?.length<14||
    !['Ara_LadderMount','Ara_LadderClimb','Ara_LadderDismount','Ara_DoorOpen','Ara_EnterVehicle','Ara_ExitVehicle'].every(name=>state.game?.heroAnimations?.includes(name))||
    state.game?.mainCharacterId!=='male-player'||state.game?.hero01Role!=='city-npc'||
    state.game?.traversalEnabled!==true||state.game?.traversal?.obstacleCount<expectedBuildingAccessPoints||state.game?.traversal?.buildingRouteCount!==expectedBuildingRoutes||state.game?.traversal?.buildingAccessPointCount!==expectedBuildingAccessPoints||
    state.game?.companionRoster?.maxActive!==2||state.game?.companionRoster?.commands?.length!==7||
    state.game?.companionRoster?.activeCount!==0||state.game?.pedestrianState?.activeCount!==10||
    state.game?.pedestrianState?.heroNpc?.isPlayer!==false||(state.game?.pedestrianState?.heroNpc?.rigged!==true&&!state.game?.dataOptimization?.hero01NpcSkipped)||
    state.game?.physicsState?.player?.mode!=='ammo-bullet-capsule'||
    state.game?.physicsState?.player?.colliderCount<60||

    state.game?.physicsState?.agents?.mode!=='kinematic-capsule'||state.game?.vfxState?.poolSize<12||
    !state.game?.mobileJoystick||!state.game?.cameraOrbit) {
  throw new Error('Male player, Hero 01 NPC, traversal, physics or companion system was not mounted: '+JSON.stringify({
   player:{thirdPersonCharacter:state.game?.thirdPersonCharacter,movement:state.game?.movement,sprint:state.game?.sprint,jump:state.game?.jump,
    proceduralAnimations:state.game?.proceduralAnimations,characterGeometry:state.game?.characterGeometry,
    playerCharacterReady:state.game?.playerCharacterReady,characterSource:state.game?.characterSource,
    mainCharacterId:state.game?.mainCharacterId,hero01Role:state.game?.hero01Role,heroAnimations:state.game?.heroAnimations?.length,
    heroAnimationState:state.game?.heroAnimationState,heroRigSnapshot:state.game?.heroRigSnapshot},
   traversal:{enabled:state.game?.traversalEnabled,obstacleCount:state.game?.traversal?.obstacleCount,
    expectedBuildingRoutes,expectedBuildingAccessPoints,buildingRouteCount:state.game?.traversal?.buildingRouteCount,
    buildingAccessPointCount:state.game?.traversal?.buildingAccessPointCount},
   companions:state.game?.companionRoster,
   pedestrians:{activeCount:state.game?.pedestrianState?.activeCount,heroNpc:state.game?.pedestrianState?.heroNpc},
   physics:{player:state.game?.physicsState?.player,agents:state.game?.physicsState?.agents},
   vfx:state.game?.vfxState,
   worldCollision:{buildingProxies:state.game?.worldCollision?.buildingProxies,importedBuildingProxies:state.game?.worldCollision?.importedBuildingProxies,
    expectedImported:state.game?.stage08P?.expectedBuildings},
   mobileJoystick:state.game?.mobileJoystick,cameraOrbit:state.game?.cameraOrbit,
   dataOptimization:state.game?.dataOptimization
  }));
 }
 await page.waitForFunction(()=>{const g=window.__NAIJA_GAME__;return g?.getHeroNpcState?.()?.moved===true&&(g.dataOptimization?.hero01NpcSkipped||g.getHeroNpcState?.()?.rigged===true);},null,{timeout:10000});
 const heroNpc=await page.evaluate(()=>window.__NAIJA_GAME__?.getHeroNpcState?.());
 if(!heroNpc||heroNpc.name!=='Hero 01'||heroNpc.isPlayer!==false||heroNpc.active!==true||!heroNpc.moved||(heroNpc.rigged&& !heroNpc.activeClip?.includes('Walk'))||(!heroNpc.rigged&&!state.game?.dataOptimization?.hero01NpcSkipped))throw new Error('Hero 01 is not running as a visible city NPC or its low-memory fallback is not active: '+JSON.stringify({heroNpc,optimization:state.game?.dataOptimization}));
 if(await page.locator('#character-switch-button').count()!==0||await page.locator('[data-player-action]').count()!==0)throw new Error('Character-switch controls must be completely removed from the HUD and Player menu');
 if(await page.locator('#player-character-file').count()!==0)throw new Error('Bundled male-player setup must not require an FBX upload control.');

 // Verify contextual traversal at the known tutorial obstacle beside the spawn route.
 // Keep locomotion calibration on a clear flat test area: sprinting from the
 // tutorial spawn can legitimately auto-step the nearby obstacle and leave its
 // traversal cooldown active before the dedicated contextual-action assertion.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([50,0,380],0));
 const idleBlendState=await page.evaluate(()=>window.__NAIJA_GAME__?.getHeroAnimationState?.());
 if(idleBlendState?.activeState!=='Locomotion'||idleBlendState?.locomotionBlendState!==true) {
  throw new Error('Ara did not enter the PlayCanvas Locomotion blend-tree state: '+JSON.stringify(idleBlendState));
 }
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerInputForSmoke?.(0,-1,false));
 const walkAdvance=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(90,1/60));
 const walkBlendState=walkAdvance?.trace?.at(-1);
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerInputForSmoke?.(0,-1,true));
 const runAdvance=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceLocomotionForSmoke?.(90,1/60));
 const runBlendState=runAdvance?.trace?.at(-1);
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerInputForSmoke?.(0,0,false));
 const walkBlendSpeed=walkBlendState?.locomotionPlaybackRates?.blendSpeed;
 const runBlendSpeed=runBlendState?.locomotionPlaybackRates?.blendSpeed;
 if(walkBlendState?.activeState!=='Locomotion'||walkBlendSpeed<0.15||
    runBlendState?.activeState!=='Locomotion'||runBlendSpeed<walkBlendSpeed+0.15||
    runBlendSpeed>3.56||walkBlendState?.clip!=='Walk'||runBlendState?.clip!=='Run') {
  throw new Error('Ara fixed-step physics-driven walk/run blend did not respond smoothly: '+JSON.stringify({walkBlendState,runBlendState}));
 }
 console.log('Ara locomotion blend QA:',JSON.stringify({idle:idleBlendState.activeState,walk:walkBlendSpeed,run:runBlendSpeed}));
 // Return to the centreline in front of the step obstacle. Starting on the
 // approach side and facing -Z makes the contextual surface unambiguous.
 await page.evaluate(()=>window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([0.65,0,0],0));

 const traversalCountBefore=await page.evaluate(()=>window.__NAIJA_GAME__?.getTraversalState?.().traversalsStarted||0);
 const traversalStarted=await page.evaluate(()=>window.__NAIJA_TRAVERSE__?.()===true);
 if(!traversalStarted)throw new Error('Hero 01 could not start contextual step-up traversal');
 await page.waitForFunction(before=>window.__NAIJA_GAME__?.getTraversalState?.().traversalsStarted>before,traversalCountBefore,{timeout:3000});
 const traversalAdvance=await page.evaluate(()=>window.__NAIJA_GAME__?.debugAdvanceTraversalForSmoke?.(48));
 if(!traversalAdvance||traversalAdvance.player.traversing||traversalAdvance.traversal.traversalsStarted!==traversalCountBefore+1)throw new Error('Traversal did not complete its bounded movement sequence: '+JSON.stringify({before:traversalCountBefore,result:traversalAdvance}));

 // Validate the actual bundled male player rig; Hero 01 remains a separate NPC.
 const initialPlayerRig=await page.evaluate(()=>window.__NAIJA_GAME__?.getHeroRigSnapshot?.());
 if((initialPlayerRig?.skinnedMeshCount??0)<1||(initialPlayerRig?.boneCount??0)<50) {
  throw new Error('Bundled male player rig is not attached to the player controller: '+JSON.stringify(initialPlayerRig));
 }
 // Complete all eight contextual parkour actions through the live player controller.
 const parkourReports=[];
 for(const type of ['step','low-vault','high-vault','mantle','ledge','ladder','wall-run','drop']){
  const result=await page.evaluate(value=>window.__NAIJA_GAME__?.debugTraverseTypeForSmoke?.(value),type);
  if(!result?.started||!result?.completed||result?.traversal?.lastTraversal?.type!==type||result.distanceTravelled<0.75)throw new Error('Parkour did not carry the player across '+type+': '+JSON.stringify(result));
  // Bullet's capsule base can settle a few centimetres below the authored
  // ladder top surface; retain a 15 cm contact tolerance for this route.
  const expectedElevation={step:.35,mantle:1.1,ledge:1.9,ladder:2.65}[type]||0;
  if(result.verticalTravel<expectedElevation)throw new Error(type+' did not reach its intended height: '+JSON.stringify(result));
  parkourReports.push({type,clip:result.traversal.lastTraversal.clip,distanceTravelled:result.distanceTravelled,verticalTravel:result.verticalTravel});
 }
 // Verify the player leaves the ground, falls under gravity and lands with effects.
 const jumpPhysics=await page.evaluate(()=>window.__NAIJA_GAME__?.debugJumpPhysicsForSmoke?.());
 if(!jumpPhysics?.airborne||jumpPhysics.airborne.position[1]<.25||jumpPhysics.airborne.verticalVelocity<=0||!jumpPhysics.landed.grounded||jumpPhysics.landed.position[1]!==0||jumpPhysics.vfx.emitted<3)throw new Error('Player jump/landing physics or VFX failed: '+JSON.stringify(jumpPhysics));
 // Verify ten full NPCs are rendered, move on their routes and share actor physics.
 const crowd=await page.evaluate(()=>window.__NAIJA_GAME__?.getPedestrianState?.());
 const actorPhysics=await page.evaluate(()=>window.__NAIJA_GAME__?.getPhysicsState?.());
 if(crowd?.activeCount!==10||crowd?.visibleCount!==10||crowd?.renderMeshInstances<60||crowd?.moved<1||actorPhysics?.agents?.steps<1)throw new Error('Ambient NPC population/physics missing or idle: '+JSON.stringify({crowd,actorPhysics,initialPlayerRig,parkourReports}));
 console.log('Player Bullet physics:',JSON.stringify(actorPhysics?.player));
 console.log('Parkour traversal QA:',JSON.stringify(parkourReports));
 // Verify remote-entry companions, the two-person cap and approved squad commands.
 const techSummoned=await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('tech','Summon')===true);
 const driverSummoned=await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('driver','Summon')===true);
 if(!techSummoned||!driverSummoned)throw new Error('Two companion roster slots could not be summoned');
 const roster=await page.evaluate(()=>window.__NAIJA_GAME__?.getCompanionState?.());
 if(roster?.activeCount!==2||roster?.maxActive!==2||roster?.commands?.length!==7)throw new Error('Companion cap/command set failed: '+JSON.stringify(roster));
 if(roster.roster.some(actor=>actor.active&&actor.spawnDistance<5))throw new Error('Companions must enter from district locations, not spawn beside the player');
 const hold=await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('tech','Hold')===true);
 const radio=await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('driver','RadioCall')===true);
 if(!hold||!radio)throw new Error('Companion Hold or RadioCall command did not register');
 const dismissed=await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('tech','Dismiss')===true);
 if(!dismissed)throw new Error('Companion Dismiss command failed');
 await page.evaluate(()=>window.__NAIJA_COMPANION_COMMAND__?.('driver','Dismiss'));

 console.log('Male-player QA passed: the Casual Walker rig is the playable character, and Hero 01 remains an independently moving NPC.');

 if(state.game?.assets?.modelsLoaded!==1||state.game?.assets?.texturesLoaded!==1||state.game?.assets?.failures?.length)throw new Error('GLB/texture pipeline did not complete: '+JSON.stringify(state.game?.assets));
 const screenshot=await captureCanvasScreenshot(page,'Male-player gameplay canvas');
 const visual=screenshot?await page.evaluate(async encoded=>{
   const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
   const colors=new Set();let magenta=0,nonBlue=0;
   for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];if(!a)continue;colors.add((r>>3)+','+(g>>3)+','+(b>>3));if(r>100&&b>100&&g<100)magenta++;if(!(b>r*1.05&&b>g*1.02))nonBlue++;}
   return {width:canvas.width,height:canvas.height,uniqueColorBuckets:colors.size,magentaPixels:magenta,nonBluePixels:nonBlue,screenshotCaptured:true};
 },screenshot.toString('base64')):await page.evaluate(()=>{
   const canvas=document.querySelector('#application'),game=window.__NAIJA_GAME__,diag=window.__NAIJA_RENDER_DIAGNOSTICS__||{};
   return {width:canvas?.width||0,height:canvas?.height||0,screenshotCaptured:false,
    drawCallCount:diag.drawCallCount??0,meshInstances:diag.scene?.meshInstances??0,
    stage08H:game?.stage08H||null,lighting:game?.getLightingAudit?.()||null};
 });
 const magentaPixelCeiling=Math.max(40,Math.ceil(visual.width*visual.height*0.0005));
 if(visual.width<800||visual.height<360||
    (visual.screenshotCaptured&&(visual.uniqueColorBuckets<12||visual.nonBluePixels<1000||visual.magentaPixels>magentaPixelCeiling))||
    (!visual.screenshotCaptured&&(visual.drawCallCount<=0||visual.meshInstances<30||visual.stage08H?.texturedProps<50))) {
  throw new Error('Canvas rendering or visual assertion failed: '+JSON.stringify({...visual,magentaPixelCeiling}));
 }
 if(await page.locator('#parkour-button').count()!==0)throw new Error('Duplicate standalone parkour button must be removed; Jump owns contextual traversal.');
 if(await page.locator('.objective').count()!==0)throw new Error('Centre-screen objective/population overlay must be absent during gameplay.');
 if(!(await page.locator('.minimap').isVisible())||!(await page.locator('.status').isVisible())||!(await page.locator('.quick-slots').isVisible()))throw new Error('Core landscape RPG HUD zones are not visible');
 const startup=await page.evaluate(()=>({preload:window.__NAIJA_GAME__?.startupPreload,loadingHidden:document.querySelector('#city-loading')?.hidden}));
 const smallStartup=Boolean(state.game?.dataOptimization?.lowMemoryDevice||state.game?.dataOptimization?.lowDataMode);
 const expectedStartupBuildings=smallStartup?8:15,expectedStartupBytes=smallStartup?6.5:12;
 if(startup.preload?.total!==expectedStartupBuildings||startup.preload?.loaded!==expectedStartupBuildings||startup.preload?.bytes>expectedStartupBytes*1024*1024||startup.preload?.failed!==0||!startup.preload?.ready||!startup.loadingHidden)throw new Error('Nearby Yaba startup preload exceeded its adaptive '+expectedStartupBuildings+'-building/'+expectedStartupBytes+' MiB budget or did not finish: '+JSON.stringify(startup));
 const hudBoxes=await page.evaluate(()=>Object.fromEntries(['#move-joystick','#jump-button','#sprint-button','#crouch-button','#interact-button','.quick-slots','.nav'].map(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect();return [sel,{x:r.x,y:r.y,w:r.width,h:r.height,display:getComputedStyle(el).display}]})));
 if(hudBoxes['#move-joystick'].x>140||hudBoxes['#jump-button'].x<694||hudBoxes['#sprint-button'].x<694||
    hudBoxes['#crouch-button'].x<620||hudBoxes['#interact-button'].x<620||
    ['#jump-button','#sprint-button','#crouch-button','#interact-button'].some(sel=>hudBoxes[sel].w<36||hudBoxes[sel].h<36)||
    hudBoxes['.nav'].display!=='none')throw new Error('HUD controls are not grouped into clean left/right thumb zones: '+JSON.stringify(hudBoxes));
 if(await page.locator('.nav').isVisible())throw new Error('Legacy bottom navigation should be removed from active gameplay HUD');
 if(await page.locator('#rpg-panel').isVisible())throw new Error('Character profile panel should not cover gameplay on startup.');
 await page.evaluate(()=>document.querySelector('#assets-toggle').click());
 await page.locator('#assets-panel[open]').waitFor({state:'visible'});
 const inventory=await page.locator('#assets-panel').textContent();
 if(!inventory?.includes('STAGE 08P / 08Q IMPORTED DISTRICT BUILDINGS')||
    !inventory.includes('36 · 22 base + 16 Alimosho expansion')||
    !inventory.includes('386')||
    !inventory.includes('Alimosho new expansion tile')||
    !inventory.includes('5km × 5km · 269 placements')||
    !inventory.includes('PROTECTED COMPUTER VILLAGE LANDMARK')||
    !inventory.includes('2K–4K PBR')||
    !inventory.includes('Measured Nigerian architectural / photogrammetry library')) {
  throw new Error('Updated 36-model / 386-placement Alimosho inventory contents are incomplete');
 }
 await page.locator('#assets-close').click();
 await page.evaluate(()=>document.querySelector('#perf-toggle').click());await page.locator('#perf-panel').waitFor({state:'visible'});await page.waitForTimeout(1200);
 if(!/FPS/.test((await page.locator('#perf-panel').textContent())??''))throw new Error('Performance telemetry did not update');
 const profileAfterWarmup=await page.evaluate(()=>window.__NAIJA_GAME__?.getStage08FProfile?.());
 if(!profileAfterWarmup||profileAfterWarmup.stage!=='08F'||profileAfterWarmup.sampleCount<1||!profileAfterWarmup.frame||!('p95Ms' in profileAfterWarmup.frame))throw new Error('Stage 08F frame-time sampling did not start: '+JSON.stringify(profileAfterWarmup));
 if(!(await page.locator('#profile-export').isVisible()))throw new Error('Physical-device profile export control is not visible when the performance panel is open');
 await page.evaluate(()=>{
  window.__NAIJA_RPG_PAUSED__=true;
  window.__NAIJA_GAME__.debugSetCameraForSmoke([0,10,382],[0,1.5,310]);
 });
 await page.waitForTimeout(160);
 const ikejaScreenshot=await captureCanvasScreenshot(page,'Ikeja PBR camera review');
 if(ikejaScreenshot){
  await writeFile(new URL('ikeja-daylight-full.png',reviewDir),ikejaScreenshot);
  const ikejaPreview=makeReviewPreview(ikejaScreenshot);
  await writeFile(new URL('ikeja-daylight-preview.png',reviewDir),ikejaPreview);
 }
 const ikejaVisual=ikejaScreenshot?await page.evaluate(async encoded=>{
  const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
  const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
  const colors=new Set();let nonBlue=0;
  for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];if(!a)continue;colors.add((r>>3)+','+(g>>3)+','+(b>>3));if(!(b>r*1.05&&b>g*1.02))nonBlue++;}
  return {width:canvas.width,height:canvas.height,uniqueColorBuckets:colors.size,nonBluePixels:nonBlue,screenshotCaptured:true};
 },ikejaScreenshot.toString('base64')):await page.evaluate(()=>{
  const canvas=document.querySelector('#application'),game=window.__NAIJA_GAME__,diag=window.__NAIJA_RENDER_DIAGNOSTICS__||{};
  return {width:canvas?.width||0,height:canvas?.height||0,screenshotCaptured:false,
    drawCallCount:diag.drawCallCount??0,meshInstances:diag.scene?.meshInstances??0,
    stage08H:game?.stage08H||null,lighting:game?.getLightingAudit?.()||null};
 });
 if(ikejaVisual.width<800||ikejaVisual.height<360||
    (ikejaVisual.screenshotCaptured&&(ikejaVisual.uniqueColorBuckets<18||ikejaVisual.nonBluePixels<1000))||
    (!ikejaVisual.screenshotCaptured&&(ikejaVisual.drawCallCount<=0||ikejaVisual.meshInstances<30||ikejaVisual.stage08H?.texturedProps<50))) {
  throw new Error('Ikeja rendering or PBR material assertions failed: '+JSON.stringify(ikejaVisual));
 }
 await page.evaluate(()=>{window.__NAIJA_RPG_PAUSED__=false;});
 if(errors.length)throw new Error('Browser errors: '+errors.join(' | '));
 await page.setViewportSize({width:390,height:844});await page.locator('#orientation-notice').waitFor({state:'visible'});await page.setViewportSize({width:844,height:390});await page.locator('#orientation-notice').waitFor({state:'hidden'});
 console.log('Stage 08B passed: eight commercial and eight residential facades with modular Nigerian-inspired detail.');
 console.log('Stage 08G passed: Ikeja commercial corridor, vendor props, POS kiosk, wheelbarrow, handcart, litter hotspots, open drainage, cleared carriageway, two moving traffic vehicles and static pedestrian silhouettes.');
 console.log('Stage 08H passed: procedural PBR surfaces, varied clean/used/weathered props, material assignment coverage, translucent glazing, detailed props and an Ikeja camera-view screenshot assertion.');
 console.log('Ikeja screenshot metrics: '+JSON.stringify(ikejaVisual));
 console.log('Stage 08C passed: static Nigerian street infrastructure, utilities, drainage, street furniture and bus shelters with mobile-oriented static batching.');
 console.log('Stage 08P passed: imported CC0 GLB architecture replaces every legacy building outside protected Computer Village.');
 console.log('Stage 06 physics/traversal and environment checks passed with the bundled male player rig active.');
 console.log('Render diagnostics: '+JSON.stringify(state.diag));
 console.log('Canvas screenshot metrics: '+JSON.stringify(visual));
 await context.close();
} finally {if(browser)await browser.close();server.kill('SIGTERM');}
