import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const master=JSON.parse(await readFile(join(ROOT,'public/assets/world-expansion/stage-09-masterplan.json'),'utf8'));
const out=join(ROOT,'public/assets/world-expansion/stage-10-road-network.json');
const profiles={
  alimosho:{arterial:'primary-arterial',collector:'district-collector',local:'residential',market:'market',surface:'weathered-asphalt',urban:'residential-loop'},
  ikeja:{arterial:'primary-arterial',collector:'district-collector',local:'residential',market:'market',surface:'patched-asphalt',urban:'commercial-grid'},
  yaba:{arterial:'primary-arterial',collector:'district-collector',local:'residential',market:'market',surface:'weathered-asphalt',urban:'historic-irregular'},
  'victoria-island':{arterial:'coastal-arterial',collector:'district-collector',local:'residential',market:'market',surface:'fresh-asphalt',urban:'boulevard-grid'},
  'ekiti-uplands':{arterial:'regional-highway',collector:'district-collector',local:'rural-laterite',market:'market',surface:'laterite',urban:'ridge-following'},
  lekki:{arterial:'coastal-arterial',collector:'district-collector',local:'estate',market:'market',surface:'fresh-asphalt',urban:'estate-loops'},
  'eko-atlantic':{arterial:'coastal-arterial',collector:'district-collector',local:'estate',market:'service-lane',surface:'fresh-asphalt',urban:'planned-superblocks'}
};
const widths={'regional-highway':32,'primary-arterial':26,'coastal-arterial':24,'district-collector':17,'residential':10,'estate':9,'market':10,'rural-laterite':7,'service-lane':6};
const surfaceByClass={ 'regional-highway':'weathered-asphalt','primary-arterial':'weathered-asphalt','coastal-arterial':'fresh-asphalt','district-collector':'patched-asphalt','residential':'weathered-asphalt','estate':'fresh-asphalt','market':'patched-asphalt','rural-laterite':'laterite','service-lane':'compacted-gravel'};
const links=master.roadNetwork.links;
const districts=[];
const portalsByLink={};
function worldPoint(d,p){return [d.tileOrigin[0]+p[0],p[1],d.tileOrigin[2]+p[2]];}
for(const d of master.districts){
 const profile=profiles[d.id],nodes=[],edges=[],nodeMap=new Map();
 function node(id,x,z,kind='junction'){
  if(nodeMap.has(id))return nodeMap.get(id);
  const n={id:d.id+':'+id,districtId:d.id,kind,local:[round(x),0,round(z)],world:[round(d.tileOrigin[0]+x),0,round(d.tileOrigin[2]+z)]};
  nodes.push(n);nodeMap.set(id,n);return n;
 }
 function round(n){return Math.round(n*100)/100;}
 function edge(id,a,b,roadClass,points,extra={}){
  edges.push({id:d.id+':'+id,districtId:d.id,from:a.id,to:b.id,roadClass,widthMetres:widths[roadClass],surface:surfaceByClass[roadClass],controlPointsLocal:points.map(p=>[round(p[0]),round(p[1])]),terrainFollowing:true,gradeControl:'sampled-terrain-cut-fill',features:featuresFor(roadClass,d.id),...extra});
 }
 function featuresFor(c,id){
  const base=['kerbs-or-shoulders','drainage-continuity','junction-aprons'];
  if(c==='regional-highway'||c==='primary-arterial'||c==='coastal-arterial')base.push('lane-markings','streetlights','direction-signage');
  if(c==='district-collector')base.push('sidewalks','covered-and-open-drain-sections','pedestrian-crossings');
  if(c==='residential'||c==='estate')base.push('footpaths-where-required','driveway-access','utility-poles-and-overhead-lines');
  if(c==='market'||c==='service-lane')base.push('loading-bays','vendor-frontage-clearance','open-drain-sections');
  if(c==='rural-laterite')base.push('laterite-shoulders','culverts-at-water-crossings');
  if(id==='eko-atlantic')base.push('promenade-interface','coastal-drainage');
  if(id==='ekiti-uplands')base.push('granite-cut-slope-protection','ridge-view-pullouts');
  return base;
 }
 // Portal positions are derived from the Stage 09 cross-district links, not guessed.
 const portalNodes=[];
 for(const l of links){
  let world=null,side=null;
  if(l.from===d.id){world=l.start;side='from';}
  if(l.to===d.id){world=l.end;side='to';}
  if(!world)continue;
  const x=world[0]-d.tileOrigin[0],z=world[1]-d.tileOrigin[2];
  const axis=Math.abs(z-2500)<=Math.abs(x-2500)?'east-west':'north-south';
  const p=node('portal-'+l.id,x,z,'interdistrict-portal');
  portalNodes.push({linkId:l.id,side,nodeId:p.id,local:p.local,axis});
  portalsByLink[l.id]??={};
  portalsByLink[l.id][side]={districtId:d.id,nodeId:p.id,world:[world[0],0,world[1]]};
 }
 // Main arterial cross; portal nodes become exact graph junctions on the relevant axis.
 const west=node('arterial-west',0,2500,'arterial-junction');
 const east=node('arterial-east',5000,2500,'arterial-junction');
 const north=node('arterial-north',2500,0,'arterial-junction');
 const south=node('arterial-south',2500,5000,'arterial-junction');
 const centre=node('arterial-centre',2500,2500,'major-junction');
 const xAxis=[west,...portalNodes.filter(p=>p.axis==='east-west').map(p=>nodeMap.get(p.nodeId.split(':').at(-1))),centre,east].sort((a,b)=>a.local[0]-b.local[0]);
 const zAxis=[north,...portalNodes.filter(p=>p.axis==='north-south').map(p=>nodeMap.get(p.nodeId.split(':').at(-1))),centre,south].sort((a,b)=>a.local[2]-b.local[2]);
 for(let i=0;i<xAxis.length-1;i++){const a=xAxis[i],b=xAxis[i+1],mx=(a.local[0]+b.local[0])/2;edge('arterial-ew-'+i,a,b,profile.arterial,[[a.local[0],a.local[2]],[mx,a.local[2]+(i%2?42:-35)],[b.local[0],b.local[2]]],{lanes:4,urbanForm:profile.urban});}
 for(let i=0;i<zAxis.length-1;i++){const a=zAxis[i],b=zAxis[i+1],mz=(a.local[2]+b.local[2])/2;edge('arterial-ns-'+i,a,b,profile.arterial,[[a.local[0],a.local[2]],[a.local[0]+(i%2?38:-32),mz],[b.local[0],b.local[2]]],{lanes:4,urbanForm:profile.urban});}
 // Curving collector ring around the district's principal activity area.
 const ringCoords=[[1050,1450],[2500,950],[3950,1450],[4200,2500],[3950,3550],[2500,4050],[1050,3550],[800,2500]];
 const ring=ringCoords.map((p,i)=>node('collector-ring-'+i,p[0],p[1],'collector-junction'));
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],mx=(a.local[0]+b.local[0])/2,mz=(a.local[2]+b.local[2])/2;edge('collector-ring-'+i,a,b,profile.collector,[[a.local[0],a.local[2]],[mx+(i%2?55:-45),mz+(i%2?-35:50)],[b.local[0],b.local[2]]],{lanes:2,urbanForm:profile.urban});}
 for(let i=0;i<ring.length;i++){const a=ring[i];edge('collector-spoke-'+i,centre,a,profile.collector,[[centre.local[0],centre.local[2]],[(centre.local[0]+a.local[0])/2,(centre.local[2]+a.local[2])/2],[a.local[0],a.local[2]]],{lanes:2,urbanForm:profile.urban});}
 // Four distinct neighbourhood access loops; they are connected to the collector ring.
 const loops=[
  [[250,650],[650,450],[1100,600],[1250,950],[850,1100],[450,950],[250,650]],
  [[3750,450],[4300,650],[4550,1050],[4200,1250],[3850,1000],[3750,450]],
  [[3750,4550],[4300,4350],[4550,3950],[4200,3750],[3850,4000],[3750,4550]],
  [[250,4350],[650,4550],[1100,4400],[1250,4050],[850,3900],[450,4050],[250,4350]]
 ];
 const attach=[ring[0],ring[2],ring[4],ring[6]];
 for(let q=0;q<4;q++){
  const coords=loops[q],loopNodes=coords.slice(0,-1).map((p,i)=>node('local-'+q+'-'+i,p[0],p[1],'neighbourhood-junction'));
  const start=attach[q];edge('neighbourhood-feed-'+q,start,loopNodes[0],profile.local,[[start.local[0],start.local[2]],[(start.local[0]+loopNodes[0].local[0])/2,(start.local[2]+loopNodes[0].local[2])/2],[loopNodes[0].local[0],loopNodes[0].local[2]]],{lanes:2,urbanForm:profile.urban});
  for(let i=0;i<loopNodes.length;i++){const a=loopNodes[i],b=loopNodes[(i+1)%loopNodes.length],mid=coords[i+1];edge('neighbourhood-loop-'+q+'-'+i,a,b,profile.local,[[a.local[0],a.local[2]],[mid[0],mid[1]],[b.local[0],b.local[2]]],{lanes:2,urbanForm:profile.urban});}
 }
 const market=node('market-service-node',1500,2500,'market-access');
 edge('market-service-approach',ring[7],market,profile.market,[[ring[7].local[0],ring[7].local[2]],[1150,2500],[market.local[0],market.local[2]]],{lanes:2,urbanForm:profile.urban});
 // Secondary identity road: Ekiti follows ridge contours; Eko Atlantic uses planned boulevard blocks.
 if(d.id==='ekiti-uplands'){
  const a=node('ridge-view-east',4550,1750,'scenic-road-junction'),b=node('ridge-view-west',450,3250,'scenic-road-junction');
  edge('ridge-contour-road',a,b,'rural-laterite',[[4550,1750],[3900,1500],[3300,1900],[2600,2200],[1900,2800],[1100,3100],[450,3250]],{lanes:1,urbanForm:'ridge-following',surface:'laterite'});
  edge('ridge-east-collector-feed',ring[2],a,profile.collector,[[ring[2].local[0],ring[2].local[2]],[4400,1550],[4550,1750]],{lanes:1,urbanForm:'ridge-following'});
  edge('ridge-west-collector-feed',ring[6],b,profile.collector,[[ring[6].local[0],ring[6].local[2]],[700,3400],[450,3250]],{lanes:1,urbanForm:'ridge-following'});
 }
 if(d.id==='eko-atlantic'){
  const a=node('promenade-north',650,650,'promenade-junction'),b=node('promenade-south',4350,4350,'promenade-junction');
  edge('planned-boulevard-diagonal',a,b,'coastal-arterial',[[650,650],[1600,1050],[2500,2500],[3400,3950],[4350,4350]],{lanes:4,urbanForm:'planned-superblocks',features:['boulevard-lighting','promenade-interface','coastal-drainage','cycle-and-pedestrian-edge']});
  edge('promenade-north-feed',ring[0],a,profile.collector,[[ring[0].local[0],ring[0].local[2]],[850,1000],[650,650]],{lanes:2,urbanForm:'planned-superblocks'});
  edge('promenade-south-feed',ring[4],b,profile.collector,[[ring[4].local[0],ring[4].local[2]],[4150,4000],[4350,4350]],{lanes:2,urbanForm:'planned-superblocks'});
 }
 districts.push({id:d.id,name:d.name,tileOrigin:d.tileOrigin,tileSizeMetres:5000,urbanForm:profile.urban,nodes,edges,portals:portalNodes});
}
const crossDistrictLinks=links.map(l=>{
 const p=portalsByLink[l.id];
 if(!p?.from||!p?.to)throw new Error('Missing district portal for '+l.id);
 return {id:l.id,fromNode:p.from.nodeId,toNode:p.to.nodeId,fromDistrict:l.from,toDistrict:l.to,roadClass:l.class,widthMetres:widths[l.class]??26,surface:l.surface,bridge:l.bridge,worldPoints:[[l.start[0],0,l.start[1]],[l.end[0],0,l.end[1]]],requiresSplineBridgeDeck:l.bridge,notes:l.notes};
});
const data={schemaVersion:1,stage:'10',title:'Naija City district-local and inter-district road graph',status:'road-graph-baseline',units:'metres',coordinateSystem:'Y-up; world X/Z; district-local X/Z in 0..5000',sourceMasterplan:'stage-09-masterplan.json',districts,crossDistrictLinks,geometryContract:{centreline:'Use the control-point polyline as a spline guide; sample at <=5 m spacing before ribbon generation.',surface:'Generate terrain-conforming asphalt/laterite ribbons, not long flat boxes.',junctions:'Resolve intersecting road ribbons into one junction apron with continuous normals and no z-fighting.',roadside:'Generate shoulders, kerbs, open/covered drains, culverts, sidewalks, signs, poles, wires and lights as separate streamed systems.',materialFamilies:['fresh-asphalt','weathered-asphalt','patched-asphalt','concrete-paving','laterite','compacted-gravel'],roadWidthsAre:'Provisional game-art dimensions only; not civil-engineering standards.',terrainDependency:'Final elevation and cut/fill geometry is deferred until Stage 11 terrain sampling is available.'}};
await writeFile(out,JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({output:out,districts:districts.length,localNodes:districts.reduce((n,d)=>n+d.nodes.length,0),localEdges:districts.reduce((n,d)=>n+d.edges.length,0),crossLinks:crossDistrictLinks.length}));
