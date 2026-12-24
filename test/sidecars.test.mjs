import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  brotliCompressSync,
  brotliDecompressSync,
  gunzipSync,
  gzipSync,
} from 'node:zlib';
import { DEFAULT_CONFIG } from '../src/config.mjs';
import { mapLimit } from '../src/files.mjs';
import { optimizeOutput } from '../src/optimize.mjs';
import { analyzeOutput } from '../src/report.mjs';

async function folder(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-sidecars-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('sidecars written by the framework follow a minified file when compression is off', async (t) => {
  const dir = await folder(t);
  const css = path.join(dir, 'a.css');
  const source = 'body {\n  color: red;\n}\n'.repeat(20);
  await writeFile(css, source);
  await writeFile(`${css}.gz`, gzipSync(source));
  await writeFile(`${css}.br`, brotliCompressSync(source));
  await writeFile(path.join(dir, 'b.css'), 'a{color:red}');
  const optimization = structuredClone(DEFAULT_CONFIG.optimization);
  optimization.compression = { gzip: false, brotli: false };
  optimization.assets.minifyCss = true;

  const result = await optimizeOutput(dir, optimization);
  const minified = await readFile(css);
  assert.notEqual(minified.toString(), source);
  assert.deepEqual(gunzipSync(await readFile(`${css}.gz`)), minified);
  assert.deepEqual(brotliDecompressSync(await readFile(`${css}.br`)), minified);
  assert.equal(result.addedOrUpdatedSidecars, 2);
  await assert.rejects(access(path.join(dir, 'b.css.gz')));

  const again = await optimizeOutput(dir, optimization);
  assert.equal(again.addedOrUpdatedSidecars, 0);
});

test('the build report equals a separate analysis of the output', async (t) => {
  const dir = await folder(t);
  for (let index = 0; index < 12; index += 1)
    await writeFile(
      path.join(dir, `f${index}.js`),
      `export const value = ${index};\n`.repeat(index + 1),
    );
  const { report } = await optimizeOutput(dir, {
    ...structuredClone(DEFAULT_CONFIG.optimization),
    manifest: false,
  });
  assert.deepEqual(report, await analyzeOutput(dir));
});

test('mapLimit keeps the order and the limit', async () => {
  let running = 0;
  let peak = 0;
  const result = await mapLimit([5, 1, 3, 2], 2, async (value) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, value));
    running -= 1;
    return value * 2;
  });
  assert.deepEqual(result, [10, 2, 6, 4]);
  assert.equal(peak, 2);
});
