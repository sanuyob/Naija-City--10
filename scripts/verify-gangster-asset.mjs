import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buffer = fs.readFileSync(path.join(root, 'public/assets/hero/The_Gangster.glb'));
assert.equal(buffer.subarray(0, 4).toString('ascii'), 'glTF');
assert.equal(buffer.readUInt32LE(4), 2);
assert.equal(buffer.readUInt32LE(8), buffer.length);
let offset = 12, document = null;
while (offset + 8 <= buffer.length) {
  const length = buffer.readUInt32LE(offset), type = buffer.readUInt32LE(offset + 4);
  offset += 8;
  assert.ok(offset + length <= buffer.length, 'GLB chunk extends beyond file bounds');
  if (type === 0x4e4f534a) { document = JSON.parse(buffer.toString('utf8', offset, offset + length)); break; }
  offset += length;
}
assert.ok(document?.nodes?.some(node => node.name === 'The_Gangster'));
assert.ok(!document.extensionsRequired?.includes('EXT_meshopt_compression'), 'Player asset must not require an unconfigured Meshopt decoder');
assert.ok(document.extensionsRequired?.includes('EXT_texture_webp'));
const skin = document.skins?.[0], bones = skin?.joints.map(index => document.nodes[index]?.name).filter(Boolean) || [];
assert.ok(bones.length >= 65);
for (const bone of ['Hips','Spine','Head','LeftArm','RightArm','LeftUpLeg','RightUpLeg','LeftFoot','RightFoot']) assert.ok(bones.includes(bone), 'Missing bone '+bone);
const imageNames=(document.images||[]).map(image=>image.name||'');
assert.ok(imageNames.some(name=>/skin_middleage_african_male\.jpg/i.test(name)), 'Player skin must be the African male Ara texture');
const animations = (document.animations || []).map(item => item.name);
for (const clip of ['Idle','Crouch idle','Walk','Run','Jump start','Jump (in air)','Jump land','Fall','Forward roll','Side dodge left','Side dodge right','Climb ladder up','Vault over obstacle','Ledge hang','Climb up ledge','Open door','Punch','Block (unarmed)','Get up (from back)','Get up (from front)','Board convertible (driver)','Alight from convertible (driver)','Board SUV (driver)','Alight from SUV (driver)']) assert.ok(animations.includes(clip), 'Missing animation '+clip);
const license = fs.readFileSync(path.join(root, 'public/assets/hero/The_Gangster_LICENSE.txt'), 'utf8');
assert.match(license, /Ara 3D Gen/); assert.match(license, /github\.com\/olatunde85\/3d-gen/); assert.match(license, /CC0 1\.0/); assert.match(license, /CMU Graphics Lab Motion Capture Database/);
const loader=fs.readFileSync(path.join(root,'src/asset-loader.js'),'utf8'), game=fs.readFileSync(path.join(root,'src/game.js'),'utf8'), entry=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
assert.match(loader,/ara3dgen-the-gangster/); assert.match(loader,/naija-city-the-gangster/);
assert.match(game,/bundledUrl:'assets\/hero\/The_Gangster\.glb'/); assert.match(game,/characterId:'male-player'/);
assert.match(entry,/__NAIJA_GANGSTER_PRELOAD__/);
assert.doesNotMatch(loader+game+entry,/tevy-casual-walker-cc0|NaijaCity_Male_Player_CasualWalker/);
console.log(JSON.stringify({pass:true,assetBytes:buffer.length,jointCount:bones.length,animationCount:animations.length,compression:document.extensionsRequired,mainCharacter:'The Gangster',internalControllerSlot:'male-player'}));
