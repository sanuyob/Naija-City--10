import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const m=JSON.parse(await readFile(join(root,'public/assets/world-expansion/stage-09-masterplan.json'),'utf8'));
const r=JSON.parse(await readFile(join(root,'public/assets/world-expansion/stage-10-road-network.json'),'utf8'));
assert.equal(r.districts.length,7);
assert.equal(r.crossDistrictLinks.length,m.roadNetwork.links.length);
const ids=new Set();
for(const d of r.districts){
 assert.equal(d.tileSizeMetres,5000);
 const ns=new Map(d.nodes.map(n=>[n.id,n]));
 for(const n of d.nodes){assert.ok(n.local[0]>=0&&n.local[0]<=5000);assert.ok(n.local[2]>=0&&n.local[2]<=5000);assert.ok(!ids.has(n.id));ids.add(n.id);}
 for(const e of d.edges){assert.ok(ns.has(e.from),e.id+' missing from');assert.ok(ns.has(e.to),e.id+' missing to');assert.ok(e.widthMetres>0);assert.ok(e.controlPointsLocal.length>=2);for(const p of e.controlPointsLocal){assert.ok(p[0]>=0&&p[0]<=5000,e.id+' x out of tile');assert.ok(p[1]>=0&&p[1]<=5000,e.id+' z out of tile');}}
 // Every local road component must be connected.
 const adj=new Map(d.nodes.map(n=>[n.id,[]]));
 for(const e of d.edges){adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);}
 const seen=new Set(),stack=[d.nodes[0].id];while(stack.length){const n=stack.pop();if(seen.has(n))continue;seen.add(n);for(const v of adj.get(n))stack.push(v);}
 assert.equal(seen.size,d.nodes.length,d.id+' has disconnected local roads');
}
for(const l of r.crossDistrictLinks){assert.ok(ids.has(l.fromNode));assert.ok(ids.has(l.toNode));}
const adj=new Map([...ids].map(id=>[id,[]]));
for(const d of r.districts)for(const e of d.edges){adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);}
for(const l of r.crossDistrictLinks){adj.get(l.fromNode).push(l.toNode);adj.get(l.toNode).push(l.fromNode);}
const seen=new Set(),stack=[r.districts[0].nodes[0].id];while(stack.length){const n=stack.pop();if(seen.has(n))continue;seen.add(n);for(const v of adj.get(n))stack.push(v);}
assert.equal(seen.size,ids.size,'world road graph is not connected');
console.log('Stage 10 road graph: '+r.districts.length+' districts, '+ids.size+' nodes, '+r.districts.reduce((n,d)=>n+d.edges.length,0)+' local edges, '+r.crossDistrictLinks.length+' cross-district links; connected and within district bounds.');
