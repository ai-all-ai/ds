import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify } from '../src/api.mjs';
import { writeManifest } from '../src/manifest.mjs';

const cli = fileURLToPath(new URL('../bin/ds.js', import.meta.url));

async function site(t, files) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-verify-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, contents] of Object.entries(files)) {
    const file = path.join(root, 'dist', name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, contents);
  }
  return { root, dist: path.join(root, 'dist') };
}

test('verify resolves relative URLs from the folder of the page', async (t) => {
  const { dist } = await site(t, {
    'index.html': '<a href="about/">About</a>',
    'top.png': 'x',
    'about/pic.png': 'x',
    'about/index.html':
      '<a href="../index.html">Home</a><img src="pic.png"><img src="../top.png"><img src="top.png">',
  });
  const { errors } = await verify(dist);
  assert.deepEqual(errors, [
    {
      file: 'about/index.html',
      value: 'top.png',
      reason: 'missing local resource',
    },
  ]);
});

test('verify resolves relative URLs below a base path', async (t) => {
  const { dist } = await site(t, {
    'index.html': 'x',
    'about/index.html':
      '<a href="../">Home</a><a href="/docs/">Home</a><a href="../../other/">Out</a>',
  });
  const { errors } = await verify(dist, { basePath: '/docs' });
  assert.deepEqual(
    errors.map(({ value, reason }) => [value, reason]),
    [['../../other/', 'outside base path /docs']],
  );
});

test('verify checks srcset, imagesrcset, poster and media sources', async (t) => {
  const { dist } = await site(t, {
    'a.png': 'x',
    '_ipx/w_200,f_webp/a.png': 'x',
    'index.html': [
      '<img src="a.png" srcset="a.png 1x, missing-2x.png 2x, /_ipx/w_200,f_webp/a.png 3x">',
      '<img src="a.png" srcset="https://cdn.example/x.png 1x, data:image/png;base64,AAAA 2x">',
      '<link rel="preload" as="image" imagesrcset="missing-pre.png 400w">',
      '<video src="missing.mp4" poster="missing-poster.png"></video>',
    ].join(''),
  });
  const { errors } = await verify(dist);
  assert.deepEqual(errors.map(({ value }) => value).sort(), [
    'missing-2x.png',
    'missing-poster.png',
    'missing-pre.png',
    'missing.mp4',
  ]);
});

test('verify --hashes --json prints JSON only', async (t) => {
  const { root, dist } = await site(t, { 'index.html': '<h1>x</h1>' });
  await writeManifest(dist);
  await writeFile(path.join(dist, 'index.html'), '<h1>changed</h1>');
  const args = [cli, 'verify', '--cwd', root, '--dir', 'dist', '--hashes'];
  const json = spawnSync(process.execPath, [...args, '--json'], {
    encoding: 'utf8',
  });
  assert.equal(json.status, 1);
  assert.deepEqual(JSON.parse(json.stdout).hashes.changed, ['index.html']);
  const text = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.match(text.stdout, /^changed: index\.html$/m);
});

test('verify lists every broken link in text output', async (t) => {
  const { root } = await site(t, { 'index.html': '<a href="/nope">x</a>' });
  const result = spawnSync(
    process.execPath,
    [cli, 'verify', '--cwd', root, '--dir', 'dist'],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^index\.html: missing local resource: \/nope$/m);
});
