import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_CONFIG,
  loadConfig,
  resolveOutputDirectory,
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
