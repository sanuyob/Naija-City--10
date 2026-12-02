import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'assets');
const modelPath = join(OUT, 'buildings', 'alimosho-old-nigerian-duplex.glb');
const manifestPath = join(OUT, 'stage-08r-alimosho-duplex-manifest.json');

const palette = [
  { name:'Aged cream render', color:[0.72,0.65,0.52,1], roughness:0.94 },
  { name:'Faded pale-green render', color:[0.56,0.64,0.55,1], roughness:0.95 },
  { name:'Cast concrete', color:[0.48,0.47,0.42,1], roughness:0.98 },
  { name:'Weathered charcoal roof', color:[0.20,0.22,0.21,1], roughness:0.88 },
  { name:'Dark painted steel', color:[0.12,0.15,0.15,1], metallic:0.55, roughness:0.62 },
  { name:'Old aluminium frames', color:[0.43,0.46,0.44,1], metallic:0.6, roughness:0.55 },
  { name:'Tinted blue-grey glass', color:[0.18,0.31,0.34,1], metallic:0.08, roughness:0.28 },
  { name:'Aged timber', color:[0.29,0.18,0.11,1], roughness:0.88 },
  { name:'Painted water tank', color:[0.12,0.26,0.49,1], roughness:0.72 },
  { name:'Driveway stone', color:[0.48,0.46,0.40,1], roughness:0.97 },
  { name:'Faded terracotta', color:[0.48,0.24,0.16,1], roughness:0.92 },
  { name:'Garden green', color:[0.17,0.34,0.18,1], roughness:0.98 },
  { name:'Dusty earth', color:[0.48,0.34,0.22,1], roughness:1.0 }
];
const groups = palette.map(() => ({ p:[], n:[], uv:[], i:[] }));
const v3 = (a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
function addFace(mat, points) {
  const g=groups[mat], normal=norm(cross(v3(points[1],points[0]),v3(points[2],points[1])));
  const base=g.p.length/3;
  for(let j=0;j<points.length;j++){const p=points[j];g.p.push(...p);g.n.push(...normal);g.uv.push(j===1||j===2?1:0,j>=2?1:0);}
  for(let j=1;j<points.length-1;j++)g.i.push(base,base+j,base+j+1);
}
function quad(mat,a,b,c,d){addFace(mat,[a,b,c,d]);}
function tri(mat,a,b,c){addFace(mat,[a,b,c]);}
function box(mat,cx,cy,cz,sx,sy,sz){
  const x0=cx-sx/2,x1=cx+sx/2,y0=cy-sy/2,y1=cy+sy/2,z0=cz-sz/2,z1=cz+sz/2;
  quad(mat,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]);
  quad(mat,[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]);
  quad(mat,[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]);
  quad(mat,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]);
  quad(mat,[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]);
  quad(mat,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]);
}
function barX(mat,x,y,z,length,thick=0.055,height=0.055){box(mat,x,y,z,length,height,thick);}
function barY(mat,x,y,z,height,thick=0.055,width=0.055){box(mat,x,y,z,width,height,thick);}

// Older two-storey family house: rendered blockwork, concrete bands and inset openings.
box(2,0,0.16,0,13.0,0.32,11.4);
box(0,-4.65,1.72,0.10,3.45,3.12,0.30);
box(0,4.65,1.72,0.10,3.45,3.12,0.30);
box(0,0,1.75,5.38,13.0,3.18,0.30);
box(0,-6.35,1.72,2.85,0.30,3.12,5.45);
box(0,6.35,1.72,2.85,0.30,3.12,5.45);
box(0,-4.65,4.82,0.10,3.45,3.05,0.30);
box(0,4.65,4.82,0.10,3.45,3.05,0.30);
box(0,0,4.83,5.38,13.0,3.05,0.30);
box(0,-6.35,4.82,2.85,0.30,3.05,5.45);
box(0,6.35,4.82,2.85,0.30,3.05,5.45);
box(2,0,3.38,0,13.25,0.30,11.65);
box(2,0,6.45,0,13.35,0.28,11.75);

// Ground-floor front glazing, aluminium frames and security grilles.
for(const x of [-4.8,4.8]){
  box(6,x,1.85,-5.48,1.72,1.55,0.06);
  for(const dx of [-0.91,0.91])barY(5,x+dx,1.85,-5.56,1.78,0.095,0.09);
  for(const dy of [-0.86,0.86])barX(5,x,1.85+dy,-5.56,1.90,0.09,0.09);
  for(let j=-2;j<=2;j++)barY(4,x+j*0.31,1.85,-5.64,1.45,0.045,0.045);
  barX(4,x,1.85,-5.64,1.65,0.045,0.045);
}
box(7,0,1.43,-5.55,1.28,2.38,0.12);
box(4,0,1.43,-5.66,1.36,2.42,0.055);
for(let j=-3;j<=3;j++)barY(4,j*0.17,1.43,-5.71,2.20,0.045,0.045);
barX(4,0,2.60,-5.71,1.30,0.045,0.045);

// Upper-floor windows with protective bars.
for(const x of [-4.8,-1.8,1.8,4.8]){
  box(6,x,4.78,-5.48,1.62,1.30,0.06);
  for(const dx of [-0.84,0.84])barY(5,x+dx,4.78,-5.56,1.48,0.085,0.085);
  for(const dy of [-0.76,0.76])barX(5,x,4.78+dy,-5.56,1.78,0.085,0.085);
  for(let j=-2;j<=2;j++)barY(4,x+j*0.29,4.78,-5.65,1.20,0.045,0.045);
  barX(4,x,4.78,-5.65,1.48,0.045,0.045);
}

// Side elevation windows and smaller ventilation bays.
for(const side of [-1,1]){
  const x=side*6.52;
  for(const z of [-3.1,0.4,3.6]){
    box(6,x,2.00,z,0.07,1.28,1.52);
    box(5,x+side*0.05,2.00,z,0.08,1.48,1.70);
    for(let j=-2;j<=2;j++)box(4,x+side*0.11,2.00,z+j*0.28,0.07,1.22,0.045);
    box(6,x,4.78,z,0.07,1.25,1.45);
    box(5,x+side*0.05,4.78,z,0.08,1.44,1.62);
    for(let j=-2;j<=2;j++)box(4,x+side*0.11,4.78,z+j*0.27,0.07,1.16,0.045);
  }
}

// First-floor balcony, concrete edge, steel railing and posts.
box(2,0,3.82,-6.25,5.5,0.22,2.35);
box(2,0,3.36,-7.36,5.5,0.20,0.16);
for(const x of [-2.7,2.7])box(2,x,4.32,-7.28,0.20,1.15,0.20);
barX(4,0,4.86,-7.28,5.35,0.07,0.07);
barX(4,0,3.85,-7.28,5.35,0.06,0.06);
for(let x=-2.25;x<=2.26;x+=0.45)barY(4,x,4.34,-7.28,0.94,0.06,0.06);

// Entrance porch, square columns and concrete steps.
box(2,0,3.15,-6.25,3.25,0.18,1.55);
for(const x of [-1.42,1.42])box(2,x,1.72,-6.55,0.24,3.40,0.24);
box(2,0,0.20,-6.90,3.70,0.22,1.25);
box(2,0,0.09,-7.58,4.10,0.18,0.55);

// Hipped roof with four slopes, fascia, ridge caps, eaves and gutters.
const ridgeA=[0,8.48,-1.5],ridgeB=[0,8.48,1.5];
const leftFront=[-6.85,6.55,-5.85],rightFront=[6.85,6.55,-5.85];
const leftBack=[-6.85,6.55,5.85],rightBack=[6.85,6.55,5.85];
quad(3,ridgeA,leftFront,leftBack,ridgeB);
quad(3,ridgeB,rightBack,rightFront,ridgeA);
tri(3,ridgeA,rightFront,leftFront);
tri(3,ridgeB,leftBack,rightBack);
box(3,0,8.51,0,0.22,0.22,3.55);
box(3,0,6.55,-5.92,14.0,0.16,0.22);
box(3,0,6.55,5.92,14.0,0.16,0.22);
box(3,-6.92,6.54,0,0.20,0.16,11.9);
box(3,6.92,6.54,0,0.20,0.16,11.9);
for(let i=-5;i<=5;i++){
  const x=i*1.05,y=8.48-(Math.abs(x)/6.85)*1.93;
  const zLength=2*(1.5+(Math.abs(x)/6.85)*4.35);
  box(4,x,y+0.025,0,0.045,0.035,zLength);
}
for(const x of [-6.75,6.75]){
  box(5,x,3.30,-5.88,0.085,6.1,0.085);
  box(5,x,6.38,-5.85,0.12,0.09,0.34);
}

// Roof tank, service platform and small condenser units.
box(2,3.8,6.68,3.7,2.15,0.18,2.10);
box(8,3.8,7.55,3.7,1.66,1.62,1.66);
box(8,3.8,8.39,3.7,1.54,0.12,1.54);
box(5,3.8,8.49,3.7,0.28,0.08,0.28);
box(5,4.92,4.45,3.7,0.10,3.9,0.10);
for(const [x,z] of [[-6.85,0.6],[6.85,1.9]]){
  box(5,x,3.08,z,0.72,0.58,0.88);
  box(4,x,3.08,z-0.46,0.54,0.42,0.06);
}

// Low compound wall, front gate piers and sliding steel gate.
box(2,-10.12,0.85,0,0.34,1.70,20.2);
box(2,10.12,0.85,0,0.34,1.70,20.2);
box(2,0,0.85,10.12,20.2,1.70,0.34);
box(2,-6.55,0.85,-10.12,7.25,1.70,0.34);
box(2,6.55,0.85,-10.12,7.25,1.70,0.34);
for(const x of [-3.0,3.0])box(2,x,1.25,-10.12,0.48,2.5,0.52);
barX(4,0,2.20,-10.05,5.75,0.12,0.12);
barX(4,0,0.38,-10.05,5.75,0.12,0.12);
for(let x=-2.70;x<=2.71;x+=0.32)barY(4,x,1.30,-10.05,1.70,0.07,0.07);
for(const x of [-2.85,2.85])box(4,x,1.35,-10.04,0.12,2.0,0.16);

// Driveway, stone paving, shallow gutter and garden beds.
box(12,0,0.02,-8.80,5.4,0.08,2.10);
box(9,0,0.06,-7.90,4.70,0.10,3.90);
for(let z=-9.5;z<-5.3;z+=0.65)box(2,0,0.12,z,4.7,0.035,0.025);
box(2,-9.75,0.02,-10.35,0.42,0.16,0.20);
box(2,9.75,0.02,-10.35,0.42,0.16,0.20);
box(2,0,-0.02,-10.49,19.7,0.12,0.22);
for(const [x,z] of [[-8.3,-7.4],[8.25,-7.2],[-8.1,7.3],[8.15,7.5]]){
  box(12,x,0.28,z,1.6,0.44,1.6);
  box(11,x,0.62,z,1.18,0.35,1.18);
  box(11,x,1.55,z,0.22,1.55,0.22);
  box(11,x,2.25,z,1.65,1.55,1.60);
  box(11,x+0.35,2.05,z-0.35,1.05,1.0,1.1);
}
box(4,9.0,3.30,8.3,0.16,6.6,0.16);
box(4,9.0,6.25,8.3,1.55,0.16,0.16);
box(5,-6.80,1.25,-5.62,0.34,0.52,0.16);

// Consolidate all repeated parts into one draw mesh per material family.
const binChunks=[];let byteOffset=0;const bufferViews=[],accessors=[],meshes=[],nodes=[];
function appendTyped(array,componentType,target,itemSize,minMax=false){
  const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength),pad=(4-(byteOffset%4))%4;
  if(pad){binChunks.push(Buffer.alloc(pad));byteOffset+=pad;}
  const viewIndex=bufferViews.length;bufferViews.push({buffer:0,byteOffset,byteLength:data.length});
  binChunks.push(data);byteOffset+=data.length;
  const accessor={bufferView:viewIndex,componentType,count:array.length/itemSize,type:itemSize===1?'SCALAR':itemSize===2?'VEC2':'VEC3'};
  if(minMax&&array.length){const mins=Array(itemSize).fill(Infinity),maxs=Array(itemSize).fill(-Infinity);for(let i=0;i<array.length;i++){const k=i%itemSize;mins[k]=Math.min(mins[k],array[i]);maxs[k]=Math.max(maxs[k],array[i]);}accessor.min=mins;accessor.max=maxs;}
  const index=accessors.length;accessors.push(accessor);return index;
}
for(let mi=0;mi<groups.length;mi++){
  const g=groups[mi];if(!g.i.length)continue;
  const pa=appendTyped(new Float32Array(g.p),5126,34962,3,true);
  const na=appendTyped(new Float32Array(g.n),5126,34962,3);
  const ua=appendTyped(new Float32Array(g.uv),5126,34962,2);
  const ia=appendTyped(new Uint32Array(g.i),5125,34963,1);
  const meshIndex=meshes.length;
  meshes.push({name:palette[mi].name,primitives:[{attributes:{POSITION:pa,NORMAL:na,TEXCOORD_0:ua},indices:ia,material:mi,mode:4}]});
  nodes.push({name:palette[mi].name,mesh:meshIndex});
}
const bin=Buffer.concat(binChunks),json={asset:{version:'2.0',generator:'Naija City Stage 08R Old Nigerian Duplex Generator'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials:palette.map(m=>({name:m.name,pbrMetallicRoughness:{baseColorFactor:m.color,metallicFactor:m.metallic||0,roughnessFactor:m.roughness}})),accessors,bufferViews,buffers:[{byteLength:bin.length}],extras:{district:'Alimosho',assetId:'alimosho-old-nigerian-duplex-01',coordinateSystem:'Y-up, metres',meshConsolidation:'One draw mesh per material family',source:'Original generated Naija City asset'}};
const rawJson=Buffer.from(JSON.stringify(json)),jsonPad=(4-rawJson.length%4)%4,paddedJson=Buffer.concat([rawJson,Buffer.alloc(jsonPad,0x20)]);
const binPad=(4-bin.length%4)%4,paddedBin=Buffer.concat([bin,Buffer.alloc(binPad)]);
const total=12+8+paddedJson.length+8+paddedBin.length,header=Buffer.alloc(12);
header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(total,8);
const jsonHeader=Buffer.alloc(8);jsonHeader.writeUInt32LE(paddedJson.length,0);jsonHeader.writeUInt32LE(0x4e4f534a,4);
const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(paddedBin.length,0);binHeader.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,jsonHeader,paddedJson,binHeader,paddedBin]);
await mkdir(dirname(modelPath),{recursive:true});await writeFile(modelPath,glb);
const manifest={
  stage:'08R',title:'Alimosho older Nigerian family duplex',format:'glTF 2.0 binary (GLB)',license:'Original Naija City generated asset',coordinateSystem:'Y-up, metres',
  models:[{slug:'alimosho-old-nigerian-duplex',nativeSize:[20.58,8.70,20.89],triangles:groups.reduce((sum,g)=>sum+g.i.length/3,0),meshGroups:nodes.length,texturePolicy:'Shared PBR material colour values; no external bitmap textures',url:'/assets/buildings/alimosho-old-nigerian-duplex.glb',lowUrl:'/assets/buildings/alimosho-old-nigerian-duplex.glb',fullBytes:glb.length,lowBytes:glb.length}],
  placements:[{id:'alimosho-old-family-duplex-01',assetStage:'08R',district:'alimosho',model:'alimosho-old-nigerian-duplex',position:[-185,0.08,445],rotationY:0,size:[20.58,8.70,20.89],role:'Older two-storey family duplex with walled compound, metal gate, balcony, burglar-proof windows, hipped roof and roof tank',collisionBoxes:[
    {id:'main-house',position:[0,4.15,0],halfExtents:[6.5,4.15,5.7]},
    {id:'left-boundary',position:[-10.12,0.85,0],halfExtents:[0.17,0.85,10.1]},
    {id:'right-boundary',position:[10.12,0.85,0],halfExtents:[0.17,0.85,10.1]},
    {id:'rear-boundary',position:[0,0.85,10.12],halfExtents:[10.1,0.85,0.17]},
    {id:'front-boundary-left',position:[-6.55,0.85,-10.12],halfExtents:[3.63,0.85,0.17]},
    {id:'front-boundary-right',position:[6.55,0.85,-10.12],halfExtents:[3.63,0.85,0.17]}
  ]}]
};
await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({result:'PASS',glbBytes:glb.length,meshes:nodes.length,triangles:manifest.models[0].triangles,manifest:manifestPath,model:modelPath},null,2));
