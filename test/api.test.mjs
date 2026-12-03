import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as ds from '@ai.all/ds';

test('package root exposes the programmatic API', () => {
  for (const name of [
    'DEFAULT_CONFIG',
    'loadConfig',
    'validateConfig',
    'resolveOutputDirectory',
    'runGenerator',
    'optimizeOutput',
    'analyzeOutput',
    'formatReport',
    'applyProductionDefaults',
  ]) {
    assert.ok(name in ds, `missing export ${name}`);
  }
});

test('programmatic optimizeOutput minifies HTML and writes sidecars', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-api-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const out = path.join(root, 'public');
  await mkdir(out);
  await writeFile(
    path.join(out, 'index.html'),
    '<!doctype html>\n<html>\n  <body>\n    <p>Hello</p>\n  </body>\n</html>\n',
  );

  const config = ds.validateConfig({
    ...ds.DEFAULT_CONFIG,
    optimization: {
      ...ds.DEFAULT_CONFIG.optimization,
      html: { minify: true },
    },
  });
  const dir = await ds.resolveOutputDirectory(root, 'public');
  const result = await ds.optimizeOutput(dir, config.optimization);

  assert.equal(result.htmlFiles, 1);
  assert.equal(result.changedHtmlFiles, 1);
  assert.equal(result.gzipFiles, 1);
  assert.equal(result.brotliFiles, 1);
  assert.ok(
    !(await readFile(path.join(out, 'index.html'), 'utf8')).includes('\n    '),
  );
});
