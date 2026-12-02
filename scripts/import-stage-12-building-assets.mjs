import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INBOX = path.join(ROOT, 'assets', 'stage-12', 'mesh-editor-exports');
const FULL_IN = path.join(INBOX, 'full');
const LOW_IN = path.join(INBOX, 'low');
const MANIFEST = path.join(ROOT, 'public', 'assets', 'stage-09-district-architecture-manifest.json');
const OUT_FULL = path.join(ROOT, 'public', 'assets', 'buildings', 'stage-09');
const OUT_LOW = path.join(OUT_FULL, 'low');
const WORK_ORDERS = path.join(ROOT, 'assets', 'stage-12', 'building-workorders.json');

function inspectGlb(file, label) {
  const bytes = fs.readFileSync(file);
  if (bytes.length < 28 || bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error(label + ': missing GLB magic header');
  if (bytes.readUInt32LE(4) !== 2) throw new Error(label + ': GLB version must be 2');
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error(label + ': declared GLB length does not match file size');
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || jsonLength < 2 || 20 + jsonLength > bytes.length) {
    throw new Error(label + ': invalid first JSON chunk');
  }
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength).trim());
  if (gltf.asset?.version !== '2.0') throw new Error(label + ': glTF asset version must be 2.0');
  if (!Array.isArray(gltf.meshes) || !gltf.meshes.length) throw new Error(label + ': no meshes found');
  if (!Array.isArray(gltf.materials) || !gltf.materials.length) throw new Error(label + ': PBR materials are required');
  if (gltf.buffers?.some(buffer => buffer.uri)) throw new Error(label + ': external buffer URI is not allowed');
  if (gltf.images?.some(image => image.uri && !image.uri.startsWith('data:'))) {
    throw new Error(label + ': external image URI is not allowed; embed image data in the GLB');
  }
  let triangles = 0;
  for (const [meshIndex, mesh] of gltf.meshes.entries()) {
    if (!Array.isArray(mesh.primitives) || !mesh.primitives.length) throw new Error(label + ': mesh ' + meshIndex + ' has no primitives');
    for (const primitive of mesh.primitives) {
      const attributes = primitive.attributes || {};
      for (const semantic of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
        if (!Number.isInteger(attributes[semantic])) throw new Error(label + ': primitive missing ' + semantic);
      }
      if (!Number.isInteger(primitive.indices)) throw new Error(label + ': primitive must have an index accessor');
      if (!Number.isInteger(primitive.material) || !gltf.materials[primitive.material]?.pbrMetallicRoughness) {
        throw new Error(label + ': primitive must reference a PBR material');
      }
      const indexAccessor = gltf.accessors?.[primitive.indices];
      if (!indexAccessor || indexAccessor.type !== 'SCALAR') throw new Error(label + ': invalid index accessor');
      triangles += Math.floor(indexAccessor.count / 3);
    }
  }
  const binOffset = 20 + jsonLength;
  if (binOffset + 8 > bytes.length || bytes.readUInt32LE(binOffset + 4) !== 0x004e4942) {
    throw new Error(label + ': binary BIN chunk is missing');
  }
  return { bytes: bytes.length, triangles, meshes: gltf.meshes.length, materials: gltf.materials.length };
}

const workOrders = JSON.parse(fs.readFileSync(WORK_ORDERS, 'utf8'));
const stageManifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const expected = workOrders.assets.map(asset => asset.slug);
const bySlug = new Map(stageManifest.models.map(model => [model.slug, model]));
for (const slug of expected) {
  if (!bySlug.has(slug)) throw new Error('Stage 09 manifest is missing model ' + slug);
}
const missing = [];
for (const slug of expected) {
  for (const [tier, dir] of [['full', FULL_IN], ['low', LOW_IN]]) {
    const file = path.join(dir, slug + '.glb');
    if (!fs.existsSync(file)) missing.push(tier + '/' + slug + '.glb');
  }
}
if (!missing.length && expected.length) {
  const reports = [];
  for (const slug of expected) {
    const fullPath = path.join(FULL_IN, slug + '.glb');
    const lowPath = path.join(LOW_IN, slug + '.glb');
    const full = inspectGlb(fullPath, slug + ' full');
    const low = inspectGlb(lowPath, slug + ' low');
    if (low.triangles >= full.triangles) {
      throw new Error(slug + ': low-detail GLB must contain fewer triangles than full-detail GLB');
    }
    reports.push({ slug, full, low });
  }
  fs.mkdirSync(OUT_FULL, { recursive: true });
  fs.mkdirSync(OUT_LOW, { recursive: true });
  for (const report of reports) {
    fs.copyFileSync(path.join(FULL_IN, report.slug + '.glb'), path.join(OUT_FULL, report.slug + '.glb'));
    fs.copyFileSync(path.join(LOW_IN, report.slug + '.glb'), path.join(OUT_LOW, report.slug + '.glb'));
    const model = bySlug.get(report.slug);
    model.url = '/assets/buildings/stage-09/' + report.slug + '.glb';
    model.lowUrl = '/assets/buildings/stage-09/low/' + report.slug + '.glb';
    model.fullBytes = report.full.bytes;
    model.lowBytes = report.low.bytes;
    model.meshEditor = { status: 'validated', fullTriangles: report.full.triangles, lowTriangles: report.low.triangles,
      fullMeshes: report.full.meshes, lowMeshes: report.low.meshes, pbrMaterials: report.full.materials };
  }
  stageManifest.assetPipeline = {
    stage: '12',
    status: 'approved-mesh-editor-exports-imported',
    modellingPolicy: 'BuildGen -> Plannr Construction -> Mesh Editor; PlayCanvas is runtime only',
    sourceDirectories: ['assets/stage-12/mesh-editor-exports/full', 'assets/stage-12/mesh-editor-exports/low']
  };
  fs.writeFileSync(MANIFEST, JSON.stringify(stageManifest, null, 2) + '\n');
  console.log('Stage 12 importer PASS: all six full/low GLB pairs validated and installed.');
} else {
  console.log('Stage 12 importer PENDING: no runtime assets replaced.');
  console.log(missing.length ? 'Missing exports: ' + missing.join(', ') : 'No Stage 12 work orders found.');
}
