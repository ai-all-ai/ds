import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createPreviewServer, resolveRequest } from '../src/preview.mjs';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-preview-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'about'), { recursive: true });
  await mkdir(path.join(dir, 'blog'), { recursive: true });
  await writeFile(path.join(dir, 'index.html'), '<h1>home</h1>');
  await writeFile(path.join(dir, 'about', 'index.html'), '<h1>about</h1>');
  await writeFile(path.join(dir, 'blog.html'), '<h1>blog</h1>');
  await writeFile(path.join(dir, '404.html'), '<h1>missing</h1>');
  await writeFile(path.join(dir, 'app.css'), 'body{margin:0}');
  await writeFile(path.join(dir, 'app.css.br'), 'BR');
  await writeFile(path.join(dir, 'app.css.gz'), 'GZ');
  return dir;
}

async function listen(t, dir) {
  const server = createPreviewServer(dir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('resolveRequest maps clean URLs and blocks traversal', async (t) => {
  const dir = await fixture(t);
  assert.equal(await resolveRequest(dir, '/'), path.join(dir, 'index.html'));
  assert.equal(
    await resolveRequest(dir, '/about'),
    path.join(dir, 'about', 'index.html'),
  );
  assert.equal(await resolveRequest(dir, '/blog'), path.join(dir, 'blog.html'));
  assert.equal(await resolveRequest(dir, '/missing'), null);
  assert.equal(await resolveRequest(dir, '/../etc/passwd'), null);
  assert.equal(await resolveRequest(dir, '/%2e%2e/secret'), null);
});

test('server serves pages, falls back to 404.html and returns 405 for POST', async (t) => {
  const base = await listen(t, await fixture(t));
  const page = await fetch(`${base}/about/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /about/);

  const missing = await fetch(`${base}/nope`);
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /missing/);

  const post = await fetch(`${base}/`, { method: 'POST' });
  assert.equal(post.status, 405);
});

test('server sends precompressed sidecars only when the client accepts them', async (t) => {
  const base = await listen(t, await fixture(t));
  const plain = await fetch(`${base}/app.css`, {
    headers: { 'accept-encoding': 'identity' },
  });
  assert.equal(plain.headers.get('content-encoding'), null);
  assert.equal(await plain.text(), 'body{margin:0}');

  // Raw HTTP, so the client does not decode the Brotli sidecar before the test reads it.
  const raw = await new Promise((resolve, reject) => {
    http
      .get(
        `${base}/app.css`,
        { headers: { 'accept-encoding': 'br, gzip' } },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => resolve({ headers: res.headers, body }));
        },
      )
      .on('error', reject);
  });
  assert.equal(raw.headers['content-encoding'], 'br');
  assert.equal(raw.headers['content-type'], 'text/css; charset=utf-8');
  assert.equal(raw.body, 'BR');
});

async function listenWithBase(t, dir, basePath) {
  const server = createPreviewServer(dir, { basePath });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('server with a base path serves the site under the prefix only', async (t) => {
  const base = await listenWithBase(t, await fixture(t), '/docs/');

  const root = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/docs/');

  const home = await fetch(`${base}/docs/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /home/);

  const about = await fetch(`${base}/docs/about`);
  assert.equal(about.status, 200);
  assert.match(await about.text(), /about/);

  const css = await fetch(`${base}/docs/app.css`);
  assert.equal(css.status, 200);

  const outside = await fetch(`${base}/app.css`);
  assert.equal(outside.status, 404);
  assert.match(await outside.text(), /missing/);

  const missing = await fetch(`${base}/docs/nope`);
  assert.equal(missing.status, 404);
});

test('preview answers a malformed request target and keeps serving', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-preview-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(path.join(dir, 'index.html'), '<h1>home</h1>');
  const server = createPreviewServer(dir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const status = (target) =>
    new Promise((resolve, reject) => {
      http
        .get({ port, host: '127.0.0.1', path: target, agent: false }, (res) => {
          res.resume();
          resolve(res.statusCode);
        })
        .on('error', reject);
    });
  assert.equal(await status('//'), 200);
  assert.equal(await status('http://[bad'), 400);
  assert.equal(await status('/'), 200);
});
