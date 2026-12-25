import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build } from '../src/api.mjs';
import { DEFAULT_CONFIG } from '../src/config.mjs';

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-source-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'src'));
  await mkdir(path.join(root, 'site'));
  await writeFile(path.join(root, 'src', 'main.js'), 'mine');
  await writeFile(path.join(root, 'site', 'index.html'), '<h1>x</h1>');
  await writeFile(
    path.join(root, 'ds.ssr.mjs'),
    "export const routes = ['/'];\nexport const render = () => '<html><body><h1>x</h1></body></html>';\n",
  );
  return root;
}

const config = (mode, outputDir) => ({
  ...structuredClone(DEFAULT_CONFIG),
  mode,
  staticHtml: { sourceDir: 'site' },
  generator: { command: ['none'], outputDir },
});

for (const mode of ['vue-ssg', 'static-html']) {
  test(`${mode} never replaces a source folder`, async (t) => {
    const root = await project(t);
    for (const dir of ['src', './src/', '.git/out', 'node_modules'])
      await assert.rejects(
        build(root, config(mode, dir)),
        /Refusing to replace a source folder/,
        dir,
      );
    assert.equal(
      await readFile(path.join(root, 'src', 'main.js'), 'utf8'),
      'mine',
    );
    await build(root, config(mode, 'dist/pages'));
    assert.match(
      await readFile(path.join(root, 'dist', 'pages', 'index.html'), 'utf8'),
      /<h1>x<\/h1>/,
    );
  });
}
