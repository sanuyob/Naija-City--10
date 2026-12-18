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
// Keep the mobile runtime within the measured production envelope while leaving room for minor code changes.
console.log('Budgets: initial entry <= 60 KiB raw / 20 KiB gzip; largest chunk <= 1,770 KiB raw / 490 KiB gzip; total <= 1,910 KiB raw / 542 KiB gzip (expanded map, streamed 50-per-type traffic fleet, KORA vehicle controls and Ara traversal allowance; includes the free-running, street-fighting and HUD chunk).');
assert.ok(entryRaw > 0, 'Could not identify the initial JavaScript entry chunk');
assert.ok(entryRaw <= 60*1024, `Initial entry exceeds 60 KiB (${entryRaw} bytes)`);
assert.ok(entryGzip <= 20*1024, `Initial entry exceeds 20 KiB gzip (${entryGzip} bytes)`);
assert.ok(largestRaw <= 1770*1024, `Largest JavaScript chunk exceeds 1,770 KiB (${largestRaw} bytes)`);
assert.ok(largestGzip <= 490*1024, `Largest JavaScript chunk exceeds 490 KiB gzip (${largestGzip} bytes)`);
assert.ok(raw <= 1910*1024, `Total raw JavaScript exceeds 1,910 KiB (${raw} bytes)`);
assert.ok(compressed <= 542*1024, `Total gzip JavaScript exceeds 540 KiB (${compressed} bytes)`);
