import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'assets', 'stage-08p-buildings-manifest.json');
const base = 'https://grab3d.com';
const duplexMetadata = JSON.parse(await readFile(join(root, 'asset-sources', 'naija-city', 'old-duplex-alimosho-manifest.json'), 'utf8'));
const specs = {
  'mixed-use-building': { nativeSize:[24,17.31,13.43], triangles:39916, lowTriangles:21119, textureFull:'4K', textureLow:'1K', fullBytes:3472*1024, lowBytes:1372*1024, page:`${base}/models/buildings/mixed-use-building/`, low:true },
  'corner-shop': { nativeSize:[13.35,15.80,13.35], triangles:39976, lowTriangles:20389, textureFull:'2K', textureLow:'1K', fullBytes:2908*1024, lowBytes:1432*1024, page:`${base}/models/buildings/corner-shop/`, low:true },
  'market-hall': { nativeSize:[24,14.89,24.51], triangles:39166, lowTriangles:24024, textureFull:'2K', textureLow:'1K', fullBytes:2096*1024, lowBytes:1268*1024, page:`${base}/models/buildings/market-hall/`, low:true },
  'duplex-house': { nativeSize:[16.39,9.23,14.29], triangles:39938, lowTriangles:23419, textureFull:'2K', textureLow:'1K', fullBytes:2836*1024, lowBytes:1620*1024, page:`${base}/models/buildings/duplex-house/`, low:true },
  'bungalow': { nativeSize:[12.66,6.20,9.69], triangles:35734, lowTriangles:18984, textureFull:'2K', textureLow:'1K', fullBytes:2332*1024, lowBytes:1288*1024, page:`${base}/models/buildings/bungalow/`, low:true },
  'apartment-building': { nativeSize:[15.56,18.30,13.83], triangles:33542, lowTriangles:19178, textureFull:'2K', textureLow:'1K', fullBytes:2048*1024, lowBytes:1136*1024, page:`${base}/models/buildings/apartment-building/`, low:true },
  'office-building': { nativeSize:[36.10,25.61,22.20], triangles:31676, lowTriangles:17426, textureFull:'2K', textureLow:'1K', fullBytes:3476*1024, lowBytes:1532*1024, page:`${base}/models/buildings/office-building/`, low:true },
  'office-tower': { nativeSize:[24,70.01,25.55], triangles:26932, lowTriangles:16517, textureFull:'2K', textureLow:'1K', fullBytes:1800*1024, lowBytes:1096*1024, page:`${base}/models/buildings/office-tower/`, low:true },
  'hotel': { nativeSize:[24,30.12,13.47], triangles:36632, lowTriangles:20384, textureFull:'2K', textureLow:'1K', fullBytes:2828*1024, lowBytes:1540*1024, page:`${base}/models/buildings/hotel/`, low:true },
  'shopping-mall': { nativeSize:[23.92,14.19,25.45], triangles:29572, lowTriangles:20046, textureFull:'2K', textureLow:'1K', fullBytes:1956*1024, lowBytes:1232*1024, page:`${base}/models/buildings/shopping-mall/`, low:true },
  'warehouse': { nativeSize:[44,9.54,39.30], triangles:32456, lowTriangles:17378, textureFull:'2K', textureLow:'1K', fullBytes:2704*1024, lowBytes:1380*1024, page:`${base}/models/buildings/warehouse/`, low:true },
  'high-rise-apartment': { nativeSize:[24,51.33,25.45], triangles:44118, lowTriangles:23019, textureFull:'4K', textureLow:'1K', fullBytes:4696*1024, lowBytes:1696*1024, page:`${base}/models/buildings/high-rise-apartment/`, low:true },
  'city-hall': { nativeSize:[24,26.75,25.49], triangles:36624, lowTriangles:19196, textureFull:'2K', textureLow:'1K', fullBytes:2564*1024, lowBytes:1292*1024, page:`${base}/models/buildings/city-hall/`, low:true },
  'bank': { nativeSize:[16.9,11.20,16.97], triangles:25956, lowTriangles:15980, textureFull:'2K', textureLow:'1K', fullBytes:1656*1024, lowBytes:928*1024, page:`${base}/models/buildings/bank/`, low:true },
  'convenience-store': { nativeSize:[12,5.74,13.45], triangles:28558, lowTriangles:16224, textureFull:'2K', textureLow:'1K', fullBytes:1864*1024, lowBytes:1048*1024, page:`${base}/models/buildings/convenience-store/`, low:true },
  'car-workshop': { nativeSize:[4,3,4], triangles:46319, lowTriangles:24849, textureFull:'2K', textureLow:'1K', fullBytes:2652*1024, lowBytes:1468*1024, page:`${base}/models/buildings/car-workshop/`, low:true },
  'modern-house': { nativeSize:[14.92,7.80,10], triangles:20376, lowTriangles:20376, textureFull:'2K', textureLow:'1K', fullBytes:1452*1024, lowBytes:850*1024, page:`${base}/models/buildings/modern-house/`, low:true },
  'bus-station': { nativeSize:[24,6.28,24], triangles:38804, lowTriangles:20216, textureFull:'2K', textureLow:'1K', fullBytes:2457*1024, lowBytes:1350*1024, page:`${base}/models/buildings/bus-station/`, low:true },
  'department-store': { nativeSize:[24.02,27.17,25.23], triangles:18144, lowTriangles:18144, textureFull:'2K', textureLow:'1K', fullBytes:1331*1024, lowBytes:780*1024, page:`${base}/models/buildings/department-store/`, low:true },
  'car-dealership': { nativeSize:[24,8.20,24], triangles:29116, lowTriangles:29116, textureFull:'2K', textureLow:'1K', fullBytes:1638*1024, lowBytes:950*1024, page:`${base}/models/buildings/car-dealership/`, low:true },
  'general-store': { nativeSize:[10,7.70,10.60], triangles:37266, lowTriangles:37266, textureFull:'2K', textureLow:'1K', fullBytes:3072*1024, lowBytes:1750*1024, page:`${base}/models/buildings/general-store/`, low:true },
  'newsstand-kiosk': { nativeSize:[3.90,3.84,4.34], triangles:17788, lowTriangles:17788, textureFull:'2K', textureLow:'1K', fullBytes:1229*1024, lowBytes:740*1024, page:`${base}/models/buildings/newsstand-kiosk/`, low:true },
  'naija-old-duplex-alimosho': { nativeSize:duplexMetadata.dimensionsMetres, triangles:duplexMetadata.triangleCount, lowTriangles:duplexMetadata.triangleCount, textureFull:'11 PBR material groups', textureLow:'11 PBR material groups', fullBytes:0, lowBytes:0, source:'Naija City original asset', license:'Naija City project asset', licenseUrl:null, page:null, url:'/assets/buildings/naija-city/old-duplex-alimosho.glb', lowUrl:'/assets/buildings/naija-city/old-duplex-alimosho.glb' }
};

const placements=[];
function add(id,district,model,position,yaw,size,role){
  if(!specs[model]) throw new Error(`Unknown model ${model}`);
  placements.push({id,district,model,position,rotationY:yaw,size,role});
}

// YABA — retain the existing Computer Village asset; replace every other shell.
for(let i=0;i<16;i++){
  const z=-82+i*9.5;
  for(const [side,x,bz,h] of [[-1,-9.2,z,4+(i%3)*1.3],[1,9.2,z-2,4.5+((i+1)%3)*1.1]]){
    if(i===0&&side===-1) continue;
    const model = i%5===0 ? 'mixed-use-building' : i%4===0 ? 'apartment-building' : i%3===0 ? 'convenience-store' : 'corner-shop';
    add(`yaba-core-${String(i*2+(side>0?2:1)).padStart(2,'0')}`, 'yaba', model, [x + (side < 0 ? -1.2 : 7.3),0,bz], side<0?-90:90, [6.2,Math.max(7.1,h+2.5),7.1], 'Lagos shop / mixed use');
  }
}
for(const side of [-1,1]) for(let i=0;i<4;i++){
  const z=[-160,-65,62,153][i];
  const model=i===1?'mixed-use-building':i===2?'market-hall':'corner-shop';
  add(`yaba-expansion-${side<0?'west':'east'}-${i+1}`,'yaba',model,[side*20.5,0,z],side<0?-90:90,[9.2,8.0,13.3],'Yaba service frontage');
}
for(const side of [-1,1]) for(let i=0;i<4;i++){
  const z=[-155,-72,65,150][i];
  const model=(i+side+4)%3===0?'duplex-house':(i%2?'modern-house':'bungalow');
  add(`yaba-home-${side<0?'west':'east'}-${i+1}`,'yaba',model,[side*42.5,0,z],side<0?-90:90,[11.0,6.0,13.0],'Yaba neighbourhood residence');
}

add('yaba-roadside-kiosk','yaba','newsstand-kiosk',[-7.9,0,-17],0,[3.9,3.84,4.34],'Yaba roadside news kiosk');

// IKEJA — replace the street-life shop rows, homes, commercial blocks and hall.
for(const side of [-1,1]) for(let i=0;i<7;i++){
  const z=250+i*20;
  const model=i%4===0?'mixed-use-building':i%3===0?'convenience-store':'corner-shop';
  add(`ikeja-corridor-shop-${side<0?'west':'east'}-${i+1}`,'ikeja',model,[side*17.4,0,z],side<0?-90:90,[9.2,7.8,13.5],'Ikeja commercial frontage');
}
for(const [index,z] of [230,270,296,360,390,420].entries()) add(`ikeja-home-west-${index+1}`,'ikeja','duplex-house',[-66,0,z],-90,[11.0,6.3,13.2],'Ikeja residential house');
for(const [index,z] of [195,415,460].entries()) add(`ikeja-home-east-${index+1}`,'ikeja',index===1?'modern-house':'bungalow',[66,0,z],90,[11.0,6.0,13.2],'Ikeja residential house');
for(const [index,z] of [232,275,355,395].entries()) add(`ikeja-commercial-${index+1}`,'ikeja',index===2?'shopping-mall':'convenience-store',[66,0,z],90,[12.0,7.1,14.0],'Ikeja mixed-use commercial');
add('ikeja-transport-hall','ikeja','bus-station',[-66,0,190],-90,[18.0,9.5,19.0],'Ikeja transport interchange');
add('ikeja-pos-kiosk','ikeja','newsstand-kiosk',[-10.8,0,300],90,[2.8,3.0,2.8],'Ikeja POS roadside booth');
add('ikeja-auto-dealership','ikeja','car-dealership',[66,0,440],90,[24,10,24],'Ikeja motor sales showroom');
add('ikeja-electronics-department-store','ikeja','department-store',[-66,0,470],-90,[24,23,25],'Ikeja large electronics retail');

// ALIMOSHO — six-room rows, four local shops and a bus-hub landmark.
{
 const [cx,cz]=[-250,390];
 for(const [index,[dx,dz]] of [[-60,-34],[-20,-34],[22,-34],[-60,36],[-20,36],[22,36]].entries()) add(`alimosho-rooming-house-${index+1}`,'alimosho',index%2?'duplex-house':'apartment-building',[cx+dx,0,cz+dz],index%2?180:0,[18,7.8,13.5],'Alimosho rooming-house block');
 for(let i=0;i<4;i++) add(`alimosho-shop-${i+1}`,'alimosho',i===2?'market-hall':'corner-shop',[cx-55+i*36,0,cz+17],i%2?90:-90,[13.0,8.0,13.0],'Alimosho neighbourhood shop');
 add('alimosho-bus-terminal','alimosho','bus-station',[cx-56,0,cz+50],0,[24,7,24],'Alimosho bus terminal building');
 add('alimosho-general-shop','alimosho','general-store',[cx+82,0,cz-22],180,[12,9,12],'Alimosho neighbourhood general shop');
 add('alimosho-old-family-duplex','alimosho','naija-old-duplex-alimosho',[cx+58,0.22,cz-60],0,duplexMetadata.dimensionsMetres,'Older Nigerian family duplex with compound wall and gate');
}

// LEKKI — gated-estate villas, apartments and three convenience / retail fronts.
{
 const [cx,cz]=[250,270];
 for(let i=0;i<6;i++){
   const x=cx-55+(i%3)*55,z=cz+(i<3?-38:38);
   add(`lekki-estate-villa-${i+1}`,'lekki',i%3===0?'modern-house':'duplex-house',[x,0,z],i%2?180:0,[16,8.8,14],'Lekki gated-estate villa');
 }
 for(let i=0;i<2;i++) add(`lekki-estate-apartment-${i+1}`,'lekki','apartment-building',[cx+60,0,cz-34+i*64],90,[20,19,23],'Lekki apartment block');
 for(let i=0;i<3;i++) add(`lekki-retail-${i+1}`,'lekki','convenience-store',[cx-65+i*28,0,cz+58],0,[12,6.2,13.5],'Lekki retail frontage');
}

// VICTORIA ISLAND — towers, hospitality buildings and one converted residence.
{
 const [cx,cz]=[250,45];
 for(const [i,[dx,dz,h]] of [[-58,-34,34],[55,-34,40],[58,32,29]].entries()) add(`vi-office-tower-${i+1}`,'victoriaIsland','office-tower',[cx+dx,0,cz+dz],0,[24, h, 25.5],'Victoria Island corporate tower');
 for(let i=0;i<2;i++) add(`vi-hotel-${i+1}`,'victoriaIsland','hotel',[cx-52+i*105,0,cz+58],180,[25,28+i*3,19],'Victoria Island hotel');
 add('vi-converted-bungalow','victoriaIsland','bungalow',[cx-58,0,cz+32],90,[17,5.5,12],'Victoria Island converted bungalow');
}

// EKO ATLANTIC — engineered waterfront skyline and office towers.
{
 const [cx,cz]=[500,45];
 for(const [i,[dx,dz,h]] of [[-68,-35,38],[-18,-35,47],[54,-34,42],[5,40,35]].entries()) add(`eko-office-tower-${i+1}`,'ekoAtlantic',i===1?'high-rise-apartment':'office-tower',[cx+dx,0,cz+dz],180,[24,h,26],'Eko Atlantic high-rise');
}

// EKITI — five low-density compounds, each with its own house and open yard.
{
 const [cx,cz]=[-250,650];
 for(let i=0;i<5;i++){
   const x=cx-58+(i%3)*58,z=cz-40+Math.floor(i/3)*82;
   add(`ekiti-compound-house-${i+1}`,'ekiti',i%2?'duplex-house':'bungalow',[x,0,z],i%2?90:0,[13.5,7.4,11.5],'Ekiti agbo-ile compound house');
 }
}

const modelManifest=Object.entries(specs).map(([slug,s])=>({
  slug,...s,
  source:s.source||'Grab3D',
  page:s.page!==undefined?s.page:base+'/models/buildings/'+slug+'/',
  license:s.license||'CC0-1.0',
  licenseUrl:s.licenseUrl!==undefined?s.licenseUrl:base+'/license/',
  url:s.url||'/assets/buildings/grab3d/'+slug+'.glb',
  lowUrl:s.lowUrl||(s.low?'/assets/buildings/grab3d/'+slug+'-light.glb':(s.url||'/assets/buildings/grab3d/'+slug+'.glb'))
}));
for (const model of modelManifest) {
  model.fullBytes = (await stat(join(root, 'public', model.url))).size;
  model.lowBytes = (await stat(join(root, 'public', model.lowUrl))).size;
}

const manifest={
  stage:'08P',
  title:'Imported district building replacement library',
  format:'glTF 2.0 binary (GLB)',
  coordinateSystem:'Y-up, metres; Grab3D authored forward axis is treated as -Z; placement rotations face streets',
  license:'PER_MODEL',
  source:'Grab3D CC0 library plus original Naija City assets; source and license recorded per model',
  performance:{nearFullTextureDistance:82,visualRadius:190,evictionRadius:235,maxConcurrentLoads:2,lowMemoryUsesLight:true},
  models:modelManifest,
  placements
};
await mkdir(join(root,'public','assets'),{recursive:true});
await writeFile(out,JSON.stringify(manifest,null,2)+'\n');
console.log(`Stage 08P manifest generated: ${placements.length} imported placements across ${modelManifest.length} source models.`);
