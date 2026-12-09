import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build } from '../src/api.mjs';
import { DEFAULT_CONFIG, validateConfig } from '../src/config.mjs';

async function crawlProject(t, pages) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-crawl-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(
    path.join(root, 'ds.ssr.mjs'),
    `const pages = ${JSON.stringify(pages)};
export const routes = ['/'];
export function render(route) {
  const page = pages[route.replace(/\\/$/, '') || '/'];
  if (page === undefined) throw new Error('unknown route ' + route);
  return '<!doctype html><html><head><title>t</title></head><body>' + page + '</body></html>';
}
`,
  );
  return root;
}

const CRAWL_PAGES = {
  '/': '<h1>Home</h1><a href="/about">About</a> <a href="/about/">Again</a> <a href="https://example.com/x">Ext</a> <a href="//cdn.example.com/y">Proto</a> <a href="/file.pdf">PDF</a> <a href="#top">Top</a> <a href="/missing">Missing</a>',
  '/about': '<h1>About</h1><a href="/team?tab=1#x">Team</a>',
  '/team': '<h1>Team</h1><a href="/">Home</a>',
};

test('crawl follows internal links, skips external and asset links and reports failures', async (t) => {
  const root = await crawlProject(t, CRAWL_PAGES);
  const config = {
    ...structuredClone(DEFAULT_CONFIG),
    mode: 'vue-ssg',
    vueSsg: { entry: 'ds.ssr.mjs', crawl: { enabled: true, maxPages: 100 } },
  };
  config.generator.outputDir = 'dist';
  const result = await build(root, config);
  assert.deepEqual(result.routes, ['/', '/about', '/team']);
  assert.deepEqual(result.crawl.discovered, ['/about', '/team']);
  assert.equal(result.crawl.skipped.length, 1);
  assert.equal(result.crawl.skipped[0].route, '/missing');
  assert.ok(
    await readFile(path.join(root, 'dist', 'team', 'index.html'), 'utf8'),
  );
});

test('crawl respects maxPages and stays off by default', async (t) => {
  const root = await crawlProject(t, CRAWL_PAGES);
  const base = {
    ...structuredClone(DEFAULT_CONFIG),
    mode: 'vue-ssg',
  };
  base.generator.outputDir = 'dist';
  const off = await build(root, { ...base, vueSsg: { entry: 'ds.ssr.mjs' } });
  assert.deepEqual(off.routes, ['/']);
  assert.equal(off.crawl.enabled, false);

  const limited = await build(root, {
    ...base,
    vueSsg: { entry: 'ds.ssr.mjs', crawl: { enabled: true, maxPages: 2 } },
  });
  assert.deepEqual(limited.routes, ['/', '/about']);
  assert.ok(
    limited.crawl.skipped.some((item) => /page limit of 2/.test(item.reason)),
  );
});

test('crawl settings are validated', () => {
  const bad = (crawl) =>
    validateConfig({
      ...structuredClone(DEFAULT_CONFIG),
      mode: 'vue-ssg',
      vueSsg: { entry: 'ds.ssr.mjs', crawl },
    });
  assert.throws(() => bad({ enabled: 'yes' }), /enabled must be a boolean/);
  assert.throws(() => bad({ maxPages: 0 }), /maxPages must be an integer/);
  assert.throws(() => bad({ extra: 1 }), /extra/);
});
