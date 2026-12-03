import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pc from 'playcanvas';
import { createActorPhysics } from '../src/actor-physics.js';
import { createDistrictNpcSystem, isNpcOnShift } from '../src/district-npc-system.js';
import { NPC_DEFINITIONS, NPC_DISTRICT_COUNTS } from '../src/npc-roster.js';

assert.equal(isNpcOnShift(7, [6, 19]), true);
assert.equal(isNpcOnShift(19, [6, 19]), false);
assert.equal(isNpcOnShift(2, [22, 6]), true, 'overnight shifts cross midnight');
assert.equal(isNpcOnShift(12, [22, 6]), false);

const app = { systems: {} };
app.root = new pc.Entity('app-root', app);
app.root.enabled = true;
const districtRoots = {};
for (const key of ['yaba', 'ikeja', 'alimosho', 'lekki', 'victoriaIsland', 'ekoAtlantic', 'ekiti']) {
  districtRoots[key] = new pc.Entity('district-' + key, app);
  districtRoots[key].enabled = true;
  app.root.addChild(districtRoots[key]);
}
const physics = createActorPhysics({ colliders: [], groundY: 0 });
let unloadCount = 0;
let openedDialogue = null;
let chooseDialogue = null;
let openedDialoguePosition = null;
const spokenReactions = [];
const loadCharacter = async def => {
  const root = new pc.Entity('test-' + def.id, app);
  const transitions = [];
  const assignments = [];
  root.anim = { assignAnimation() {}, baseLayer: { transition(name) { transitions.push(name); }, assignAnimation(name) { assignments.push(name); } } };
  return { root, asset: { unload() { unloadCount++; } }, clips: { idle: 'Idle', walk: 'Walk', work: 'Special', interact: 'Talk', hit: 'Hit' }, clipNames: ['Idle','Walk','Special','Talk','Hit'], transitions, assignments };
};
const system = createDistrictNpcSystem({ app, districtRoots, physics, loadCharacter, onDialogue: (dialogue, choose, position) => { openedDialogue = dialogue; chooseDialogue = choose; openedDialoguePosition = position; }, onVoice: line => spokenReactions.push(line) });
let state = system.getState();
assert.equal(state.definitions, 76);
assert.deepEqual(NPC_DISTRICT_COUNTS, { alimosho: 11, yaba: 6, ikeja: 6, lekki: 14, victoriaIsland: 13, ekoAtlantic: 13, ekiti: 13 });
assert.equal(new Set(NPC_DEFINITIONS.map(actor => actor.url)).size, 64, 'all 64 roster entries use unique GLBs');
assert.equal(new Set(NPC_DEFINITIONS.map(actor => actor.id)).size, 76, 'all 76 district actor profiles have unique stable ids');
assert.ok(NPC_DEFINITIONS.every(actor => actor.url.endsWith('.glb') && actor.route.length >= 3 && actor.schedule.length === 2));
assert.equal(new Set(NPC_DEFINITIONS.map(actor => actor.pack + '/' + actor.model)).size, 64, 'the twelve extra Yaba/Ikeja entries reuse the 64 downloaded source models');
for (const actor of NPC_DEFINITIONS.filter(actor => actor.district === 'alimosho')) {
  assert.ok(actor.spawn[0] >= -5800 && actor.spawn[0] <= -800, actor.id + ' is inside the Alimosho expansion X bounds');
  assert.ok(actor.spawn[2] >= -2110 && actor.spawn[2] <= 2890, actor.id + ' is inside the Alimosho expansion Z bounds');
}
assert.equal(NPC_DISTRICT_COUNTS.yaba, 6);
assert.equal(NPC_DISTRICT_COUNTS.ikeja, 6);

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const actor of NPC_DEFINITIONS) {
  const file = path.join(projectRoot, 'public', actor.url);
  assert.ok(fs.existsSync(file), `imported NPC GLB exists: ${actor.id}`);
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  assert.ok(gltf.materials.some(material => material.pbrMetallicRoughness), `${actor.id} keeps its source PBR materials`);
  assert.equal(gltf.images.length, 2, `${actor.id} has its two source texture maps`);
  const binaryStart = 28 + jsonLength;
  const dimensions = gltf.images.map(image => {
    const view = gltf.bufferViews[image.bufferView];
    const imageBytes = bytes.subarray(binaryStart + (view.byteOffset || 0), binaryStart + (view.byteOffset || 0) + view.byteLength);
    assert.equal(imageBytes.toString('ascii', 1, 4), 'PNG');
    return [imageBytes.readUInt32BE(16), imageBytes.readUInt32BE(20)];
  });
  assert.deepEqual(dimensions, [[512, 2048], [128, 128]], `${actor.id} uses the imported 1MP atlas plus detail map`);
}

assert.equal(NPC_DEFINITIONS.find(actor => actor.id === 'alimosho-street-cleaner')?.model, 'StockClerk', 'street cleaner has a dedicated shop/cleaning model, not site-engineer workwear');
assert.equal(NPC_DEFINITIONS.find(actor => actor.id === 'alimosho-street-cleaner')?.outfitStyle, 'sanitation-green');
assert.equal(state.activeCount, 0);
assert.equal(state.capsuleActors, 0);
assert.ok(state.characters.every(actor => actor.capsule.radius > 0 && actor.capsule.height > 1.5));

system.setActiveDistrict('ekiti');
await system.whenReady();
state = system.getState();
assert.equal(state.activeDistrict, 'ekiti');
assert.equal(state.activeCount, 13);
const farmer = state.characters.find(actor => actor.id === 'ekiti-farm-hand');
assert.ok(farmer.loaded && farmer.visible);
assert.equal(farmer.capsule.shape, 'vertical-capsule');
assert.equal(farmer.capsule.radius, 0.32);
assert.equal(farmer.capsule.height, 1.78);
assert.equal(farmer.clips.walk, 'Walk');
const start = farmer.position;
for (let i = 0; i < 240; i++) system.update(0.05, { position: start });
state = system.getState();
const movedFarmer = state.characters.find(actor => actor.job === 'farmer');
assert.notDeepEqual(movedFarmer.position, start, 'farmer moves along field-row work route');
assert.ok(movedFarmer.workCycles > 0, 'farmer completes work points');
assert.ok(physics.getState().actorsMoved > 0);
assert.ok(state.nearPhysicsSteps > 0, 'near NPCs use the detailed capsule collision solver');

const interaction = system.interact('ekiti-farm-hand');
assert.equal(interaction.ok, true);
assert.match(interaction.message, /maize|soil/i);
assert.equal(openedDialogue.speaker, 'Smallholder farmer');
assert.equal(openedDialogue.options.length, 4);
assert.equal(openedDialogue.options[0].id, 'area');
assert.equal(openedDialogue.voiceKey, 'farmer.greeting');
const farmHandAfterInteraction = system.getState().characters.find(actor => actor.id === 'ekiti-farm-hand');
assert.deepEqual(openedDialoguePosition, farmHandAfterInteraction.position);
const areaResponse = chooseDialogue('area');
assert.match(areaResponse.message, /upland roads/i);
assert.equal(areaResponse.voiceKey, 'farmer.ekiti.area');
assert.deepEqual(areaResponse.position, farmHandAfterInteraction.position);
assert.match(chooseDialogue('work').message, /maize|soil/i);
const goodbye = chooseDialogue('goodbye');
assert.equal(goodbye.close, true);
const reaction = system.reactToPlayerAction('sprint-past', movedFarmer.position);
assert.equal(reaction.ok, true);
assert.equal(reaction.reaction, 'turn-and-speak');
assert.match(reaction.message, /slow down/i);
assert.equal(spokenReactions.at(-1).speaker, reaction.role);
assert.match(spokenReactions.at(-1).voiceKey, /farmer\.reaction\.sprint-past/);
const spar = system.sparNearest(movedFarmer.position);
assert.equal(spar.ok, true);
assert.equal(spar.lethal, false);
assert.equal(spar.effect, 'brief-stun-and-knockback');
assert.ok(system.getState().reactions >= 2, 'approach, player-action and sparring reactions are tracked');
assert.equal(system.getState().characters.find(actor => actor.job === 'farmer').state, 'hit');
assert.equal(system.sparNearest(movedFarmer.position).reason, 'cooldown');

system.setActiveDistrict('lekki');
await system.whenReady();
state = system.getState();
assert.equal(state.activeDistrict, 'lekki');
assert.equal(state.activeCount, 14);
assert.equal(state.characters.find(actor => actor.id === 'lekki-estate-security').visible, true);
assert.equal(state.residentCharacters, 14, 'only the current district remains resident');
assert.equal(state.characters.filter(actor => actor.district === 'ekiti' && actor.loaded).length, 0, 'previous district characters are unloaded, not merely hidden');
assert.equal(unloadCount, 13, 'previous district assets release their GPU/CPU resources');
assert.equal(state.unloadedCharacters, 13);
assert.ok(state.loadedCharacters >= 27, 'district changes load the next district after the previous one is released');
assert.equal(state.characters.find(actor => actor.job === 'farmer').visible, false);
for (const job of ['vendor','retail-clerk','store-manager','shopper','resident','delivery-rider','emergency','chef','security','office-worker','teacher','entertainer','student','school-admin','executive','it-technician','receptionist','sales-rep','site-worker','artisan','hospitality','customer','passenger','transport-operator','logistics-worker','checkpoint-security','site-engineer','farmer','cleaner']) {
  assert.ok(system.jobProfiles[job], `job profile exists: ${job}`);
}
system.setActiveDistrict('ekiti');
await system.whenReady();
assert.equal(system.getState().residentCharacters, 13, 're-entering a district reloads its assets cleanly');
assert.equal(system.getState().characters.find(actor => actor.id === 'ekiti-farm-hand').loaded, true);
system.destroy();
assert.equal(system.getState().residentCharacters, 0, 'destroy releases every resident character');
console.log('District NPC tests passed: 64 unique imported CC0 PBR models assigned to 76 district actor profiles across seven districts, with texture checks, streamed unload/reload, shift schedules, capsule movement, work routes, branching dialogue, proximity/player-action reactions, friendly sparring and 29 job profiles.');
