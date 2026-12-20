import * as pc from 'playcanvas';

const FOREST_BASE = 'assets/foliage/toolbench-forest-kit';
const FARM_BASE = 'assets/farm/crops';
const ASSETS = Object.freeze({
  palm: { lod0: `${FOREST_BASE}/lod0/palm.glb`, lod1: `${FOREST_BASE}/lod1/palm.glb`, kind: 'tree', sway: 0.025 },
  round: { lod0: `${FOREST_BASE}/lod0/round_large.glb`, lod1: `${FOREST_BASE}/lod1/round_large.glb`, kind: 'tree', sway: 0.022 },
  poplar: { lod0: `${FOREST_BASE}/lod0/poplar.glb`, lod1: `${FOREST_BASE}/lod1/poplar.glb`, kind: 'tree', sway: 0.018 },
  birch: { lod0: `${FOREST_BASE}/lod0/birch.glb`, lod1: `${FOREST_BASE}/lod1/birch.glb`, kind: 'tree', sway: 0.02 },
  bush: { lod0: `${FOREST_BASE}/lod0/bush.glb`, lod1: `${FOREST_BASE}/lod1/bush.glb`, kind: 'bush', sway: 0.075 },
  flowers: { lod0: `${FOREST_BASE}/lod0/bush_flowering.glb`, lod1: `${FOREST_BASE}/lod1/bush_flowering.glb`, kind: 'bush', sway: 0.07 },
  grass: { lod0: `${FOREST_BASE}/lod0/grass_tuft.glb`, lod1: `${FOREST_BASE}/lod1/grass_tuft.glb`, kind: 'grass', sway: 0.14 },
  rocks: { lod0: `${FOREST_BASE}/lod0/rock_cluster.glb`, lod1: `${FOREST_BASE}/lod1/rock_cluster.glb`, kind: 'static', sway: 0 },
  log: { lod0: `${FOREST_BASE}/lod0/log.glb`, lod1: `${FOREST_BASE}/lod1/log.glb`, kind: 'static', sway: 0 },
  maize: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-maize-mature-549be6a1.glb`, kind: 'crop', sway: 0.035 },
  maizeSeedling: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-maize-seedling-674115a9.glb`, kind: 'crop', sway: 0.025 },
  tomato: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-tomato-mature-3fe72bdd.glb`, kind: 'crop', sway: 0.045 },
  tomatoSeedling: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-tomato-seedling-fd14563d.glb`, kind: 'crop', sway: 0.035 },
  pumpkin: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-pumpkin-mature-983e0908.glb`, kind: 'crop', sway: 0.055 },
  pumpkinSeedling: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-pumpkin-seedling-a8534037.glb`, kind: 'crop', sway: 0.035 },
  wheat: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-wheat-mature-bc511f66.glb`, kind: 'crop', sway: 0.035 },
  wheatSeedling: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-wheat-seedling-8458f7ae.glb`, kind: 'crop', sway: 0.03 },
  carrot: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-carrot-mature-993ad028.glb`, kind: 'crop', sway: 0.025 },
  cabbage: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-cabbage-mature-31876e45.glb`, kind: 'crop', sway: 0.025 },
  beans: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-climbing-bean-mature-49c1b7ef.glb`, kind: 'crop', sway: 0.05 },
  rice: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-rice-mature-28d8a6a5.glb`, kind: 'crop', sway: 0.025 },
  cropBeds: { lod0: `${FARM_BASE}/cozy-farm-and-homestead-cultivated-growing-area-45eb81d6.glb`, kind: 'static', sway: 0 }
});

const DISTRICT_KEYS = Object.freeze(['yaba','ikeja','alimosho','lekki','victoriaIsland','ekoAtlantic','ekiti']);
const CELL_SIZE = 42;
const HIGH_QUALITY_LOD0 = 64;
const LOW_QUALITY_LOD0 = 34;
const MAX_VISIBLE_DISTANCE = 148;
const WIND_INTERVAL = 0.12;
const FULL_COUNTS = Object.freeze({
  yaba: 34, ikeja: 25, alimosho: 38, lekki: 42, victoriaIsland: 28, ekoAtlantic: 32, ekiti: 90
});

const ROADSIDE_ZONES = Object.freeze({
  yaba: [[-37,-32,-146,146],[32,37,-146,146]],
  ikeja: [[-110,-99,232,452],[99,110,232,452]],
  alimosho: [[-5480,-5468,1760,2740],[-1020,-1008,-1500,1450],[-3610,-3598,-1320,1180],[-2620,-2608,1840,2760]],
  lekki: [[164,176,207,336],[324,336,207,336]],
  victoriaIsland: [[164,176,-8,108],[324,336,-8,108]],
  ekoAtlantic: [[388,402,-25,130],[598,612,-25,130]],
  ekiti: [[-350,-338,548,760],[-162,-150,548,760]]
});

const PLACEMENTS = Object.freeze({
  // Three existing Yaba pocket greens: trees sit inside the grass footprints,
  // with flowering shrubs and tuft grass around the park edges.
  yaba: [
    ['palm',-20,0,-88,1.0,8],['round',-23,0,-90,0.9,38],['round',-17,0,-85,0.85,64],
    ['poplar',20,0,90,0.78,18],['round',17,0,93,0.74,132],['birch',24,0,87,0.8,42],
    ['round',42,0,-5,0.82,14],['palm',39,0,-7,0.84,60],['poplar',45,0,-2,0.77,180],
    ['bush',-26,0,-93,0.85,0],['bush',-16,0,-82,0.8,0],['flowers',-24,0,-84,0.65,0],
    ['bush',15,0,96,0.8,0],['flowers',23,0,96,0.62,0],['bush',27,0,87,0.78,0],
    ['bush',38,0,-10,0.82,0],['flowers',47,0,-7,0.65,0],['bush',46,0,0,0.76,0],
    ['grass',-22,0,-84,1,0],['grass',-18,0,-93,1,0],['grass',19,0,87,1,0],['grass',22,0,95,1,0],['grass',42,0,-1,1,0],
    ['rocks',-29,0,-88,0.8,0],['log',28,0,98,0.9,0]
  ],
  ikeja: [
    ['round',-69,0,323,0.82,15],['poplar',-62,0,324,0.75,55],['birch',-66,0,341,0.7,130],
    ['bush',-73,0,330,0.7,0],['bush',-59,0,330,0.75,0],['flowers',-66,0,325,0.6,0],
    ['grass',-72,0,326,0.9,0],['grass',-60,0,338,0.9,0],['rocks',-75,0,342,0.7,0]
  ],
  alimosho: [
    ['palm',-5000,0,2380,1.0,10],['round',-4860,0,2420,0.95,34],['poplar',-5070,0,2150,0.85,75],
    ['round',-2940,0,2500,0.9,20],['birch',-2740,0,2420,0.8,90],['palm',-3100,0,2260,0.95,150],
    ['palm',-1230,0,1350,0.9,90],['round',-1390,0,1200,0.85,60],
    ['bush',-4960,0,2300,0.9,0],['bush',-4810,0,2350,0.86,0],['flowers',-4930,0,2200,0.7,0],
    ['bush',-2870,0,2390,0.83,0],['grass',-4980,0,2240,0.9,0],['grass',-2920,0,2480,0.9,0],
    ['rocks',-5090,0,2240,0.95,0],['log',-2780,0,2480,0.8,0]
  ],
  lekki: [
    ['palm',178,0,215,0.95,12],['palm',322,0,220,1.02,38],['palm',180,0,324,0.9,72],['round',320,0,324,0.82,20],
    ['palm',196,0,244,0.88,120],['palm',304,0,250,0.94,260],['poplar',206,0,326,0.75,30],
    ['bush',188,0,266,0.88,0],['bush',312,0,280,0.9,0],['flowers',198,0,335,0.7,0],['bush',296,0,208,0.82,0],
    ['grass',298,0,338,0.9,0],['grass',190,0,290,0.95,0],['rocks',338,0,292,0.8,0]
  ],
  victoriaIsland: [
    ['palm',178,0,-4,0.92,18],['palm',322,0,-4,0.93,42],['round',180,0,96,0.78,0],['poplar',320,0,96,0.8,26],
    ['palm',198,0,40,0.88,60],['palm',300,0,40,0.9,120],
    ['bush',194,0,58,0.85,0],['flowers',306,0,60,0.65,0],['grass',186,0,90,0.9,0],['grass',314,0,12,0.9,0]
  ],
  ekoAtlantic: [
    ['palm',420,0,106,1,14],['palm',580,0,106,1.02,36],['palm',420,0,-16,0.96,68],['palm',580,0,-16,0.96,92],
    ['palm',460,0,106,0.94,42],['palm',540,0,-16,0.94,170],
    ['bush',436,0,64,0.85,0],['bush',564,0,64,0.86,0],['flowers',448,0,96,0.72,0],['flowers',552,0,-5,0.7,0],
    ['grass',450,0,-42,0.9,0],['grass',550,0,-42,0.9,0],['rocks',408,0,124,1,0],['rocks',592,0,120,1,0]
  ],
  ekiti: [
    ['palm',-330,0,590,0.92,12],['round',-170,0,590,1.08,32],['birch',-330,0,710,0.84,62],['palm',-170,0,710,0.96,88],
    ['poplar',-315,0,565,0.88,160],['round',-186,0,735,0.98,232],['bush',-320,0,650,0.9,0],['bush',-180,0,650,0.88,0],
    ['flowers',-300,0,735,0.7,0],['bush',-200,0,570,0.82,0],['grass',-280,0,740,0.95,0],['grass',-220,0,740,0.95,0],['rocks',-338,0,680,1,0]
  ]
});

function stableHash(text) {
  let h = 2166136261;
  for (let i=0;i<text.length;i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function seededUnit(seed) { let x = seed >>> 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }
function cellKey(position) { return `${Math.floor(position[0]/CELL_SIZE)}_${Math.floor(position[2]/CELL_SIZE)}`; }

function createPlacements(district, lowMemoryDevice) {
  const placements = (PLACEMENTS[district] || []).map(([asset,x,y,z,scale,yaw],index) => ({ asset, position:[x,y,z], scale, yaw, phase:seededUnit(stableHash(`${district}:${asset}:${index}`))*Math.PI*2 }));
  if (district === 'ekiti') {
    // Real crop rows at the farm plot. The rows are non-roadside, evenly spaced,
    // with early and mature variants to make the farmland look actively worked.
    const rowDefs = [
      { asset:'maizeSeedling', x:-290, z:678, count:8, sx:1.3, sz:2.0 },
      { asset:'maize', x:-278, z:678, count:8, sx:1.3, sz:2.0 },
      { asset:'tomatoSeedling', x:-258, z:678, count:8, sx:1.15, sz:1.65 },
      { asset:'tomato', x:-244, z:678, count:8, sx:1.15, sz:1.65 },
      { asset:'pumpkinSeedling', x:-224, z:678, count:7, sx:1.5, sz:2.0 },
      { asset:'pumpkin', x:-210, z:678, count:7, sx:1.5, sz:2.0 },
      { asset:'wheatSeedling', x:-288, z:700, count:10, sx:0.8, sz:1.1 },
      { asset:'wheat', x:-276, z:700, count:10, sx:0.8, sz:1.1 },
      { asset:'beans', x:-252, z:700, count:8, sx:1.1, sz:1.4 },
      { asset:'cabbage', x:-230, z:700, count:8, sx:1.0, sz:1.25 },
      { asset:'carrot', x:-210, z:700, count:8, sx:0.65, sz:0.9 }
    ];
    for (const row of rowDefs) for (let i=0;i<row.count;i++) {
      const position=[row.x+(i%2)*row.sx,0,row.z+Math.floor(i/2)*row.sz];
      const seed=stableHash(`${district}:${row.asset}:${i}`);
      placements.push({asset:row.asset,position,scale:0.92+seededUnit(seed)*0.16,yaw:seededUnit(seed^0x9e3779b9)*360,phase:seededUnit(seed)*Math.PI*2});
    }
    // A small rice strip and vegetable rows add species variety near the path.
    for (let i=0;i<14;i++) {
      const position=[-192+(i%2)*1.0,0,690+Math.floor(i/2)*1.1];
      placements.push({asset:'rice',position,scale:0.9+seededUnit(stableHash('rice:'+i))*0.12,yaw:0,phase:seededUnit(stableHash('rice-phase:'+i))*Math.PI*2});
    }
  }
  // Add repeatable, ready-made roadside green strips around the edges of
  // streets and park verges. Placement data is generated; all render geometry
  // remains imported from the licensed GLBs above.
  const zones=ROADSIDE_ZONES[district]||[];
  const target=FULL_COUNTS[district]||placements.length;
  const fillerAssets=['bush','grass','flowers','poplar','round','bush','grass'];
  let fillerIndex=0;
  while(placements.length<target&&zones.length){
    const zoneIndex=fillerIndex%zones.length;
    const [minX,maxX,minZ,maxZ]=zones[zoneIndex];
    const seed=stableHash(`${district}:roadside:${fillerIndex}`);
    const x=minX+seededUnit(seed)*(maxX-minX);
    const z=minZ+seededUnit(seed^0x85ebca6b)*(maxZ-minZ);
    const asset=fillerAssets[(seed>>>8)%fillerAssets.length];
    const scale=asset==='poplar'||asset==='round'?0.52+seededUnit(seed^0xc2b2ae35)*0.24:0.48+seededUnit(seed^0x27d4eb2f)*0.46;
    placements.push({asset,position:[x,0,z],scale,yaw:seededUnit(seed^0x165667b1)*360,phase:seededUnit(seed^0xd3a2646c)*Math.PI*2});
    fillerIndex++;
  }
  if (lowMemoryDevice) {
    const cap = district === 'ekiti' ? 40 : 24;
    const chosen = placements.filter(item => ASSETS[item.asset]?.kind==='tree' || ASSETS[item.asset]?.kind==='bush' || ASSETS[item.asset]?.kind==='grass' || ASSETS[item.asset]?.kind==='crop');
    return chosen.filter((_,index)=>index%Math.max(1,Math.ceil(chosen.length/cap))===0).slice(0,cap);
  }
  return placements;
}

export function createStage08NFoliage({ app, districtRoots = {}, districtSpecs = {}, lowMemoryDevice = false } = {}) {
  if (!app?.root || !app?.graphicsDevice) throw new Error('Stage 08N foliage requires a PlayCanvas application and graphics device.');
  const state = {
    stage:'08N', source:'Toolbench Low-poly Forest Kit (CC0 1.0) + 3DAssets.dev Cozy Farm and Homestead (CC0 1.0)',
    ready:false, activeDistrict:null, loadedDistrict:null, loadingDistrict:null,
    treeCount:0,bushCount:0,grassCount:0,cropCount:0,staticNatureCount:0,
    meshInstances:0,instancedGroups:0,instancedDrawCalls:0,instanceCount:0,
    lod0Instances:0,lod1Instances:0,windUpdates:0,assetLoads:0,failedAssets:[],
    lowMemoryDevice,cellSize:CELL_SIZE,policy:'nearest district only; 42m spatial cells; GPU hardware instancing per asset/material/cell; LOD0 near, LOD1 far; time-sliced wind sway; unused district assets released'
  };
  const assets=new Map(), groups=new Map(), roots=new Map();
  const allDistrictSpecs={yaba:{center:[0,0]},ikeja:{center:[0,320]},...districtSpecs};
  let destroyed=false,requestToken=0,time=0,windAccumulator=0;
  const base=import.meta.env?.BASE_URL||'/';
  const assetUrl=path=>new URL(path,new URL(base,window.location.origin)).href;

  function getDistrictRoot(key) {
    if(roots.has(key))return roots.get(key);
    const root=new pc.Entity('stage08n-instanced-foliage-'+key);
    root.enabled=false;
    (districtRoots[key]||app.root).addChild(root);
    roots.set(key,root);return root;
  }

  async function loadAsset(id,lod) {
    const definition=ASSETS[id];
    if(!definition)throw new Error('Unknown vegetation asset: '+id);
    const level=lod===1&&definition.lod1?'lod1':'lod0';
    const path=definition[level];
    const cacheKey=`${id}:${level}`;
    if(assets.has(cacheKey))return assets.get(cacheKey);
    const asset=new pc.Asset('naija-vegetation-'+cacheKey,'container',{url:assetUrl(path)});
    app.assets.add(asset);
    try {
      await new Promise((resolve,reject)=>{asset.once('load',resolve);asset.once('error',error=>reject(new Error(error?.message||String(error||`Failed loading ${path}`))));app.assets.load(asset);});
      if(!asset.resource)throw new Error('GLB container has no resource: '+path);
      assets.set(cacheKey,asset);state.assetLoads++;return asset;
    } catch(error){app.assets.remove(asset);state.failedAssets.push({id,level,error:error.message});throw error;}
  }

  let windScale=1;
  function setWind(gust){windScale=0.45+Math.max(0,Math.min(1.6,Number(gust)||0))*2.1;}
  function matrixFor(item,windTime) {
    const definition=ASSETS[item.asset];
    const sway=(definition.sway||0)*windScale;
    const windX=sway*Math.sin(windTime*1.17+item.phase);
    const windZ=sway*0.72*Math.cos(windTime*0.83+item.phase*1.31);
    const q=new pc.Quat().setFromEulerAngles(windX,item.yaw,windZ);
    const s=item.scale;
    const matrix=new pc.Mat4().setTRS(new pc.Vec3(...item.position),q,new pc.Vec3(s,s,s));
    return matrix.data;
  }

  function makeInstanceBuffer(items) {
    const matrices=new Float32Array(items.length*16);
    for(let i=0;i<items.length;i++)matrices.set(matrixFor(items[i],time),i*16);
    const format=pc.VertexFormat.getDefaultInstancingFormat(app.graphicsDevice);
    const buffer=new pc.VertexBuffer(app.graphicsDevice,format,items.length,{usage:pc.BUFFER_DYNAMIC,data:matrices});
    return {buffer,matrices};
  }

  function setInstancing(entity,buffer,count) {
    let meshCount=0;
    for(const component of entity.findComponents('render')||[]) {
      for(const meshInstance of component.meshInstances||[]) {
        meshInstance.setInstancing(buffer);
        meshInstance.instancingCount=count;
        // Instances are spatially bucketed and the cell root is distance-culled.
        // Per-instance frustum culling is not provided by PlayCanvas hardware instancing.
        meshInstance.cull=false;
        meshInstance.castShadow=false;
        meshInstance.receiveShadow=true;
        meshCount++;
      }
    }
    return meshCount;
  }

  function clearDistrict() {
    for(const group of groups.values()) {
      group.lod0?.destroy();group.lod1?.destroy();
      group.vertexBuffer?.destroy();
    }
    groups.clear();
    for(const root of roots.values())root.destroy();
    roots.clear();
    for(const asset of assets.values()){try{asset.unload();}catch{}try{app.assets.remove(asset);}catch{}}
    assets.clear();
    state.treeCount=state.bushCount=state.grassCount=state.cropCount=state.staticNatureCount=0;
    state.meshInstances=state.instancedGroups=state.instancedDrawCalls=state.instanceCount=state.lod0Instances=state.lod1Instances=0;
    state.loadedDistrict=null;
  }

  async function buildDistrict(key,token) {
    const placements=createPlacements(key,lowMemoryDevice);
    const grouped=new Map();
    for(const item of placements) {
      const cell=cellKey(item.position);
      const groupKey=`${cell}:${item.asset}`;
      if(!grouped.has(groupKey))grouped.set(groupKey,{key:groupKey,cell,asset:item.asset,items:[]});
      grouped.get(groupKey).items.push(item);
    }
    const required=[...new Set(placements.map(item=>item.asset))];
    const loadQueue=[];
    for(const id of required) {
      loadQueue.push([id,0]);
      if(ASSETS[id].lod1)loadQueue.push([id,1]);
    }
    for(const [id,lod] of loadQueue) {
      await loadAsset(id,lod);
      await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
      if(destroyed||token!==requestToken)return false;
    }
    if(destroyed||token!==requestToken)return false;
    const districtRoot=getDistrictRoot(key);
    const groupYieldInterval=lowMemoryDevice?1:4;
    let builtGroups=0;
    const groupEntries=[...grouped.values()];
    for(const data of groupEntries) {
      const first=data.items[0].position;
      const root0=assets.get(`${data.asset}:lod0`).resource.instantiateRenderEntity({castShadows:false});
      root0.name=`stage08n-${key}-${data.cell}-${data.asset}-lod0`;
      root0.setLocalPosition(0,0,0);districtRoot.addChild(root0);
      let root1=null;
      const assetInfo=ASSETS[data.asset];
      if(assetInfo.lod1) {
        root1=assets.get(`${data.asset}:lod1`).resource.instantiateRenderEntity({castShadows:false});
        root1.name=`stage08n-${key}-${data.cell}-${data.asset}-lod1`;
        root1.setLocalPosition(0,0,0);districtRoot.addChild(root1);
      }
      const {buffer,matrices}=makeInstanceBuffer(data.items);
      const mesh0=setInstancing(root0,buffer,data.items.length);
      const mesh1=root1?setInstancing(root1,buffer,data.items.length):0;
      const center=[data.items.reduce((s,i)=>s+i.position[0],0)/data.items.length,0,data.items.reduce((s,i)=>s+i.position[2],0)/data.items.length];
      const keyGroup=`${key}:${data.key}`;
      groups.set(keyGroup,{...data,district:key,center,root0,root1,vertexBuffer:buffer,matrices,meshCount:mesh0+mesh1,activeLod:0});
      state.instancedGroups++;
      state.meshInstances+=mesh0;
      state.instancedDrawCalls+=mesh0;
      state.instanceCount+=data.items.length;
      if(assetInfo.kind==='tree')state.treeCount+=data.items.length;
      else if(assetInfo.kind==='bush')state.bushCount+=data.items.length;
      else if(assetInfo.kind==='grass')state.grassCount+=data.items.length;
      else if(assetInfo.kind==='crop')state.cropCount+=data.items.length;
      else state.staticNatureCount+=data.items.length;
      builtGroups++;
      if(builtGroups%groupYieldInterval===0||builtGroups===groupEntries.length){
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
        if(destroyed||token!==requestToken)return false;
      }
    }
    state.loadedDistrict=key;state.loadingDistrict=null;state.ready=true;
    updateVisibility([0,0,0],true);
    return true;
  }

  function updateVisibility(position,force=false) {
    const x=Number(position[0]||0),z=Number(position[2]||0);
    let lod0=0,lod1=0,activeGroups=0;
    for(const group of groups.values()) {
      const distance=Math.hypot(x-group.center[0],z-group.center[2]);
      const visible=group.cell!==null&&distance<=MAX_VISIBLE_DISTANCE&&group.district===state.loadedDistrict;
      const wantLod0=visible&&(distance<=(lowMemoryDevice?LOW_QUALITY_LOD0:HIGH_QUALITY_LOD0)||!group.root1);
      const wantLod1=visible&&!wantLod0&&!!group.root1;
      if(force||group.root0.enabled!==wantLod0)group.root0.enabled=wantLod0;
      if(group.root1&&(force||group.root1.enabled!==wantLod1))group.root1.enabled=wantLod1;
      if(wantLod0){lod0+=group.items.length;activeGroups++;}
      if(wantLod1){lod1+=group.items.length;activeGroups++;}
    }
    state.lod0Instances=lod0;state.lod1Instances=lod1;state.visibleInstanceCount=lod0+lod1;state.visibleGroups=activeGroups;
  }

  function updateWind() {
    for(const group of groups.values()) {
      if(!group.root0.enabled&&!(group.root1?.enabled))continue;
      for(let i=0;i<group.items.length;i++)group.matrices.set(matrixFor(group.items[i],time),i*16);
      group.vertexBuffer.setData(group.matrices);
      state.windUpdates++;
    }
  }

  function update(playerPosition,remoteDistrictKey=null,dt=1/60) {
    if(destroyed)return getState();
    const p=Array.isArray(playerPosition)?playerPosition:playerPosition?.toArray?.()||[playerPosition?.x||0,playerPosition?.y||0,playerPosition?.z||0];
    const candidates=Object.entries(allDistrictSpecs).map(([key,spec])=>{
      const centers=[spec.center];
      if(key==='alimosho'&&spec.legacyCenter)centers.push(spec.legacyCenter);
      let distance=Math.min(...centers.map(([x,z])=>Math.hypot(Number(p[0]||0)-x,Number(p[2]||0)-z)));
      if(key==='alimosho')for(const item of PLACEMENTS.alimosho||[])distance=Math.min(distance,Math.hypot(Number(p[0]||0)-item[1],Number(p[2]||0)-item[3]));
      return {key,distance};
    }).sort((a,b)=>a.distance-b.distance);
    const nearest=remoteDistrictKey&&PLACEMENTS[remoteDistrictKey]?remoteDistrictKey:(candidates[0]?.distance<=(lowMemoryDevice?165:245)?candidates[0].key:null);
    state.activeDistrict=nearest;
    if(nearest!==state.loadedDistrict&&nearest!==state.loadingDistrict) {
      const token=++requestToken;
      state.loadingDistrict=nearest;
      clearDistrict();
      state.loadingDistrict=nearest;
      if(nearest)void buildDistrict(nearest,token).catch(error=>{if(token===requestToken)state.loadingDistrict=null;console.warn('Stage08N instanced foliage:',error);});
    }
    if(!nearest)for(const root of roots.values())root.enabled=false;
    else updateVisibility(p);
    time+=Math.max(0,Math.min(Number(dt)||0,0.1));
    windAccumulator+=Math.max(0,Math.min(Number(dt)||0,0.1));
    if(windAccumulator>=WIND_INTERVAL){windAccumulator%=WIND_INTERVAL;updateWind();}
    return getState();
  }

  function getState(){return {...state,loadedAssets:[...assets.keys()],availableDistricts:[...DISTRICT_KEYS],instances:[...roots.keys()],groupCount:groups.size,lodPolicy:{lod0WithinMetres:lowMemoryDevice?LOW_QUALITY_LOD0:HIGH_QUALITY_LOD0,lod1ToMetres:MAX_VISIBLE_DISTANCE,cellMetres:CELL_SIZE},instancing:'PlayCanvas MeshInstance.setInstancing + dynamic matrix VertexBuffers'};}
  function destroy(){destroyed=true;requestToken++;clearDistrict();}
  return {update,getState,destroy,setWind,getWindScale:()=>windScale};
}
