import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { normalizeBasePath, verify } from '../src/api.mjs';

async function site(t, html) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-base-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, '_astro'), { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html);
  await writeFile(path.join(dir, '_astro', 'app.css'), 'body{}');
  return dir;
}

test('normalizeBasePath accepts common spellings', () => {
  assert.equal(normalizeBasePath(undefined), '');
  assert.equal(normalizeBasePath('/'), '');
  assert.equal(normalizeBasePath('docs/'), '/docs');
  assert.equal(normalizeBasePath('/docs'), '/docs');
  assert.throws(() => normalizeBasePath('/a/../b'), /must not contain/);
});

test('verify with a base path resolves prefixed URLs and rejects links outside it', async (t) => {
  const dir = await site(
    t,
    '<link rel="stylesheet" href="/docs/_astro/app.css"><a href="/other/">x</a>',
  );
  const report = await verify(dir, { basePath: '/docs' });
  assert.equal(report.valid, false);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0].reason, /outside base path \/docs/);
});

test('verify with a base path fails when the prefixed file is missing', async (t) => {
  const dir = await site(
    t,
    '<link rel="stylesheet" href="/docs/_astro/missing.css">',
  );
  const report = await verify(dir, { basePath: '/docs' });
  assert.equal(report.errors[0].reason, 'missing local resource');
});

test('verify without a base path still checks root-relative links', async (t) => {
  const dir = await site(t, '<link rel="stylesheet" href="/_astro/app.css">');
  assert.equal((await verify(dir)).valid, true);
});
