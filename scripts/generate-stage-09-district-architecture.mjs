import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'assets');
const BUILDINGS = join(OUT, 'buildings', 'stage-09');
const MANIFEST = join(OUT, 'stage-09-district-architecture-manifest.json');

const materials = [
  { name:'Faded cream plaster', color:[0.72,0.65,0.53,1], roughness:0.94 },
  { name:'Warm off-white paint', color:[0.83,0.79,0.68,1], roughness:0.88 },
  { name:'Cast concrete', color:[0.48,0.47,0.43,1], roughness:0.98 },
  { name:'Weathered dark roofing', color:[0.19,0.21,0.20,1], roughness:0.9 },
  { name:'Painted steel', color:[0.10,0.13,0.14,1], metallic:0.48, roughness:0.62 },
  { name:'Aluminium window frames', color:[0.46,0.49,0.48,1], metallic:0.58, roughness:0.46 },
  { name:'Blue grey glazing', color:[0.16,0.30,0.34,1], metallic:0.06, roughness:0.26 },
  { name:'Aged timber', color:[0.30,0.19,0.12,1], roughness:0.9 },
  { name:'Water tank blue', color:[0.10,0.25,0.47,1], roughness:0.74 },
  { name:'Paving stone', color:[0.48,0.45,0.38,1], roughness:0.96 },
  { name:'Terracotta', color:[0.49,0.25,0.16,1], roughness:0.94 },
  { name:'Garden green', color:[0.17,0.34,0.18,1], roughness:0.98 },
  { name:'Dusty earth', color:[0.43,0.31,0.21,1], roughness:1.0 },
  { name:'Muted painted trim', color:[0.58,0.60,0.50,1], roughness:0.9 }
];

const v3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalize=v=>{const l=Math.hypot(...v)||1;return v.map(n=>n/l);};
function makeModel(slug,nativeSize,build){
  const groups=materials.map(()=>({p:[],n:[],uv:[],i:[]}));
  function face(mat,pts){
    const g=groups[mat],normal=normalize(cross(v3(pts[1],pts[0]),v3(pts[2],pts[1]))),base=g.p.length/3;
    for(let j=0;j<pts.length;j++){g.p.push(...pts[j]);g.n.push(...normal);g.uv.push(j===1||j===2?1:0,j>=2?1:0);}
    for(let j=1;j<pts.length-1;j++)g.i.push(base,base+j,base+j+1);
  }
  function quad(mat,a,b,c,d){face(mat,[a,b,c,d]);}
  function tri(mat,a,b,c){face(mat,[a,b,c]);}
  function box(mat,cx,cy,cz,sx,sy,sz){
    const x0=cx-sx/2,x1=cx+sx/2,y0=cy-sy/2,y1=cy+sy/2,z0=cz-sz/2,z1=cz+sz/2;
    quad(mat,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]);
    quad(mat,[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]);
    quad(mat,[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]);
    quad(mat,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]);
    quad(mat,[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]);
    quad(mat,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]);
  }
  function frontWindow(x,y,z,w,h,{bars=true,frame=5,glass=6}={}){
    box(glass,x,y,z,w*0.78,h*0.78,0.055);
    box(frame,x-w/2,y,z-0.05,0.11,h+0.16,0.12);
    box(frame,x+w/2,y,z-0.05,0.11,h+0.16,0.12);
    box(frame,x,y-h/2,z-0.05,w+0.18,0.11,0.12);
    box(frame,x,y+h/2,z-0.05,w+0.18,0.11,0.12);
    box(1,x,y-h/2-0.13,z-0.13,w+0.48,0.18,0.32);
    if(bars){
      for(let k=-2;k<=2;k++)box(4,x+k*w*0.16,y,z-0.13,0.045,h+0.03,0.05);
      box(4,x,y,z-0.13,w+0.05,0.045,0.05);
    }
  }
  function frontDoor(x,y,z,w=1.05,h=2.25){
    box(7,x,y,z,w,h,0.13);
    box(5,x-w/2,y,z-0.08,0.09,h+0.16,0.10);
    box(5,x+w/2,y,z-0.08,0.09,h+0.16,0.10);
    box(1,x,y+h/2,z-0.08,w+0.14,0.10,0.12);
    box(4,x+w*0.30,y,z-0.17,0.065,0.065,0.06);
  }
  function hipRoof(w,d,eave,ridge,mat=3){
    const a=[0,ridge,-d*0.18],b=[0,ridge,d*0.18];
    const lf=[-w/2,eave,-d/2],rf=[w/2,eave,-d/2],lb=[-w/2,eave,d/2],rb=[w/2,eave,d/2];
    quad(mat,a,lf,lb,b);quad(mat,b,rb,rf,a);tri(mat,a,rf,lf);tri(mat,b,lb,rb);
    box(3,0,ridge+0.04,0,0.16,0.16,d*0.4);
    box(4,0,eave-0.08,-d/2,w+0.4,0.10,0.16);
    box(4,0,eave-0.08,d/2,w+0.4,0.10,0.16);
  }
  function gableRoof(w,d,eave,ridge,mat=3,cx=0,cz=0,axis='z'){
    if(axis==='x'){
      const lf=[cx-w/2,eave,cz-d/2],rf=[cx+w/2,eave,cz-d/2],lb=[cx-w/2,eave,cz+d/2],rb=[cx+w/2,eave,cz+d/2];
      const frontRidge=[cx-w/2,ridge,cz],backRidge=[cx+w/2,ridge,cz];
      quad(mat,lf,frontRidge,backRidge,lb);
      quad(mat,frontRidge,rf,rb,backRidge);
      tri(mat,lf,rf,frontRidge);
      tri(mat,rb,lb,backRidge);
      box(4,cx-w/2,eave-0.07,cz,0.12,0.12,d+0.35);
      box(4,cx+w/2,eave-0.07,cz,0.12,0.12,d+0.35);
    }else{
      const lf=[cx-w/2,eave,cz-d/2],rf=[cx+w/2,eave,cz-d/2],lb=[cx-w/2,eave,cz+d/2],rb=[cx+w/2,eave,cz+d/2];
      const frontRidge=[cx,ridge,cz-d/2],backRidge=[cx,ridge,cz+d/2];
      quad(mat,lf,frontRidge,backRidge,lb);
      quad(mat,frontRidge,rf,rb,backRidge);
      tri(mat,lf,rf,frontRidge);
      tri(mat,rb,lb,backRidge);
      box(4,cx,eave-0.07,cz-d/2,w+0.35,0.12,0.16);
      box(4,cx,eave-0.07,cz+d/2,w+0.35,0.12,0.16);
    }
  }
  function flatRoof(w,d,y){
    box(3,0,y,0,w+0.45,0.28,d+0.45);
    box(2,0,y+0.26,-d/2,w+0.6,0.42,0.20);
    box(2,0,y+0.26,d/2,w+0.6,0.42,0.20);
    box(2,-w/2,y+0.26,0,0.20,0.42,d+0.45);
    box(2,w/2,y+0.26,0,0.20,0.42,d+0.45);
  }
  function tank(x,z,y=0){
    box(2,x,y+0.12,z,1.7,0.22,1.7);
    box(8,x,y+0.95,z,1.35,1.55,1.35);
    box(8,x,y+1.76,z,1.26,0.12,1.26);
    box(4,x+0.7,y+1.0,z,0.08,1.4,0.08);
  }
  function column(x,y,z,h=2.8){
    box(1,x,y+h/2,z,0.25,h,0.25);
    box(2,x,y+h+0.06,z,0.42,0.12,0.42);
  }
  function balcony(x,y,z,w,d=1.15){
    box(2,x,y-0.58,z,w,0.16,d);
    box(4,x,y-0.12,z-d/2,w,0.08,0.08);
    box(4,x,y-0.60,z-d/2,w,0.07,0.08);
    for(let i=0;i<=Math.floor(w/0.38);i++){
      const px=x-w/2+i*0.38;
      box(4,px,y-0.36,z-d/2,0.055,0.46,0.055);
    }
  }
  build({box,frontWindow,frontDoor,hipRoof,gableRoof,flatRoof,tank,column,balcony});
  const chunks=[];let offset=0;const bufferViews=[],accessors=[],meshes=[],nodes=[];
  function addArray(array,componentType,target,itemSize,withBounds=false){
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad;}
    const view=bufferViews.length;bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length});
    chunks.push(data);offset+=data.length;
    const type=itemSize===1?'SCALAR':itemSize===2?'VEC2':'VEC3';
    const accessor={bufferView:view,componentType,count:array.length/itemSize,type};
    if(withBounds&&array.length){const min=Array(itemSize).fill(Infinity),max=Array(itemSize).fill(-Infinity);for(let i=0;i<array.length;i++){const k=i%itemSize;min[k]=Math.min(min[k],array[i]);max[k]=Math.max(max[k],array[i]);}accessor.min=min;accessor.max=max;}
    const index=accessors.length;accessors.push(accessor);return index;
  }
  for(let mi=0;mi<groups.length;mi++){
    const g=groups[mi];if(!g.i.length)continue;
    const p=addArray(new Float32Array(g.p),5126,34962,3,true);
    const n=addArray(new Float32Array(g.n),5126,34962,3);
    const uv=addArray(new Float32Array(g.uv),5126,34962,2);
    const ix=addArray(new Uint32Array(g.i),5125,34963,1);
    const meshIndex=meshes.length;
    meshes.push({name:materials[mi].name,primitives:[{attributes:{POSITION:p,NORMAL:n,TEXCOORD_0:uv},indices:ix,material:mi,mode:4}]});
    nodes.push({name:materials[mi].name,mesh:meshIndex});
  }
  const bin=Buffer.concat(chunks);
  const gltf={asset:{version:'2.0',generator:'Naija City Stage 09 District Architecture'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,
    materials:materials.map(m=>({name:m.name,pbrMetallicRoughness:{baseColorFactor:m.color,metallicFactor:m.metallic||0,roughnessFactor:m.roughness}})),
    accessors,bufferViews,buffers:[{byteLength:bin.length}],extras:{assetId:slug,districtProductionStage:'09',coordinateSystem:'Y-up, metres',meshConsolidation:'One draw mesh per material family',source:'Original generated Naija City architecture'}};
  const raw=Buffer.from(JSON.stringify(gltf)),jp=(4-raw.length%4)%4,jsonChunk=Buffer.concat([raw,Buffer.alloc(jp,0x20)]);
  const bp=(4-bin.length%4)%4,binChunk=Buffer.concat([bin,Buffer.alloc(bp)]);
  const total=12+8+jsonChunk.length+8+binChunk.length,header=Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(total,8);
  const jh=Buffer.alloc(8);jh.writeUInt32LE(jsonChunk.length,0);jh.writeUInt32LE(0x4e4f534a,4);
  const bh=Buffer.alloc(8);bh.writeUInt32LE(binChunk.length,0);bh.writeUInt32LE(0x004e4942,4);
  const bytes=Buffer.concat([header,jh,jsonChunk,bh,binChunk]);
  return {slug,nativeSize,bytes,meshGroups:nodes.length,triangles:groups.reduce((sum,g)=>sum+g.i.length/3,0)};
}

const assets=[
  makeModel('yaba-historic-bungalow',[16.7,8.4,15.4],({box,frontWindow,frontDoor,hipRoof,gableRoof,column})=>{
    box(2,0,0.18,0,15.8,0.36,13.6);
    box(0,0,2.15,0,14.6,4.0,11.6);
    box(1,0,4.15,0,14.9,0.18,11.9);
    // Deep front veranda and shaded entrance.
    box(2,0,0.28,-7.15,7.0,0.28,2.0);
    box(2,0,3.45,-7.1,7.0,0.18,1.8);
    for(const x of [-2.9,2.9])column(x,0.28,-7.55,3.1);
    box(13,0,3.78,-6.95,7.5,0.18,2.2);
    for(const x of [-4.8,0,4.8])frontWindow(x,2.45,-5.86,1.75,1.75,{bars:false});
    frontDoor(0,1.45,-5.98,1.25,2.55);
    // Decorative sills, lintels and restrained older plaster trim.
    for(const x of [-4.8,0,4.8]){
      box(13,x,3.48,-5.98,2.25,0.12,0.18);
      box(13,x,1.46,-6.02,2.15,0.12,0.24);
    }
    for(const side of [-1,1])for(const z of [-3.1,1.4,4.4]){
      box(6,side*7.34,2.45,z,0.06,1.45,1.4);
      box(5,side*7.39,2.45,z,0.08,1.62,1.56);
    }
    hipRoof(16.2,14.0,4.35,7.15);
    for(const x of [-6.4,-3.2,0,3.2,6.4])box(4,x,4.28,-7.05,0.05,0.08,0.12);
    // Low compound edge and simple metal entrance gate.
    for(const x of [-7.8,7.8])box(2,x,0.72,0,0.22,1.44,13.8);
    box(2,0,0.72,6.85,15.8,1.44,0.22);
    for(let x=-2.4;x<=2.41;x+=0.35)box(4,x,0.92,-6.88,0.055,1.30,0.055);
    box(4,0,1.55,-6.88,5.1,0.07,0.08);
  }),
  makeModel('yaba-face-me-face-you-rooming-house',[23.1,5.8,13.8],({box,frontWindow,frontDoor,gableRoof})=>{
    box(2,0,0.15,0,22.2,0.3,12.0);
    box(0,0,2.55,0,21.2,4.65,10.6);
    box(2,0,0.25,-6.08,21.8,0.25,1.15);
    box(2,0,3.38,-5.92,21.7,0.18,1.32);
    // Six separate room bays, all opening toward a shared front veranda.
    for(let room=0;room<6;room++){
      const x=-8.65+room*3.46;
      frontDoor(x,1.42,-5.36,1.0,2.3);
      frontWindow(x+1.05,2.52,-5.38,1.0,1.2,{bars:true});
      box(13,x+0.10,3.72,-5.46,2.65,0.11,0.18);
      box(7,x,0.18,-6.62,1.65,0.12,0.7);
    }
    // Shared corridor screens, posts, utility wash area and weathered sheet roof.
    for(let x=-10.2;x<=10.21;x+=3.4){
      box(1,x,1.5,-6.55,0.18,3.0,0.18);
      box(4,x,2.95,-6.55,0.07,0.07,0.07);
    }
    box(2,0,0.12,6.24,20.9,0.22,0.18);
    // Pitched corrugated-roof silhouette, with shared eaves along the veranda.
    gableRoof(22.7,12.8,4.92,5.62);
    // Rear service doors and rainwater collection.
    for(let room=0;room<6;room++){const x=-8.65+room*3.46;box(7,x,1.35,5.38,0.92,2.2,0.12);}
    box(2,0,0.45,6.0,5.0,0.7,1.0);
  }),
  makeModel('yaba-four-storey-tenement',[18.8,16.6,15.8],({box,frontWindow,frontDoor,flatRoof,balcony,tank})=>{
    const w=18,d=13,h=14.2;
    box(2,0,0.18,0,w+0.7,0.36,d+0.7);
    box(0,0,h/2,0,w,h,d);
    // Ground level lock-up shops with recessed steel shutters.
    for(const x of [-5.8,0,5.8]){
      box(6,x,1.7,-6.58,3.9,2.5,0.06);
      box(4,x,1.35,-6.72,3.4,2.0,0.12);
      box(13,x,3.18,-6.7,4.15,0.18,0.24);
    }
    // Four residential levels with repeated protected windows and shallow balconies.
    for(let floor=0;floor<4;floor++){
      const y=4.35+floor*2.55;
      for(const x of [-5.9,-1.95,1.95,5.9]){
        frontWindow(x,y,-6.60,1.38,1.38,{bars:true});
        balcony(x,y+0.58,-7.25,1.92,1.0);
      }
      box(13,0,y-0.95,-6.65,w+0.24,0.12,0.20);
    }
    // Side windows and vertical drainage pipes.
    for(const side of [-1,1])for(let floor=0;floor<4;floor++)for(const z of [-3.5,0,3.5]){
      box(6,side*9.06,4.5+floor*2.55,z,0.06,1.3,1.5);
      box(5,side*9.12,4.5+floor*2.55,z,0.08,1.46,1.65);
    }
    for(const x of [-8.8,8.8])box(4,x,7.0,-6.88,0.12,13.8,0.12);
    flatRoof(w,d,h);
    tank(-5.8,3.2,h+0.4);tank(5.8,3.2,h+0.4);
    box(4,8.95,7.1,3.0,0.12,14.0,0.12);
  }),
  makeModel('ekiti-yoruba-courtyard-compound',[25.5,6.4,25.5],({box,frontWindow,frontDoor,hipRoof,gableRoof,column})=>{
    box(9,0,0.04,0,24.8,0.08,24.8);
    // Four distinct room wings frame an open courtyard; the centre remains unroofed.
    const wings=[
      {x:0,z:-9,w:16.8,d:5.4,yaw:0},
      {x:0,z:9,w:16.8,d:5.4,yaw:0},
      {x:-9,z:0,w:5.4,d:12.8,yaw:0},
      {x:9,z:0,w:5.4,d:12.8,yaw:0}
    ];
    for(const wing of wings){
      box(0,wing.x,2.05,wing.z,wing.w,4.1,wing.d);
      box(2,wing.x,0.18,wing.z,wing.w+0.18,0.36,wing.d+0.18);
      // Distinct veranda strip facing into the courtyard.
      if(Math.abs(wing.z)>0){
        const inner=wing.z<0?wing.z+wing.d/2+0.55:wing.z-wing.d/2-0.55;
        box(2,wing.x,0.28,inner,wing.w-0.4,0.18,1.15);
        for(let x=wing.x-wing.w/2+0.7;x<=wing.x+wing.w/2-0.6;x+=2.0)column(x,0.34,inner-0.25,2.65);
        const faceZ=wing.z<0?wing.z+wing.d/2+0.05:wing.z-wing.d/2-0.05;
        for(let x=wing.x-wing.w/2+2;x<=wing.x+wing.w/2-1.5;x+=3.8){
          frontDoor(x,1.4,faceZ,0.95,2.25);
          frontWindow(x+1.2,2.35,faceZ,0.9,1.15,{bars:false});
        }
      } else {
        const inner=wing.x<0?wing.x+wing.w/2+0.55:wing.x-wing.w/2-0.55;
        box(2,inner,0.28,wing.z,1.15,0.18,wing.d-0.5);
        for(let z=wing.z-wing.d/2+0.7;z<=wing.z+wing.d/2-0.6;z+=2.0)column(inner-0.2,0.34,z,2.65);
        for(let z=wing.z-wing.d/2+1.3;z<=wing.z+wing.d/2-1.0;z+=3.4)box(6,inner+(wing.x<0?0.08:-0.08),2.3,z,0.06,1.1,1.0);
      }
      // Four separate low-profile roof wings, keeping the open court visibly clear.
      gableRoof(wing.w+0.65,wing.d+0.65,4.28,5.18,3,wing.x,wing.z,Math.abs(wing.z)>0?'x':'z');
      box(13,wing.x,4.35,wing.z,wing.w+0.25,0.12,wing.d+0.25);
    }
    // Outer compound wall and a single main gate; the court is not blocked.
    for(const x of [-12.35,12.35])box(2,x,1.15,0,0.28,2.3,24.8);
    for(const z of [-12.35,12.35])box(2,0,1.15,z,24.8,2.3,0.28);
    box(2,-4.0,1.15,-12.35,8.5,2.3,0.28);
    box(2,4.0,1.15,-12.35,8.5,2.3,0.28);
    for(const x of [-0.22,0.22])box(4,x,1.2,-12.25,0.09,2.0,0.10);
    box(4,0,2.25,-12.25,0.65,0.08,0.10);
    box(9,0,0.08,0,7.4,0.08,7.0);
    box(10,-2.6,0.35,2.2,0.9,0.65,0.9);
    box(11,4.0,0.9,3.2,0.9,1.8,0.9);
  }),
  makeModel('alimosho-semi-detached-duplex-pair',[22.5,12.6,21.2],({box,frontWindow,frontDoor,hipRoof,balcony,tank,column})=>{
    box(2,0,0.18,0,22.0,0.36,17.0);
    for(const side of [-1,1]){
      const x=side*5.55;
      box(side<0?0:1,x,4.0,0,10.8,7.5,13.2);
      box(2,x,0.38,-6.9,11.0,0.3,2.2);
      box(1,x,7.72,0,10.95,0.22,13.35);
      frontDoor(x-side*2.1,1.55,-6.72,1.08,2.45);
      frontWindow(x+side*2.2,2.25,-6.75,1.6,1.55,{bars:true});
      frontWindow(x-side*2.1,6.0,-6.75,1.65,1.35,{bars:true});
      balcony(x-side*2.1,6.0,-7.43,3.4,1.12);
      for(const sx of [-3.7,3.7])column(x+sx,0.36,-7.65,2.75);
      hipRoof(11.2,13.8,7.85,10.7);
      tank(x-side*3.8,4.3,10.5);
      // Each household has a separate driveway apron and gate bay.
      box(9,x,0.08,-9.25,4.6,0.12,2.5);
      for(const gx of [x-2.35,x+2.35])box(2,gx,1.0,-10.3,0.32,2.0,0.32);
      for(let gx=x-1.9;gx<=x+1.91;gx+=0.34)box(4,gx,1.0,-10.28,0.055,1.75,0.055);
      box(4,x,1.93,-10.28,4.3,0.07,0.08);
    }
    box(2,0,4.0,0,0.35,7.6,13.4);
    box(2,0,0.75,8.6,22.2,1.5,0.3);
  }),
  makeModel('alimosho-low-rise-apartment-block',[21.5,15.5,21.5],({box,frontWindow,frontDoor,flatRoof,balcony,tank})=>{
    const w=20.2,d=14.3,floors=3,fh=3.35,h=floors*fh+0.9;
    box(2,0,0.18,0,w+0.5,0.36,d+0.5);
    box(0,0,h/2,0,w,h,d);
    // Repeated apartment bays with shared landings, protected windows and drying rails.
    for(let floor=0;floor<floors;floor++){
      const y=2.0+floor*fh;
      for(const x of [-7.0,-2.35,2.35,7.0]){
        frontWindow(x,y,-7.22,1.45,1.45,{bars:true});
        balcony(x,y+0.62,-7.86,2.25,1.15);
      }
      box(13,0,y-0.98,-7.22,w+0.3,0.12,0.18);
      for(const x of [-8.2,-4.0,0.2,4.4,8.6])box(4,x,y+0.78,-8.18,0.06,0.06,0.06);
    }
    // Central stair core and rear service gallery.
    box(2,8.7,5.4,0,2.3,10.8,14.5);
    for(let floor=0;floor<floors;floor++){
      const y=2.15+floor*fh;
      box(5,8.7,y,-7.34,1.25,2.2,0.07);
      frontDoor(8.7,y,-7.45,0.92,2.15);
    }
    flatRoof(w,d,h);
    tank(-6.8,3.2,h+0.35);tank(6.8,3.2,h+0.35);
    for(const x of [-9.8,9.8])box(4,x,5.0,-7.56,0.11,10.0,0.12);
    // Shared laundry rails in the inner service yard.
    for(const x of [-5.5,0,5.5]){
      box(4,x,2.1,8.0,0.08,4.1,0.08);
      box(4,x+1.2,2.1,8.0,0.08,4.1,0.08);
      box(7,x+0.6,3.4,8.0,1.3,0.06,0.04);
    }
    box(9,0,0.08,9.1,16.0,0.10,3.4);
  })
];

await mkdir(BUILDINGS,{recursive:true});
const manifest={
  stage:'09',
  coordinateFrame:'legacy-compact-world',
  title:'Naija City district-specific architecture starter batch',
  format:'glTF 2.0 binary (GLB)',
  license:'Original Naija City generated assets',
  coordinateSystem:'Y-up, metres',
  texturePolicy:'PBR material factors in this master pass; shared district texture atlases and Basis-compressed variants are a later texture pass.',
  models:[],
  placements:[
    {id:'yaba-historic-bungalow-01',district:'yaba',model:'yaba-historic-bungalow',position:[-28,0,-130],rotationY:0,size:[16.7,8.4,15.4],role:'One-storey Yaba heritage bungalow with shaded veranda, sash-style openings, deep sills, trim and a modest compound edge.',collisionBoxes:[{id:'house',position:[0,3.7,0],halfExtents:[7.3,3.7,5.8]}]},
    {id:'yaba-face-me-face-you-01',district:'yaba',model:'yaba-face-me-face-you-rooming-house',position:[-42,0,115],rotationY:0,size:[23.1,5.8,13.8],role:'Six-room Lagos rooming house with repeated doors, shared veranda and service edge.',collisionBoxes:[{id:'room-wing',position:[0,2.45,0],halfExtents:[10.6,2.3,5.3]}]},
    {id:'yaba-four-storey-tenement-01',district:'yaba',model:'yaba-four-storey-tenement',position:[38,0,160],rotationY:0,size:[18.8,16.6,15.8],role:'Four-storey Lagos tenement with repeated protected windows, shallow balconies and street-level shop bays.',collisionBoxes:[{id:'main-block',position:[0,7.1,0],halfExtents:[9,7.1,6.5]}]},
    {id:'ekiti-yoruba-courtyard-compound-01',district:'ekiti',model:'ekiti-yoruba-courtyard-compound',position:[-250,0,650],rotationY:0,size:[25.5,6.4,25.5],role:'Four-wing Yoruba family compound facing a clear unroofed central courtyard with a perimeter wall and controlled entrance.',collisionBoxes:[{id:'north-wing',position:[0,2.1,-9],halfExtents:[8.4,2.1,2.7]},{id:'south-wing',position:[0,2.1,9],halfExtents:[8.4,2.1,2.7]},{id:'west-wing',position:[-9,2.1,0],halfExtents:[2.7,2.1,6.4]},{id:'east-wing',position:[9,2.1,0],halfExtents:[2.7,2.1,6.4]}]},
    {id:'alimosho-semi-detached-duplex-pair-01',district:'alimosho',model:'alimosho-semi-detached-duplex-pair',position:[-235,0,390],rotationY:0,size:[22.5,12.6,21.2],role:'Two attached but independently entered homes with separate balcony, driveway and gate treatment.',collisionBoxes:[{id:'left-home',position:[-5.55,4.0,0],halfExtents:[5.4,4.0,6.6]},{id:'right-home',position:[5.55,4.0,0],halfExtents:[5.4,4.0,6.6]}]},
    {id:'alimosho-low-rise-apartment-01',district:'alimosho',model:'alimosho-low-rise-apartment-block',position:[-300,0,455],rotationY:0,size:[21.5,15.5,21.5],role:'Three-storey walk-up apartment block with stair core, shared landings, balconies, laundry rails and roof tanks.',collisionBoxes:[{id:'apartment-block',position:[0,7.1,0],halfExtents:[10.1,7.1,7.2]}]}
  ]
};
for(const asset of assets){
  const path=join(BUILDINGS,asset.slug+'.glb');
  await writeFile(path,asset.bytes);
  manifest.models.push({
    slug:asset.slug,nativeSize:asset.nativeSize,triangles:asset.triangles,meshGroups:asset.meshGroups,
    textureFull:'PBR-material-factors',textureLow:'PBR-material-factors',
    fullBytes:asset.bytes.length,lowBytes:asset.bytes.length,
    url:'/assets/buildings/stage-09/'+asset.slug+'.glb',
    lowUrl:'/assets/buildings/stage-09/'+asset.slug+'.glb'
  });
}
await writeFile(MANIFEST,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({
  stage:'09',result:'PASS',models:manifest.models.map(m=>({slug:m.slug,bytes:m.fullBytes,meshes:m.meshGroups,triangles:m.triangles})),
  placements:manifest.placements.length,manifest:MANIFEST
},null,2));
