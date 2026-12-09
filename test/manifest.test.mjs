import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  rm,
  unlink,
  writeFile,
  readFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  checkManifest,
  writeManifest,
  MANIFEST_NAME,
} from '../src/manifest.mjs';
import { verify } from '../src/api.mjs';

async function output(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-manifest-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, '_astro'), { recursive: true });
  await writeFile(path.join(dir, 'index.html'), '<h1>x</h1>');
  await writeFile(path.join(dir, '_astro', 'app.css'), 'body{}');
  return dir;
}

test('manifest lists every file with sha256 and size, sorted, and excludes itself', async (t) => {
  const dir = await output(t);
  await writeManifest(dir);
  await writeManifest(dir);
  const manifest = JSON.parse(
    await readFile(path.join(dir, MANIFEST_NAME), 'utf8'),
  );
  assert.equal(manifest.schemaVersion, 1);
  assert.deepEqual(Object.keys(manifest.files), [
    '_astro/app.css',
    'index.html',
  ]);
  assert.equal(manifest.files['index.html'].bytes, 10);
  assert.match(manifest.files['index.html'].sha256, /^[a-f0-9]{64}$/);
});

test('checkManifest reports changed, missing and unlisted files', async (t) => {
  const dir = await output(t);
  await writeManifest(dir);
  assert.equal((await checkManifest(dir)).valid, true);

  await writeFile(path.join(dir, 'index.html'), '<h1>changed</h1>');
  await unlink(path.join(dir, '_astro', 'app.css'));
  await writeFile(path.join(dir, 'extra.txt'), 'new');
  const result = await checkManifest(dir);
  assert.equal(result.valid, false);
  assert.deepEqual(result.changed, ['index.html']);
  assert.deepEqual(result.missing, ['_astro/app.css']);
  assert.deepEqual(result.unlisted, ['extra.txt']);
});

test('checkManifest says so when the manifest is absent', async (t) => {
  const dir = await output(t);
  const result = await checkManifest(dir);
  assert.equal(result.valid, false);
  assert.equal(result.manifestMissing, true);
});

test('verify with hashes folds manifest problems into the result', async (t) => {
  const dir = await output(t);
  await writeManifest(dir);
  assert.equal((await verify(dir, { hashes: true })).valid, true);
  await writeFile(path.join(dir, 'index.html'), '<h1>tampered</h1>');
  const report = await verify(dir, { hashes: true });
  assert.equal(report.valid, false);
  assert.deepEqual(report.hashes.changed, ['index.html']);
});

test('optimization.manifest false skips the manifest file', async (t) => {
  const { optimizeOutput } = await import('../src/optimize.mjs');
  const { DEFAULT_CONFIG, validateConfig } = await import('../src/config.mjs');
  const dir = await output(t);
  const config = structuredClone(DEFAULT_CONFIG);
  assert.equal(validateConfig(config).optimization.manifest, true);
  config.optimization.manifest = false;
  const result = await optimizeOutput(dir, validateConfig(config).optimization);
  assert.equal(result.manifestFiles, 0);
  const missing = await checkManifest(dir);
  assert.equal(missing.manifestMissing, true);
  config.optimization.manifest = 'yes';
  assert.throws(() => validateConfig(config), /manifest must be a boolean/);
});
