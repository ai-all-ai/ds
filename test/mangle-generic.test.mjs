import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, DSBuildError } from '../src/api.mjs';
import { DEFAULT_CONFIG } from '../src/config.mjs';

const MANGLE = {
  mode: 'aggressive',
  classes: true,
  privatePrefixes: ['ds-private-'],
  preserve: [],
  dynamic: 'preserve-and-report',
  externalCss: false,
  scriptedPages: 'protect',
};

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-mangle-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'site'));
  return root;
}

function config(mangle = {}, mode = 'static-html') {
  const base = structuredClone(DEFAULT_CONFIG);
  base.mode = mode;
  base.generator.outputDir = 'dist';
  base.staticHtml = { sourceDir: 'site' };
  base.mangle = { ...MANGLE, ...mangle };
  return base;
}

const INLINE_PAGE = `<!doctype html><html><head><style>.ds-private-card{color:red}.keep{color:blue}</style></head><body><div class="ds-private-card keep">x</div>SCRIPT</body></html>`;

async function page(root, extra = '', css) {
  await writeFile(
    path.join(root, 'site', 'index.html'),
    INLINE_PAGE.replace('SCRIPT', extra),
  );
  if (css) await writeFile(path.join(root, 'site', 'app.css'), css);
}

test('static-html: private classes with inline styles are renamed on pages without scripts', async (t) => {
  const root = await project(t);
  await page(root);
  const result = await build(root, config());
  const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8');
  assert.ok(!html.includes('ds-private-card'));
  assert.ok(html.includes('keep'));
  const [short] = Object.values(result.mangle.renamed);
  assert.ok(html.includes(`class="${short} keep"`));
  assert.ok(html.includes(`.${short}{color:red}`));
});

test('pages that load JavaScript keep their classes unless scriptedPages is analyze', async (t) => {
  const root = await project(t);
  await page(root, '<script>console.log("analytics")</script>');
  const protectedRun = await build(root, config());
  assert.deepEqual(protectedRun.mangle.renamed, {});
  assert.equal(
    protectedRun.mangle.protected['ds-private-card'],
    'present on a hydrated page',
  );

  const analyzed = await build(root, config({ scriptedPages: 'analyze' }));
  assert.equal(Object.keys(analyzed.mangle.renamed).length, 1);
});

test('with analyze, JavaScript that uses the class still protects it', async (t) => {
  const root = await project(t);
  await page(
    root,
    `<script>document.body.classList.add('ds-private-card')</script>`,
  );
  const result = await build(root, config({ scriptedPages: 'analyze' }));
  assert.deepEqual(result.mangle.renamed, {});
  assert.equal(
    result.mangle.protected['ds-private-card'],
    'referenced by page JavaScript',
  );
});

test('external CSS is protected by default and renamed with externalCss', async (t) => {
  const root = await project(t);
  const css = '.ds-private-box{margin:0}.other{padding:0}';
  await writeFile(
    path.join(root, 'site', 'index.html'),
    '<!doctype html><html><head><link rel="stylesheet" href="/app.css"></head><body><p class="ds-private-box other">x</p></body></html>',
  );
  await writeFile(path.join(root, 'site', 'app.css'), css);

  const off = await build(root, config());
  assert.deepEqual(off.mangle.renamed, {});
  assert.ok(
    (await readFile(path.join(root, 'dist', 'index.html'), 'utf8')).includes(
      'ds-private-box',
    ),
  );

  const on = await build(root, config({ externalCss: true }));
  const short = on.mangle.renamed['ds-private-box'];
  assert.ok(short);
  const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8');
  const outCss = await readFile(path.join(root, 'dist', 'app.css'), 'utf8');
  assert.ok(html.includes(`class="${short} other"`));
  assert.ok(outCss.includes(`.${short}`));
  assert.ok(!outCss.includes('ds-private-box'));
  assert.ok(outCss.includes('.other'));
  assert.equal(await readFile(path.join(root, 'site', 'app.css'), 'utf8'), css);
});

test('a stylesheet pinned by integrity is never rewritten', async (t) => {
  const root = await project(t);
  const css = '.ds-private-box{margin:0}';
  await writeFile(
    path.join(root, 'site', 'index.html'),
    '<!doctype html><html><head><link rel="stylesheet" href="/app.css" integrity="sha384-abc" crossorigin="anonymous"></head><body><p class="ds-private-box">x</p></body></html>',
  );
  await writeFile(path.join(root, 'site', 'app.css'), css);
  const result = await build(root, config({ externalCss: true }));
  assert.deepEqual(result.mangle.renamed, {});
  assert.match(result.mangle.protected['ds-private-box'], /integrity/);
  assert.equal(
    await readFile(path.join(root, 'dist', 'app.css'), 'utf8').then((c) =>
      c.includes('ds-private-box'),
    ),
    true,
  );
});

test('custom mode mangles the generator output and nuxt-build refuses mangling', async (t) => {
  const root = await project(t);
  const cfg = config({}, 'custom');
  cfg.generator.command = [
    process.execPath,
    '-e',
    `const fs=require('fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',${JSON.stringify(INLINE_PAGE.replace('SCRIPT', ''))})`,
  ];
  const result = await build(root, cfg);
  assert.equal(Object.keys(result.mangle.renamed).length, 1);

  const nuxt = config({}, 'nuxt-build');
  nuxt.generator.command = cfg.generator.command;
  await assert.rejects(build(root, nuxt), (error) => {
    assert.ok(error instanceof DSBuildError);
    assert.match(error.message, /needs HTML pages/);
    return true;
  });
});
