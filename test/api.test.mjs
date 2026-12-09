import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, verify } from '../src/api.mjs';

test('defineConfig resolves defaults and verify checks static route/resource links', async (t) => {
  const config = defineConfig({
    schemaVersion: 1,
    mode: 'astro-ssg',
    generator: { outputDir: 'dist' },
  });
  assert.equal(config.optimization.compression.brotli, true);

  const output = await mkdtemp(path.join(os.tmpdir(), 'ds-verify-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await mkdir(path.join(output, 'about'));
  await writeFile(
    path.join(output, 'index.html'),
    '<a href="/about/">About</a>',
  );
  await writeFile(path.join(output, 'about/index.html'), '<h1>About</h1>');
  const valid = await verify(output);
  assert.equal(valid.valid, true);
  await writeFile(path.join(output, 'index.html'), '<img src="/missing.svg">');
  const invalid = await verify(output);
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors[0].reason, 'missing local resource');
});
