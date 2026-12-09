import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { optimizeOutput } from '../src/optimize.mjs';
import { validateConfig, DEFAULT_CONFIG } from '../src/config.mjs';

async function site(t, jsBytes) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-budget-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // Pseudo-random text so gzip cannot shrink it to nothing.
  let seed = 7;
  const chunk = Array.from({ length: jsBytes }, () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return String.fromCharCode(97 + (seed % 26));
  }).join('');
  await writeFile(
    path.join(root, 'index.html'),
    '<!doctype html><html><body>x</body></html>',
  );
  await writeFile(path.join(root, 'app.js'), `var data="${chunk}";`);
  return root;
}

const base = () => ({
  ...structuredClone(DEFAULT_CONFIG.optimization),
  compression: { gzip: false, brotli: false },
  assets: { minifyCss: false, minifyJs: false },
});

test('a JavaScript budget that is exceeded fails the build', async (t) => {
  const root = await site(t, 60000);
  const config = {
    ...base(),
    budgets: { javascriptGzipKb: 1, cssGzipKb: null },
  };
  await assert.rejects(
    optimizeOutput(root, config),
    /javascript gzip .* exceeds budget 1 KiB/,
  );
});

test('a budget that is met passes and reports nothing extra', async (t) => {
  const root = await site(t, 2000);
  const config = {
    ...base(),
    budgets: { javascriptGzipKb: 100, cssGzipKb: 100 },
  };
  const result = await optimizeOutput(root, config);
  assert.equal(result.htmlFiles, 1);
});

test('null budgets are off and config rejects invalid values', async (t) => {
  const root = await site(t, 60000);
  await optimizeOutput(root, {
    ...base(),
    budgets: { javascriptGzipKb: null, cssGzipKb: null },
  });
  const cfg = (budgets) => ({
    schemaVersion: 1,
    generator: { command: ['npm', 'run', 'g'], outputDir: 'dist' },
    optimization: { ...DEFAULT_CONFIG.optimization, budgets },
  });
  assert.equal(
    validateConfig(cfg({ javascriptGzipKb: 250 })).optimization.budgets
      .javascriptGzipKb,
    250,
  );
  assert.throws(
    () => validateConfig(cfg({ javascriptGzipKb: 0 })),
    /positive number or null/,
  );
  assert.throws(
    () => validateConfig(cfg({ cssKb: 10 })),
    /Unknown optimization.budgets option/,
  );
});
