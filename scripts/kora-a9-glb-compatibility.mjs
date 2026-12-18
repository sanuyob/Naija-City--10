import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const filePath = resolve(process.argv[2] || 'public/assets/vehicles/kora-a9-gt.glb');
const source = await readFile(filePath);

if (source.toString('ascii', 0, 4) !== 'glTF') {
  throw new Error('KORA compatibility patch expects a binary glTF file.');
}
if (source.readUInt32LE(4) !== 2 || source.readUInt32LE(8) !== source.length) {
  throw new Error('KORA GLB header or declared file length is invalid.');
}

const jsonLength = source.readUInt32LE(12);
const jsonType = source.readUInt32LE(16);
if (jsonType !== 0x4e4f534a || 20 + jsonLength + 8 > source.length) {
  throw new Error('KORA GLB is missing its first JSON chunk.');
}
const gltf = JSON.parse(source.subarray(20, 20 + jsonLength).toString('utf8').trim());
const binaryHeader = 20 + jsonLength;
const binaryLength = source.readUInt32LE(binaryHeader);
const binaryType = source.readUInt32LE(binaryHeader + 4);
const binaryStart = binaryHeader + 8;
const binaryEnd = binaryStart + binaryLength;
if (binaryEnd > source.length) throw new Error('KORA GLB binary chunk extends beyond the file.');
const binaryData = source.subarray(binaryStart, binaryEnd);
const trailingChunks = source.subarray(binaryEnd);

let normalized = 0;
function normalizeTextureInfo(info) {
  if (!info || typeof info !== 'object') return;
  if (typeof info.texCoord === 'number' && (!Number.isInteger(info.texCoord) || info.texCoord < 0)) {
    info.texCoord = 0;
    normalized++;
  }
  const transform = info.extensions?.KHR_texture_transform;
  if (transform && typeof transform.texCoord === 'number' &&
      (!Number.isInteger(transform.texCoord) || transform.texCoord < 0)) {
    transform.texCoord = 0;
    normalized++;
  }
}

for (const material of gltf.materials || []) {
  const pbr = material.pbrMetallicRoughness || {};
  normalizeTextureInfo(pbr.baseColorTexture);
  normalizeTextureInfo(pbr.metallicRoughnessTexture);
  normalizeTextureInfo(material.normalTexture);
  normalizeTextureInfo(material.occlusionTexture);
  normalizeTextureInfo(material.emissiveTexture);
}
const nodes = new Map((gltf.nodes || []).map(node => [node.name, node]));
for (const name of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
  if (!nodes.has(name)) throw new Error('KORA model is missing wheel pivot ' + name);
}
for (const name of ['THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R']) {
  if (!Number.isInteger(nodes.get(name)?.mesh)) {
    throw new Error('KORA model is missing its physical thruster nozzle mesh ' + name);
  }
}
function verifyTextureCoordinates(value, path = 'gltf') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => verifyTextureCoordinates(item, path + '[' + index + ']'));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'texCoord' && (!Number.isInteger(item) || item < 0)) {
        throw new Error('Invalid texture coordinate index at ' + path + '.' + key);
      }
      verifyTextureCoordinates(item, path + '.' + key);
    }
  }
}
verifyTextureCoordinates(gltf);

if (normalized === 0) {
  console.log(JSON.stringify({ result: 'PASS', patchedTextureCoordinateFields: 0, file: filePath }));
} else {
  const jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
  const paddedJsonLength = (jsonBytes.length + 3) & ~3;
  const jsonChunk = Buffer.alloc(paddedJsonLength, 0x20);
  jsonBytes.copy(jsonChunk);
  const totalLength = 12 + 8 + jsonChunk.length + 8 + binaryData.length + trailingChunks.length;
  const output = Buffer.alloc(totalLength);
  output.write('glTF', 0, 4, 'ascii');
  output.writeUInt32LE(2, 4);
  output.writeUInt32LE(totalLength, 8);
  output.writeUInt32LE(jsonChunk.length, 12);
  output.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(output, 20);
  const nextHeader = 20 + jsonChunk.length;
  output.writeUInt32LE(binaryData.length, nextHeader);
  output.writeUInt32LE(binaryType, nextHeader + 4);
  binaryData.copy(output, nextHeader + 8);
  trailingChunks.copy(output, nextHeader + 8 + binaryData.length);
  await writeFile(filePath, output);
  console.log(JSON.stringify({
    result: 'PASS',
    patchedTextureCoordinateFields: normalized,
    previousBytes: source.length,
    updatedBytes: output.length,
    file: filePath
  }));
}
