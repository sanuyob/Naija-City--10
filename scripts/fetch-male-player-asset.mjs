import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://tevy.dev/models/casual-walker/v1/lod0.glb';
const EXPECTED_SHA256 = '60f7fec2c35fc46b848d99da4c67f43213eea6d8464aa05ac683ffacf2a576d7';
const TARGET = resolve(dirname(fileURLToPath(import.meta.url)), '../public/assets/hero/NaijaCity_Male_Player_CasualWalker_v1.glb');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const isValid = bytes => bytes.length > 1024 && bytes.subarray(0, 4).toString('ascii') === 'glTF' &&
  bytes.readUInt32LE(4) === 2 && bytes.readUInt32LE(8) === bytes.length;

try {
  const existing = await readFile(TARGET);
  if (isValid(existing) && digest(existing) === EXPECTED_SHA256) {
    console.log('Male player asset already present; pinned SHA-256 verified.');
    process.exit(0);
  }
} catch {}

console.log('Downloading pinned CC0 male player character…');
const response = await fetch(SOURCE_URL, { headers: { 'user-agent': 'NaijaCity-AssetPipeline/1.0' } });
if (!response.ok) throw new Error('Male player asset download failed: HTTP ' + response.status);
const bytes = Buffer.from(await response.arrayBuffer());
if (!isValid(bytes)) throw new Error('Downloaded male player is not a complete glTF 2.0 binary.');
const actual = digest(bytes);
if (actual !== EXPECTED_SHA256) throw new Error('Male player SHA-256 mismatch: ' + actual);
await mkdir(dirname(TARGET), { recursive: true });
await writeFile(TARGET, bytes);
console.log(JSON.stringify({ file: TARGET, bytes: bytes.length, sha256: actual, license: 'CC0 1.0' }));
