import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWorldIdentityRecords } from '../src/world-identity.js';

const manifest=JSON.parse(readFileSync(new URL('../public/assets/stage-08e-manifest.json',import.meta.url),'utf8'));
const records=buildWorldIdentityRecords({
  stage08EState:{buildings:manifest.models.map(item=>({...item,enterable:false}))}
});

assert.equal(records.filter(record=>record.source==='stage08E').length,1,
  'Only the protected Computer Village landmark should remain in the Stage 08E atlas.');
assert.equal(records.find(record=>record.id==='stage08E-yaba-core-01')?.name,'Ikeja Computer Village Electronics Plaza');
assert.equal(records.find(record=>record.id==='stage08E-yaba-core-01')?.district,'Ikeja');
assert.equal(records.find(record=>record.id==='stage08E-yaba-core-01')?.category,'shop');
assert.equal(records.find(record=>record.id==='stage08E-yaba-core-01')?.enterable,false);
assert.equal(records.some(record=>record.id==='stage08E-yaba-core-02'),false);
assert.ok(records.some(record=>record.id==='yaba-street-kiosk'));
assert.ok(records.some(record=>record.id==='yaba-bus-stop'));
assert.equal(new Set(records.map(record=>record.id)).size,records.length,'POI ids must be unique.');
assert(records.every(record=>Array.isArray(record.position)&&record.position.length===3&&record.position.every(Number.isFinite)));
assert.equal(records.find(record=>record.id==='stage08E-yaba-core-01')?.position[2],310);
assert.ok(records.filter(record=>record.source!=='stage08E').every(record=>record.district==='Yaba'),'Yaba roadside POIs should remain in Yaba.');
console.log(JSON.stringify({pass:true,recordCount:records.length,protectedComputerVillageBuildings:records.filter(record=>record.source==='stage08E').length,enterable:records.filter(record=>record.enterable).length,
  categories:[...new Set(records.map(record=>record.category))]},null,2));
