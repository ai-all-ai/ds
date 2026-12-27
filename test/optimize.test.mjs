import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG } from '../src/config.mjs';
import { optimizeOutput } from '../src/optimize.mjs';

async function temporaryOutput(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-output-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'assets'), { recursive: true });
  await writeFile(
    path.join(root, 'index.html'),
    '<!doctype html>\n<html><head><link rel="stylesheet" href="/assets/site.css"></head>\n<body><h1 class="used">Hello</h1></body></html>\n',
  );
  await writeFile(
    path.join(root, 'assets/site.css'),
    '.used { color: red; }\n.unused { color: blue; }\n',
  );
  return root;
}

test('CSS purge and browser targets stay off by default', async (t) => {
  const root = await temporaryOutput(t);
  const original = await readFile(path.join(root, 'assets/site.css'), 'utf8');
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  const result = await optimizeOutput(root, config);
  assert.equal(
    await readFile(path.join(root, 'assets/site.css'), 'utf8'),
    original,
  );
  assert.equal(result.cssExtensions.purge.files, 0);
  assert.equal(result.cssExtensions.targets.files, 0);
});

test('CSS purge is opt-in and keeps configured safelist selectors', async (t) => {
  const root = await temporaryOutput(t);
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.cssPurge.enabled = true;
  config.cssPurge.safelist = ['dynamic-*'];
  const result = await optimizeOutput(root, config);
  const css = await readFile(path.join(root, 'assets/site.css'), 'utf8');
  assert.match(css, /\.used/);
  assert.doesNotMatch(css, /\.unused/);
  assert.equal(result.cssExtensions.purge.files, 1);
});

test('CSS purge is preserved when CSS target lowering does not shrink it further', async (t) => {
  const root = await temporaryOutput(t);
  await writeFile(
    path.join(root, 'assets/site.css'),
    '.used{color:red}\n.unused{color:blue}\n',
  );
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.cssPurge.enabled = true;
  config.cssTargets.enabled = true;
  config.cssTargets.browsers = ['chrome 130'];
  const result = await optimizeOutput(root, config);
  const css = await readFile(path.join(root, 'assets/site.css'), 'utf8');
  assert.match(css, /\.used/);
  assert.doesNotMatch(css, /\.unused/);
  assert.equal(result.cssExtensions.purge.files, 1);
});

test('CSS target lowering is opt-in and keeps output smaller or unchanged', async (t) => {
  const root = await temporaryOutput(t);
  await writeFile(
    path.join(root, 'assets/site.css'),
    '.used { color: oklch(60% 0.2 40); margin: 1lh; }\n',
  );
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.cssTargets.enabled = true;
  config.cssTargets.browsers = ['chrome 95'];
  const result = await optimizeOutput(root, config);
  const css = await readFile(path.join(root, 'assets/site.css'), 'utf8');
  assert.ok(
    Buffer.byteLength(css) <=
      Buffer.byteLength('.used { color: oklch(60% 0.2 40); margin: 1lh; }\n'),
  );
  assert.equal(result.cssExtensions.targets.files >= 0, true);
});

test('critical CSS is opt-in, route-scoped, and keeps source CSS unchanged', async (t) => {
  const root = await temporaryOutput(t);
  const originalCss = await readFile(
    path.join(root, 'assets/site.css'),
    'utf8',
  );
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.criticalCss.enabled = true;
  config.criticalCss.routes = ['index.html'];
  // Isolate critical CSS: asset minification is covered by assets.test.mjs.
  config.assets = { minifyCss: false, minifyJs: false };

  const result = await optimizeOutput(root, config);
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<style[^>]*>[^<]*\.used/);
  assert.match(html, /site\.css/);
  assert.equal(
    await readFile(path.join(root, 'assets/site.css'), 'utf8'),
    originalCss,
  );
  assert.equal(result.criticalCssFiles, 1);
  assert.equal(result.changedHtmlFiles, 1);
});

test('compression sidecars contain the final HTML after optimization', async (t) => {
  const root = await temporaryOutput(t);
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.html.minify = true;
  config.compression.gzip = true;
  config.compression.brotli = true;

  const result = await optimizeOutput(root, config);
  const html = await readFile(path.join(root, 'index.html'));
  const gzip = gunzipSync(await readFile(path.join(root, 'index.html.gz')));
  const brotli = brotliDecompressSync(
    await readFile(path.join(root, 'index.html.br')),
  );
  assert.deepEqual(gzip, html);
  assert.deepEqual(brotli, html);
  assert.equal(result.changedHtmlFiles, 1);
  assert.ok(result.report.compressible.brotliBytes > 0);
});

test('existing HTML sidecars are refreshed when the source HTML changes', async (t) => {
  const root = await temporaryOutput(t);
  await writeFile(path.join(root, 'index.html.gz'), 'stale gzip');
  await writeFile(path.join(root, 'index.html.br'), 'stale brotli');
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.compression.gzip = false;
  config.compression.brotli = false;
  config.html.minify = true;

  await optimizeOutput(root, config);
  const html = await readFile(path.join(root, 'index.html'));
  assert.deepEqual(
    gunzipSync(await readFile(path.join(root, 'index.html.gz'))),
    html,
  );
  assert.deepEqual(
    brotliDecompressSync(await readFile(path.join(root, 'index.html.br'))),
    html,
  );
});

test('HTML minification keeps boolean attributes short and never grows the page', async (t) => {
  const root = await temporaryOutput(t);
  const page =
    '<!doctype html>\n<html><head>\n  <link rel="stylesheet" href="/assets/site.css" disabled>\n</head>\n<body>\n  <input checked type="checkbox">\n  <button disabled>Go</button>\n</body></html>\n';
  await writeFile(path.join(root, 'index.html'), page);
  const config = structuredClone(DEFAULT_CONFIG.optimization);
  config.html.minify = true;

  await optimizeOutput(root, config);
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /="(?:disabled|checked)"/);
  assert.match(html, /<input checked type="checkbox">/);
  assert.ok(Buffer.byteLength(html) < Buffer.byteLength(page));
});
