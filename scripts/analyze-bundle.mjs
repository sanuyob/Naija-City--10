import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const root = new URL('../dist/assets/', import.meta.url);
const files = (await readdir(root)).filter(name => name.endsWith('.js'));
assert.ok(files.length, 'No production JavaScript assets found');
let raw = 0, compressed = 0;
let entryRaw = 0, entryGzip = 0;
let largestRaw = 0, largestGzip = 0;
for (const name of files) {
  const bytes = await readFile(new URL(name, root));
  const gzipBytes = gzipSync(bytes, { level: 9 }).byteLength;
  raw += bytes.byteLength;
  compressed += gzipBytes;
  largestRaw = Math.max(largestRaw, bytes.byteLength);
  largestGzip = Math.max(largestGzip, gzipBytes);
  const isEntry = name.startsWith('index-') || name.startsWith('main-');
  if (isEntry) { entryRaw += bytes.byteLength; entryGzip += gzipBytes; }
  console.log(`  ${name}: ${(bytes.byteLength/1024).toFixed(1)} KiB raw / ${(gzipBytes/1024).toFixed(1)} KiB gzip${isEntry ? ' (initial entry)' : ''}`);
}
console.log(`Total production JS: ${(raw/1024).toFixed(1)} KiB minified; ${(compressed/1024).toFixed(1)} KiB gzip across ${files.length} chunk(s).`);
// Keep the mobile runtime within the measured production envelope. The KORA
// vehicle controller and 900-record traffic roster add a small bounded allowance.
console.log('Budgets: initial entry <= 60 KiB raw / 20 KiB gzip; largest chunk <= 1,770 KiB raw / 492 KiB gzip; total <= 1,910 KiB raw / 544 KiB gzip (expanded map, seven-district NPC/traffic, KORA thruster vehicle and Ara traversal allowance).');
assert.ok(entryRaw > 0, 'Could not identify the initial JavaScript entry chunk');
assert.ok(entryRaw <= 60*1024, `Initial entry exceeds 60 KiB (${entryRaw} bytes)`);
assert.ok(entryGzip <= 20*1024, `Initial entry exceeds 20 KiB gzip (${entryGzip} bytes)`);
assert.ok(largestRaw <= 1770*1024, `Largest JavaScript chunk exceeds 1,770 KiB (${largestRaw} bytes)`);
assert.ok(largestGzip <= 492*1024, `Largest JavaScript chunk exceeds 492 KiB gzip (${largestGzip} bytes)`);
assert.ok(raw <= 1910*1024, `Total raw JavaScript exceeds 1,910 KiB (${raw} bytes)`);
assert.ok(compressed <= 544*1024, `Total gzip JavaScript exceeds 544 KiB (${compressed} bytes)`);
