import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_CONFIG,
  loadConfig,
  resolveOutputDirectory,
  resolvePlannedOutputDirectory,
} from '../src/config.mjs';

async function temporaryProject(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('configuration fills safe defaults and keeps critical CSS disabled', async (t) => {
  const root = await temporaryProject(t);
  await writeFile(
    path.join(root, 'ds.config.json'),
    JSON.stringify({
      schemaVersion: 1,
      generator: { command: ['node', 'build.mjs'] },
    }),
  );

  const config = await loadConfig(root);
  assert.deepEqual(config.generator, {
    command: ['node', 'build.mjs'],
    outputDir: DEFAULT_CONFIG.generator.outputDir,
  });
  assert.equal(config.optimization.criticalCss.enabled, false);
  assert.equal(config.optimization.html.minify, false);
  assert.deepEqual(config.mangle, DEFAULT_CONFIG.mangle);
});

test('output planning refuses symlinks even when their target is inside the project', async (t) => {
  const root = await temporaryProject(t);
  await mkdir(path.join(root, 'real-dist'));
  await symlink(path.join(root, 'real-dist'), path.join(root, 'linked-dist'));
  await assert.rejects(
    resolvePlannedOutputDirectory(root, 'linked-dist'),
    /symbolic links/,
  );
  await assert.rejects(
    resolveOutputDirectory(root, 'linked-dist'),
    /symbolic links/,
  );
});

test('CSS purge and target extensions stay off and validate explicit enablement', async (t) => {
  const root = await temporaryProject(t);
  const config = structuredClone(DEFAULT_CONFIG);
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));
  const loaded = await loadConfig(root);
  assert.equal(loaded.optimization.cssPurge.enabled, false);
  assert.equal(loaded.optimization.cssTargets.enabled, false);

  config.optimization.cssPurge.enabled = true;
  config.optimization.cssPurge.safelist = ['dynamic-*'];
  config.optimization.cssTargets.enabled = true;
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));
  await assert.rejects(loadConfig(root), /browser query/);

  config.optimization.cssTargets.browsers = ['chrome 95'];
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));
  const explicit = await loadConfig(root);
  assert.equal(explicit.optimization.cssPurge.enabled, true);
  assert.equal(explicit.optimization.cssTargets.enabled, true);
});

test('mangle opt-in accepts private class prefixes and rejects unsafe dynamic modes', async (t) => {
  const root = await temporaryProject(t);
  const config = structuredClone(DEFAULT_CONFIG);
  config.mangle.mode = 'aggressive';
  config.mangle.classes = true;
  config.mangle.privatePrefixes = ['ds-private-'];
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));
  assert.deepEqual((await loadConfig(root)).mangle.privatePrefixes, [
    'ds-private-',
  ]);
  config.mangle.dynamic = 'rewrite-anyway';
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));
  await assert.rejects(loadConfig(root), /preserve-and-report/);
});

test('configuration requires explicit routes when critical CSS is enabled', async (t) => {
  const root = await temporaryProject(t);
  const config = structuredClone(DEFAULT_CONFIG);
  config.optimization.criticalCss.enabled = true;
  await writeFile(path.join(root, 'ds.config.json'), JSON.stringify(config));

  await assert.rejects(loadConfig(root), /List at least one path/);
});

test('output directory resolution rejects project roots and paths outside the project', async (t) => {
  const root = await temporaryProject(t);
  await mkdir(path.join(root, 'dist'));

  await assert.rejects(
    resolveOutputDirectory(root, '.'),
    /child of the project directory/,
  );
  await assert.rejects(
    resolveOutputDirectory(root, '../outside'),
    /child of the project directory/,
  );
  assert.equal(
    await resolveOutputDirectory(root, 'dist'),
    path.join(await realpath(root), 'dist'),
  );
});

test('Astro mode is preserved and an unknown adapter fails configuration', async (t) => {
  const root = await temporaryProject(t);
  const file = path.join(root, 'ds.config.json');
  await writeFile(file, JSON.stringify({ mode: 'astro-ssg' }));
  assert.equal((await loadConfig(root)).mode, 'astro-ssg');
  await writeFile(file, JSON.stringify({ mode: 'nuxt-ssg' }));
  assert.equal((await loadConfig(root)).mode, 'nuxt-ssg');
  await writeFile(file, JSON.stringify({ mode: 'unavailable' }));
  await assert.rejects(loadConfig(root), /mode must be/);
});
