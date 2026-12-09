import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { mangleAstroClasses } from '../src/mangle/classes.mjs';

const config = {
  mode: 'aggressive',
  classes: true,
  privatePrefixes: ['ds-private-'],
  preserve: ['ds-private-public*'],
  dynamic: 'preserve-and-report',
};

async function fixture(t, script) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-mangle-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(
    path.join(root, 'index.html'),
    `<!doctype html><div class="ds-private-open ds-private-card ds-private-public-hook"></div><style>.ds-private-open:hover{color:red}.ds-private-card:is(.ds-private-open){color:blue}.ds-private-public-hook{display:block}.ds-private-global:global(.ds-private-stable){}</style>${script ? '<script src="/assets/app.js"></script>' : ''}`,
  );
  if (script) {
    await mkdir(path.join(root, 'assets'));
    await writeFile(path.join(root, 'assets/app.js'), script);
  }
  return root;
}

test('aggressive mangle rewrites only proven private inline CSS/HTML classes', async (t) => {
  const root = await fixture(t, "document.querySelector('.ds-private-card');");
  const result = await mangleAstroClasses(root, config);
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  assert.equal(Object.keys(result.renamed).length, 1);
  assert.match(html, /class="a ds-private-card ds-private-public-hook"/);
  assert.match(html, /\.ds-private-card:is\(\.a\)/);
  assert.match(html, /:global\(\.ds-private-stable\)/);
  assert.equal(
    result.protected['ds-private-card'],
    'referenced by page JavaScript',
  );
  assert.equal(result.protected['ds-private-public-hook'], 'preserve pattern');
  assert.match(html, /\.ds-private-global:global\(\.ds-private-stable\)/);
});

test('unresolved runtime class access preserves all candidates and reports why', async (t) => {
  const root = await fixture(t, 'document.querySelector(selector);');
  const result = await mangleAstroClasses(root, config);
  assert.equal(Object.keys(result.renamed).length, 0);
  assert.equal(result.dynamicClassAccess, true);
  assert.equal(
    result.protected['ds-private-open'],
    'unresolved dynamic class or selector access',
  );
});

test('audit mode reports the mapping without changing generated HTML', async (t) => {
  const root = await fixture(t);
  const before = await readFile(path.join(root, 'index.html'), 'utf8');
  const result = await mangleAstroClasses(root, { ...config, mode: 'audit' });
  assert.equal(Object.keys(result.renamed).length, 2);
  assert.equal(await readFile(path.join(root, 'index.html'), 'utf8'), before);
});

test('mapping is deterministic, collision-free and keeps replacement names compact', async (t) => {
  const first = await fixture(t);
  const second = await fixture(t);
  for (const root of [first, second]) {
    const file = path.join(root, 'index.html');
    const html = await readFile(file, 'utf8');
    await writeFile(
      file,
      html.replace('class="ds-private-open', 'class="a ds-private-open'),
    );
  }
  const firstReport = await mangleAstroClasses(first, {
    ...config,
    mode: 'audit',
  });
  const secondReport = await mangleAstroClasses(second, {
    ...config,
    mode: 'audit',
  });
  const names = Object.values(firstReport.renamed);
  assert.deepEqual(firstReport.renamed, secondReport.renamed);
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.includes('a'), false);
  assert.ok(names.every((name) => name.length <= 2));
});
