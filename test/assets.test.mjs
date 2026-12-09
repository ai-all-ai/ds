import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { minifyAssets, optimizeOutput } from '../src/optimize.mjs';
import { validateConfig, DEFAULT_CONFIG } from '../src/config.mjs';

async function site(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-assets-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'css'), { recursive: true });
  await writeFile(
    path.join(root, 'css', 'site.css'),
    `/* banner comment */\n.card  {\n  color: #ffffff;\n  margin: 0px;\n}\n\n.btn {\n  padding: 1rem 1rem;\n}\n`,
  );
  await writeFile(
    path.join(root, 'app.js'),
    `// comment\nfunction greet(name) {\n  const message = "hi " + name;\n  return message;\n}\nwindow.greet = greet;\nif (true) { window.ready = true; }\n`,
  );
  await writeFile(path.join(root, 'vendor.min.js'), 'var a=1;');
  return root;
}

test('minifyAssets shrinks CSS and JS and keeps JS globals working', async (t) => {
  const root = await site(t);
  const result = await minifyAssets(root, { minifyCss: true, minifyJs: true });
  assert.equal(result.css.files, 1);
  assert.equal(result.js.files, 1);
  const css = await readFile(path.join(root, 'css', 'site.css'), 'utf8');
  assert.ok(!css.includes('banner comment'));
  assert.ok(css.length < 80);
  const js = await readFile(path.join(root, 'app.js'), 'utf8');
  assert.ok(!js.includes('// comment'));
  assert.ok(js.includes('window.greet'));
  assert.ok(js.includes('window.ready'));
  const sandbox = {};
  new Function('window', js)(sandbox);
  assert.equal(typeof sandbox.greet, 'function');
  assert.equal(sandbox.greet('ds'), 'hi ds');
  assert.equal(sandbox.ready, true);
  assert.equal(
    await readFile(path.join(root, 'vendor.min.js'), 'utf8'),
    'var a=1;',
  );
});

test('minifyAssets does nothing when both switches are off', async (t) => {
  const root = await site(t);
  const before = await readFile(path.join(root, 'app.js'), 'utf8');
  const result = await minifyAssets(root, {
    minifyCss: false,
    minifyJs: false,
  });
  assert.equal(result.css.files + result.js.files, 0);
  assert.equal(await readFile(path.join(root, 'app.js'), 'utf8'), before);
});

test('optimizeOutput reports asset savings', async (t) => {
  const root = await site(t);
  await writeFile(
    path.join(root, 'index.html'),
    '<!doctype html><html><head><link rel="stylesheet" href="css/site.css"></head><body>x</body></html>',
  );
  const result = await optimizeOutput(root, {
    ...DEFAULT_CONFIG.optimization,
    assets: { minifyCss: true, minifyJs: true },
  });
  assert.equal(result.assets.css.files, 1);
  assert.ok(result.assets.css.savedBytes > 0);
});

test('config accepts assets switches and rejects unknown keys', () => {
  const base = {
    schemaVersion: 1,
    generator: { command: ['npm', 'run', 'g'], outputDir: 'dist' },
  };
  const withAssets = (assets) => ({
    ...base,
    optimization: { ...DEFAULT_CONFIG.optimization, assets },
  });
  const ok = validateConfig(withAssets({ minifyJs: true }));
  assert.equal(ok.optimization.assets.minifyJs, true);
  assert.equal(ok.optimization.assets.minifyCss, false);
  assert.deepEqual(validateConfig(withAssets({})).optimization.assets, {
    minifyCss: false,
    minifyJs: false,
    shortenModuleNames: false,
  });
  assert.throws(
    () => validateConfig(withAssets({ minifyHtml: true })),
    /Unknown optimization.assets option/,
  );
  assert.throws(
    () => validateConfig(withAssets({ minifyCss: 'yes' })),
    /must be a boolean/,
  );
});

test('minifyAssets leaves files that reference a source map unchanged', async (t) => {
  const root = await site(t);
  const mapped =
    '// comment\nvar value = 1;\n//# sourceMappingURL=mapped.js.map\n';
  await writeFile(path.join(root, 'mapped.js'), mapped);
  await minifyAssets(root, { minifyCss: true, minifyJs: true });
  assert.equal(await readFile(path.join(root, 'mapped.js'), 'utf8'), mapped);
});
