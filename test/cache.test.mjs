import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cacheKey, createCache, resolveCacheDirectory } from '../src/cache.mjs';
import { optimizeOutput } from '../src/optimize.mjs';
import { DEFAULT_CONFIG, validateConfig } from '../src/config.mjs';

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-cache-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function site(root) {
  const out = path.join(root, 'dist');
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, 'index.html'), '<h1>x</h1>');
  await writeFile(
    path.join(out, 'app.js'),
    'function  a ( ) {  return 1 }\nwindow.a = a;',
  );
  await writeFile(path.join(out, 'app.css'), 'body  {  margin : 0px  }');
  return out;
}

function optimization(overrides = {}) {
  const config = structuredClone(DEFAULT_CONFIG);
  config.optimization.assets = { minifyCss: true, minifyJs: true };
  config.optimization.cache = {
    enabled: true,
    dir: 'node_modules/.cache/ds',
    ...overrides,
  };
  return validateConfig(config).optimization;
}

test('cacheKey depends on every part and on the bytes', () => {
  assert.equal(
    cacheKey('a', Buffer.from('x')),
    cacheKey('a', Buffer.from('x')),
  );
  assert.notEqual(
    cacheKey('a', Buffer.from('x')),
    cacheKey('a', Buffer.from('y')),
  );
  assert.notEqual(cacheKey('a', 'b'), cacheKey('ab', ''));
});

test('the cache directory must stay inside the project', () => {
  assert.throws(
    () => resolveCacheDirectory('/tmp/p', '..'),
    /inside the project/,
  );
  assert.throws(
    () => resolveCacheDirectory('/tmp/p', '.'),
    /inside the project/,
  );
  assert.equal(
    resolveCacheDirectory('/tmp/p', 'c/d'),
    path.resolve('/tmp/p/c/d'),
  );
});

test('a disabled cache never hits and never writes', async (t) => {
  const root = await project(t);
  const cache = createCache({ enabled: false }, { projectRoot: root });
  assert.equal(await cache.get('k'), null);
  await cache.set('k', 'v');
  assert.equal(cache.stats.enabled, false);
  assert.deepEqual(await readdir(root), []);
});

test('second run reuses cached results and produces identical files', async (t) => {
  const root = await project(t);
  const out = await site(root);
  const options = optimization();
  const first = await optimizeOutput(out, options, { projectRoot: root });
  assert.equal(first.cache.enabled, true);
  assert.equal(first.cache.hits, 0);
  assert.ok(first.cache.misses > 0);
  const before = {
    js: await readFile(path.join(out, 'app.js'), 'utf8'),
    br: await readFile(path.join(out, 'app.js.br')),
  };

  const out2 = path.join(root, 'dist2');
  await mkdir(out2);
  await writeFile(path.join(out2, 'index.html'), '<h1>x</h1>');
  await writeFile(
    path.join(out2, 'app.js'),
    'function  a ( ) {  return 1 }\nwindow.a = a;',
  );
  await writeFile(path.join(out2, 'app.css'), 'body  {  margin : 0px  }');
  const second = await optimizeOutput(out2, options, { projectRoot: root });
  assert.ok(second.cache.hits > 0);
  assert.equal(second.cache.misses, 0);
  assert.equal(await readFile(path.join(out2, 'app.js'), 'utf8'), before.js);
  assert.deepEqual(await readFile(path.join(out2, 'app.js.br')), before.br);
});

test('a changed file is a miss while unchanged files still hit', async (t) => {
  const root = await project(t);
  const out = await site(root);
  const options = optimization();
  await optimizeOutput(out, options, { projectRoot: root });

  const out2 = await site(await project(t).then(async (other) => other));
  await writeFile(path.join(out2, 'app.css'), 'p  {  color : red  }');
  const second = await optimizeOutput(out2, options, { projectRoot: root });
  assert.ok(second.cache.hits > 0);
  assert.ok(second.cache.misses > 0);
  assert.ok(
    (await readFile(path.join(out2, 'app.css'), 'utf8')).includes('color:red'),
  );
});

test('the cache settings are validated and default to off', () => {
  const config = structuredClone(DEFAULT_CONFIG);
  assert.deepEqual(validateConfig(config).optimization.cache, {
    enabled: false,
    dir: 'node_modules/.cache/ds',
  });
  config.optimization.cache = { enabled: 'yes' };
  assert.throws(() => validateConfig(config), /enabled must be a boolean/);
  config.optimization.cache = { dir: '../outside' };
  assert.throws(
    () => validateConfig(config),
    /relative folder inside the project/,
  );
  config.optimization.cache = { dir: '/abs' };
  assert.throws(
    () => validateConfig(config),
    /relative folder inside the project/,
  );
});
