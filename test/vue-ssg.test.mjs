import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
  access,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildVueSsg } from '../src/adapters/vue-ssg.mjs';

const OPTIMIZATION = {
  html: { minify: false },
  criticalCss: { enabled: false, routes: [], allowRules: [], preload: 'body' },
  compression: { gzip: false, brotli: false },
};

async function project(t, entrySource) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-vue-ssg-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  if (entrySource !== undefined) {
    await writeFile(path.join(root, 'ds.ssr.mjs'), entrySource);
  }
  return root;
}

const GOOD_ENTRY = `
export const routes = ['/', '/about/', '/docs/intro', '/404'];
const pages = {
  '/': 'Home page text',
  '/about/': 'About page text',
  '/docs/intro': 'Intro text',
  '/404': 'Not found text',
};
export function render(path) {
  return '<!doctype html><html><head><title>t</title></head><body><main>' + pages[path] + '</main></body></html>';
}
`;

test('vue-ssg writes one static HTML file per route, including nested and 404', async (t) => {
  const root = await project(t, GOOD_ENTRY);
  const result = await buildVueSsg(root, 'dist', OPTIMIZATION, {
    entry: 'ds.ssr.mjs',
  });
  assert.deepEqual(result.routes, ['/', '/about/', '/docs/intro', '/404']);
  const out = path.join(root, 'dist');
  assert.match(
    await readFile(path.join(out, 'index.html'), 'utf8'),
    /Home page text/,
  );
  assert.match(
    await readFile(path.join(out, 'about', 'index.html'), 'utf8'),
    /About page text/,
  );
  assert.match(
    await readFile(path.join(out, 'docs', 'intro', 'index.html'), 'utf8'),
    /Intro text/,
  );
  assert.match(
    await readFile(path.join(out, '404.html'), 'utf8'),
    /Not found text/,
  );
});

test('vue-ssg refuses an SPA client shell instead of calling it prerendered', async (t) => {
  const root = await project(
    t,
    `export const routes = ['/'];
     export function render() { return '<!doctype html><html><body><div id="app"></div></body></html>'; }`,
  );
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /empty client shell/,
  );
});

test('vue-ssg rejects a route without visible content', async (t) => {
  const root = await project(
    t,
    `export const routes = ['/'];
     export function render() { return '<!doctype html><html><body><script>x()</script></body></html>'; }`,
  );
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /no visible content/,
  );
});

test('vue-ssg rejects relative or traversal routes', async (t) => {
  const root = await project(
    t,
    `export const routes = ['../secret'];
     export function render() { return '<html></html>'; }`,
  );
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /absolute path/,
  );
});

test('vue-ssg names the missing entry and keeps the previous output', async (t) => {
  const root = await project(t);
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /vue-ssg entry not found: ds.ssr.mjs/,
  );
});

test('vue-ssg keeps previous output when a render fails', async (t) => {
  const root = await project(t, GOOD_ENTRY);
  await buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' });
  await writeFile(
    path.join(root, 'ds.ssr.mjs'),
    `export const routes = ['/', '/broken'];
     export function render(p) { if (p === '/broken') throw new Error('boom'); return '<html><body>ok</body></html>'; }`,
  );
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /boom/,
  );
  assert.match(
    await readFile(path.join(root, 'dist', 'index.html'), 'utf8'),
    /Home page text/,
  );
});

test('vue-ssg does not count the title as page content', async (t) => {
  const root = await project(
    t,
    `export const routes = ['/'];
     export function render() { return '<!doctype html><html><head><title>Only a title</title></head><body><div id="app"><div></div></div></body></html>'; }`,
  );
  await assert.rejects(
    buildVueSsg(root, 'dist', OPTIMIZATION, { entry: 'ds.ssr.mjs' }),
    /no visible content/,
  );
});
