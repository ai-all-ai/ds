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
import { build, generate, DSBuildError } from '../src/api.mjs';
import { DEFAULT_CONFIG, validateConfig } from '../src/config.mjs';

// Removal retries: on Windows a folder a child process has just used stays locked for a moment (EBUSY).
const removeTree = (dir) =>
  rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-modes-'));
  t.after(() => removeTree(root));
  return root;
}

// Runs the test inside a fresh folder. The working directory goes back to the original before the folder is removed,
// because Windows cannot remove the folder that is still the current directory.
async function enterProject(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-modes-'));
  const originalCwd = process.cwd();
  process.chdir(root);
  t.after(async () => {
    process.chdir(originalCwd);
    await removeTree(root);
  });
  return root;
}

function config(mode, extra = {}) {
  const base = structuredClone(DEFAULT_CONFIG);
  base.mode = mode;
  base.generator.outputDir = 'dist';
  base.optimization.assets = { minifyCss: true, minifyJs: true };
  return { ...base, ...extra };
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

const WRITE_INDEX = [
  process.execPath,
  '-e',
  "const fs=require('fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','<!doctype html><div id=\"app\"></div>')",
];
const WRITE_ASSET_ONLY = [
  process.execPath,
  '-e',
  "const fs=require('fs');fs.mkdirSync('dist/_nuxt',{recursive:true});fs.writeFileSync('dist/_nuxt/a.js','function  hello ( ) {  return 1 }\\nwindow.hello = hello;')",
];
const WRITE_NOTHING = [process.execPath, '-e', "console.log('no output')"];

test('static-html copies and optimizes a folder and leaves the source unchanged', async (t) => {
  const root = await project(t);
  await mkdir(path.join(root, 'site'));
  const css = '/* note */\nbody  {  margin: 0px;  }\n';
  await writeFile(path.join(root, 'site', 'index.html'), '<h1>Hello</h1>');
  await writeFile(path.join(root, 'site', 'app.css'), css);
  const cfg = config('static-html', { staticHtml: { sourceDir: 'site' } });
  const result = await build(root, cfg);
  assert.equal(result.sourceFiles, 2);
  assert.equal(
    await readFile(path.join(root, 'dist', 'index.html'), 'utf8'),
    '<h1>Hello</h1>',
  );
  assert.ok(
    (await readFile(path.join(root, 'dist', 'app.css'), 'utf8')).length <
      css.length,
  );
  assert.equal(await readFile(path.join(root, 'site', 'app.css'), 'utf8'), css);
  assert.ok(await exists(path.join(root, 'dist', 'ds-manifest.json')));
});

test('static-html refuses unsafe or empty sources', async (t) => {
  const root = await project(t);
  await mkdir(path.join(root, 'site'));
  await writeFile(path.join(root, 'site', 'note.txt'), 'x');
  await assert.rejects(
    build(root, config('static-html', { staticHtml: { sourceDir: 'site' } })),
    /contains no \.html files/,
  );
  await assert.rejects(
    build(root, config('static-html', { staticHtml: { sourceDir: '.' } })),
    /not the project root/,
  );
  await assert.rejects(
    build(
      root,
      config('static-html', { staticHtml: { sourceDir: 'missing' } }),
    ),
    /not found/,
  );
  await mkdir(path.join(root, 'dist'));
  await writeFile(path.join(root, 'dist', 'index.html'), '<p>x</p>');
  await assert.rejects(
    build(root, config('static-html', { staticHtml: { sourceDir: 'dist' } })),
    /must not contain each other/,
  );
});

test('static-html keeps the previous output when the source has no pages', async (t) => {
  const root = await project(t);
  await mkdir(path.join(root, 'site'));
  await mkdir(path.join(root, 'dist'));
  await writeFile(path.join(root, 'dist', 'old.html'), '<p>old</p>');
  await assert.rejects(
    build(root, config('static-html', { staticHtml: { sourceDir: 'site' } })),
  );
  assert.equal(
    await readFile(path.join(root, 'dist', 'old.html'), 'utf8'),
    '<p>old</p>',
  );
});

test('vue-spa runs the command, requires index.html and is not accepted by generate', async (t) => {
  const root = await enterProject(t);
  const cfg = config('vue-spa');
  cfg.generator.command = WRITE_INDEX;
  cfg.generator.outputDir = 'dist';
  const result = await build(root, cfg);
  assert.ok(result.report);
  assert.ok(await exists(path.join(root, 'dist', 'ds-manifest.json')));

  await removeTree(path.join(root, 'dist'));
  const broken = structuredClone(cfg);
  broken.generator.command = WRITE_ASSET_ONLY;
  await assert.rejects(build(root, broken), /no index\.html/);

  await assert.rejects(generate(root, cfg), (error) => {
    assert.ok(error instanceof DSBuildError);
    assert.match(
      error.message,
      /astro-ssg, nuxt-ssg, vue-ssg and static-html only/,
    );
    return true;
  });
});

test('nuxt-build optimizes the asset folder and fails when nothing is produced', async (t) => {
  const root = await enterProject(t);
  const cfg = config('nuxt-build');
  cfg.generator.command = WRITE_ASSET_ONLY;
  const result = await build(root, cfg);
  assert.ok(result.report);
  const js = await readFile(path.join(root, 'dist', '_nuxt', 'a.js'), 'utf8');
  assert.ok(js.includes('window.hello'));
  assert.ok(
    js.length <
      'function  hello ( ) {  return 1 }\nwindow.hello = hello;'.length,
  );

  await removeTree(path.join(root, 'dist'));
  const empty = structuredClone(cfg);
  empty.generator.command = WRITE_NOTHING;
  await assert.rejects(build(root, empty), /no output/);
});

test('config validation knows the new modes and staticHtml', () => {
  for (const mode of ['static-html', 'vue-spa', 'nuxt-build']) {
    assert.equal(
      validateConfig({ ...structuredClone(DEFAULT_CONFIG), mode }).mode,
      mode,
    );
  }
  assert.throws(
    () => validateConfig({ ...structuredClone(DEFAULT_CONFIG), mode: 'spa' }),
    /static-html, vue-spa, nuxt-build/,
  );
  assert.throws(
    () =>
      validateConfig({
        ...structuredClone(DEFAULT_CONFIG),
        mode: 'static-html',
        staticHtml: { sourceDir: '/etc' },
      }),
    /relative folder path/,
  );
  const ok = validateConfig({
    ...structuredClone(DEFAULT_CONFIG),
    mode: 'static-html',
  });
  assert.equal(ok.staticHtml.sourceDir, 'public');
});
