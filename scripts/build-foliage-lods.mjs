import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'public/assets/foliage/toolbench-forest-kit/lod0');
const targetDir = path.join(root, 'public/assets/foliage/toolbench-forest-kit/lod1');
const models = ['palm', 'round_large', 'round_medium', 'poplar', 'birch', 'bush', 'bush_flowering', 'grass_tuft', 'rock_cluster', 'log'];

function decodeGlb(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) throw new Error('Invalid glTF 2.0 binary');
  let offset = 12;
  let json = null;
  let bin = Buffer.alloc(0);
  while (offset < bytes.length) {
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8').trim());
    else if (type === 0x004e4942) bin = Buffer.from(data);
    offset += 8 + length;
  }
  if (!json || !json.buffers?.length) throw new Error('Missing glTF JSON or binary buffer');
  return { json, bin };
}

function readAccessor(json, bin, index, kind) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const typeInfo = kind === 'indices'
    ? ({5121:[Uint8Array,1],5123:[Uint16Array,2],5125:[Uint32Array,4]})[accessor.componentType]
    : ({5126:[Float32Array,4],5123:[Uint16Array,2],5122:[Int16Array,2]})[accessor.componentType];
  if (!typeInfo) throw new Error(`Unsupported ${kind} accessor component type ${accessor.componentType}`);
  const [Ctor, componentBytes] = typeInfo;
  const components = kind === 'indices' ? 1 : 3;
  const count = accessor.count;
  const elementBytes = componentBytes * components;
  const stride = view.byteStride || elementBytes;
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const out = new Ctor(count * components);
  for (let v = 0; v < count; v++) {
    for (let c = 0; c < components; c++) {
      const at = start + v * stride + c * componentBytes;
      let value;
      if (Ctor === Float32Array) value = bin.readFloatLE(at);
      else if (Ctor === Uint8Array) value = bin.readUInt8(at);
      else if (Ctor === Uint16Array) value = bin.readUInt16LE(at);
      else if (Ctor === Int16Array) value = bin.readInt16LE(at);
      else value = bin.readUInt32LE(at);
      out[v * components + c] = value;
    }
  }
  if (kind === 'positions' && accessor.componentType !== 5126) throw new Error('Forest kit positions are expected to be float32.');
  return out;
}

function encodeGlb(json, bin) {
  const jsonBytesRaw = Buffer.from(JSON.stringify(json));
  const jsonPadding = (4 - jsonBytesRaw.length % 4) % 4;
  const jsonBytes = Buffer.concat([jsonBytesRaw, Buffer.alloc(jsonPadding, 0x20)]);
  const binPadding = (4 - bin.length % 4) % 4;
  const binBytes = Buffer.concat([bin, Buffer.alloc(binPadding)]);
  json.buffers[0].byteLength = bin.length;
  const total = 12 + 8 + jsonBytes.length + 8 + binBytes.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBytes.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonBytes, binHeader, binBytes]);
}

await MeshoptSimplifier.ready;
await fs.mkdir(targetDir, { recursive: true });
const report = [];
for (const model of models) {
  const source = path.join(sourceDir, `${model}.glb`);
  const decoded = decodeGlb(await fs.readFile(source));
  const json = decoded.json;
  let bin = decoded.bin;
  let inputTriangles = 0;
  let outputTriangles = 0;
  let simplifiedPrimitives = 0;
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      if (primitive.mode !== undefined && primitive.mode !== 4) continue;
      if (primitive.indices === undefined) throw new Error(`${model}: primitive without indices requires explicit index generation`);
      const indices = readAccessor(json, bin, primitive.indices, 'indices');
      const positions = readAccessor(json, bin, primitive.attributes.POSITION, 'positions');
      inputTriangles += indices.length / 3;
      const desired = Math.max(3, Math.floor((indices.length * 0.58) / 3) * 3);
      // The source low-poly meshes intentionally duplicate vertices at hard
      // normal boundaries. Weld positions for the simplifier, then map the
      // resulting indices back to the original vertex records so normals and
      // material boundaries survive in the LOD file.
      const remap = MeshoptSimplifier.generatePositionRemap(positions, 3);
      const uniqueToOriginal = [];
      const remapToUnique = new Map();
      const weldedIndices = new Uint32Array(indices.length);
      for (let vertex = 0; vertex < remap.length; vertex++) {
        const remapId = remap[vertex];
        let uniqueId = remapToUnique.get(remapId);
        if (uniqueId === undefined) {
          uniqueId = uniqueToOriginal.length;
          remapToUnique.set(remapId, uniqueId);
          uniqueToOriginal.push(vertex);
        }
      }
      for (let index = 0; index < indices.length; index++) {
        weldedIndices[index] = remapToUnique.get(remap[indices[index]]);
      }
      const weldedPositions = new Float32Array(uniqueToOriginal.length * 3);
      for (let vertex = 0; vertex < uniqueToOriginal.length; vertex++) {
        weldedPositions.set(positions.subarray(uniqueToOriginal[vertex] * 3, uniqueToOriginal[vertex] * 3 + 3), vertex * 3);
      }
      const [simplified, error] = MeshoptSimplifier.simplify(
        weldedIndices, weldedPositions, 3, desired, 0.06, ['Prune']
      );
      const mapped = Uint32Array.from(simplified, vertex => uniqueToOriginal[vertex]);
      const chosen = mapped.length >= 3 && mapped.length < indices.length ? mapped : Uint32Array.from(indices);
      outputTriangles += chosen.length / 3;
      if (chosen.length < indices.length) simplifiedPrimitives++;
      const maxIndex = chosen.reduce((max, value) => Math.max(max, value), 0);
      const use16 = maxIndex <= 65535;
      const encoded = use16 ? Buffer.from(Uint16Array.from(chosen).buffer) : Buffer.from(chosen.buffer.slice(chosen.byteOffset, chosen.byteOffset + chosen.byteLength));
      while (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(1)]);
      const byteOffset = bin.length;
      bin = Buffer.concat([bin, encoded]);
      const viewIndex = json.bufferViews.length;
      json.bufferViews.push({ buffer: 0, byteOffset, byteLength: encoded.length, target: 34963 });
      const accessorIndex = json.accessors.length;
      json.accessors.push({ bufferView: viewIndex, byteOffset: 0, componentType: use16 ? 5123 : 5125, count: chosen.length, type: 'SCALAR', min: [0], max: [maxIndex] });
      primitive.indices = accessorIndex;
      primitive.extensions = primitive.extensions || {};
      delete primitive.extensions.EXT_meshopt_compression;
      if (!Object.keys(primitive.extensions).length) delete primitive.extensions;
      primitive.extras = { ...(primitive.extras || {}), naijaLodSimplificationError: Number(error.toFixed(6)) };
    }
  }
  json.asset = { ...json.asset, generator: 'Naija City foliage LOD1 generated with meshoptimizer simplifier from the original CC0 mesh' };
  json.extras = { ...(json.extras || {}), naijaCityLod: 1, sourceAsset: model, sourceLicense: 'CC0-1.0', sourceTriangles: inputTriangles, lodTriangles: outputTriangles };
  const output = path.join(targetDir, `${model}.glb`);
  await fs.writeFile(output, encodeGlb(json, bin));
  const reduction = inputTriangles ? 1 - outputTriangles / inputTriangles : 0;
  if (outputTriangles > inputTriangles) throw new Error(`${model}: LOD1 has more triangles than LOD0`);
  report.push({ model, inputTriangles, outputTriangles, reduction: Number((reduction * 100).toFixed(1)), simplifiedPrimitives, bytes: (await fs.stat(output)).size });
}
await fs.writeFile(path.join(targetDir, 'lod-report.json'), JSON.stringify({ algorithm: 'meshoptimizer MeshoptSimplifier 1.3.0', targetRatio: 0.58, targetError: 0.06, positionWeld: true, models: report }, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
