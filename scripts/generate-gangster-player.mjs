import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'public/assets/hero/The_Gangster.glb');
const LICENSE = join(ROOT, 'public/assets/hero/The_Gangster_LICENSE.txt');
const WORK = join(tmpdir(), `naija-city-gangster-${process.pid}`);
const ANIMATIONS = [
  'idle', 'crouch', 'locomotion', 'actions',
  'punch', 'punch_low', 'fight_idle', 'punch_combo', 'kick_front', 'kick_roundhouse', 'block',
  'reactions', 'interaction', 'climbing',
  'talk_gestures', 'phone_call', 'texting', 'look_around',
  'drive_car', 'board_car', 'alight_car',
  'drive_suv', 'board_suv', 'alight_suv',
  'drive_pickup', 'board_pickup', 'alight_pickup',
  'ride_motorcycle', 'board_motorcycle', 'alight_motorcycle'
].join(',');

const licenseText = `NAIJA CITY — PERMANENT MAIN CHARACTER\n\nCharacter: The Gangster (African male skin variant)\nSource: Ara 3D Gen ready-made character builder, preset “The Gangster”\nSource page: https://ara3dgen.com/characters/\nGenerator: ara3d CLI 0.24.0\nSkin texture verified in the source export: skin_middleage_african_male.jpg\n\nAra’s published Terms of Use (https://ara3dgen.com/terms/, last updated 14 November 2026) state that Ara is free for personal and commercial projects, that character data comes from MakeHuman under CC0, and that motion capture comes from the CMU Graphics Lab Motion Capture Database. The terms also state that characters, films and games made with Ara are the creator’s, including for commercial use.\n\nAra documentation: https://ara3dgen.com/docs/cli/\nOpen-source project: https://github.com/olatunde85/3d-gen\nThe character data is CC0 1.0 (MakeHuman) and the motion-capture source is the CMU Graphics Lab Motion Capture Database.\nThis Naija City build uses the Gangster preset with the African male skin variant, a selected locomotion / parkour / unarmed combat / interaction / vehicle animation set, and WebP texture optimisation for browser delivery.\n`;

await rm(WORK, { recursive: true, force: true });
const rawDir = join(WORK, 'raw');
await mkdir(rawDir, { recursive: true });
const araBin = join(ROOT, 'node_modules/.bin/ara3d');
const gltfBin = join(ROOT, 'node_modules/.bin/gltf-transform');
execFileSync(araBin, [
  'export', '--preset', 'The Gangster', '--detail', 'medium',
  '--animations', ANIMATIONS, '--formats', 'glb', '--out', rawDir
], { cwd: ROOT, stdio: 'inherit' });

const rawAsset = join(rawDir, 'The_Gangster.glb');
const optimizedAsset = join(WORK, 'The_Gangster_optimized.glb');
execFileSync(gltfBin, [
  'optimize', rawAsset, optimizedAsset,
  '--compress', 'false', '--flatten', 'false', '--join', 'false', '--instance', 'false',
  '--simplify', 'false', '--weld', 'false', '--palette', 'false',
  '--texture-compress', 'webp', '--texture-size', '1024'
], { cwd: ROOT, stdio: 'inherit' });

const bytes = await readFile(optimizedAsset);
assert.equal(bytes.subarray(0, 4).toString('ascii'), 'glTF', 'Ara export must be a binary glTF');
assert.equal(bytes.readUInt32LE(4), 2, 'Character must use glTF 2.0');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB length header must match the file');
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
const jointCount = gltf.skins?.[0]?.joints?.length || 0;
const imageNames = (gltf.images || []).map(image => image.name || '');
const animationNames = new Set((gltf.animations || []).map(animation => animation.name));
const requiredClips = [
  'Idle', 'Crouch idle', 'Walk', 'Run', 'Jump start', 'Jump (in air)', 'Jump land',
  'Forward roll', 'Vault over obstacle', 'Ledge hang', 'Climb up ledge',
  'Climb ladder up', 'Climb ladder down', 'Punch', 'Block (unarmed)',
  'Get up (from back)', 'Get up (from front)', 'Open door',
  'Board convertible (driver)', 'Alight from convertible (driver)',
  'Board SUV (driver)', 'Alight from SUV (driver)', 'Drive car', 'Drive SUV'
];
assert.ok(jointCount >= 60, `Expected a full humanoid Ara rig, found ${jointCount} joints`);
assert.ok(imageNames.some(name => /skin_middleage_african_male\.jpg/i.test(name)), 'The Gangster export must use the African male skin texture');
const missing = requiredClips.filter(name => !animationNames.has(name));
assert.deepEqual(missing, [], `Ara export is missing required player animations: ${missing.join(', ')}`);

await mkdir(dirname(TARGET), { recursive: true });
await copyFile(optimizedAsset, TARGET);
await writeFile(LICENSE, licenseText, 'utf8');
console.log(JSON.stringify({
  pass: true,
  character: 'The Gangster',
  source: 'Ara 3D Gen',
  skin: 'skin_middleage_african_male.jpg',
  bytes: bytes.length,
  joints: jointCount,
  animations: animationNames.size,
  requiredClips: requiredClips.length,
  textureFormat: 'WebP, maximum 1024px',
  asset: 'public/assets/hero/The_Gangster.glb'
}, null, 2));
await rm(WORK, { recursive: true, force: true });
