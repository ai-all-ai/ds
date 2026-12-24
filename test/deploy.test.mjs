import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEPLOY_PROFILES,
  normalizeImmutablePath,
  writeDeployFiles,
} from '../src/deploy.mjs';
import { DEFAULT_CONFIG, validateConfig } from '../src/config.mjs';
import { optimizeOutput } from '../src/optimize.mjs';

async function out(t, with404 = true) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-deploy-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(path.join(dir, 'index.html'), '<h1>x</h1>');
  if (with404) await writeFile(path.join(dir, '404.html'), '<h1>404</h1>');
  return dir;
}

const IMMUTABLE = ['_astro/', 'assets/'];

test('profiles are listed and a null profile writes nothing', async (t) => {
  assert.deepEqual(DEPLOY_PROFILES, [
    'netlify',
    'cloudflare-pages',
    'github-pages',
    'vercel',
    'nginx',
    'apache',
  ]);
  const dir = await out(t);
  assert.deepEqual(await writeDeployFiles(dir, { profile: null }), []);
});

test('netlify writes only the immutable rules, cloudflare-pages detaches the broad rule', async (t) => {
  const headers = async (profile) => {
    const dir = await out(t);
    assert.deepEqual(
      await writeDeployFiles(dir, { profile, immutablePaths: ['_astro/'] }),
      ['_headers'],
    );
    const text = await readFile(path.join(dir, '_headers'), 'utf8');
    return text.split('\n').filter((line) => line && !line.startsWith('#'));
  };
  const immutable = '  Cache-Control: public, max-age=31536000, immutable';
  assert.deepEqual(await headers('netlify'), ['/_astro/*', immutable]);
  assert.deepEqual(await headers('cloudflare-pages'), [
    '/*',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '/_astro/*',
    '  ! Cache-Control',
    immutable,
  ]);
});

test('github-pages writes .nojekyll and vercel writes valid vercel.json', async (t) => {
  const pages = await out(t);
  assert.deepEqual(await writeDeployFiles(pages, { profile: 'github-pages' }), [
    '.nojekyll',
  ]);
  await access(path.join(pages, '.nojekyll'));

  const vercel = await out(t);
  await writeDeployFiles(vercel, {
    profile: 'vercel',
    immutablePaths: IMMUTABLE,
  });
  const json = JSON.parse(
    await readFile(path.join(vercel, 'vercel.json'), 'utf8'),
  );
  assert.equal(json.cleanUrls, true);
  assert.equal(json.headers.length, 3);
  assert.equal(json.headers[1].source, '/_astro/(.*)');
});

test('nginx snippet covers gzip_static, clean URLs, immutable paths and the 404 page', async (t) => {
  const dir = await out(t);
  await writeDeployFiles(dir, { profile: 'nginx', immutablePaths: IMMUTABLE });
  const text = await readFile(path.join(dir, 'nginx.ds.conf'), 'utf8');
  assert.match(text, /gzip_static on;/);
  assert.match(text, /try_files \$uri \$uri\/index\.html \$uri\.html =404;/);
  assert.match(text, /location ~ \^\/\(_astro\|assets\)\//);
  assert.match(text, /error_page 404 \/404\.html;/);

  const without = await out(t, false);
  await writeDeployFiles(without, { profile: 'nginx', immutablePaths: [] });
  const plain = await readFile(path.join(without, 'nginx.ds.conf'), 'utf8');
  assert.ok(!plain.includes('error_page'));
  assert.ok(!plain.includes('immutable'));
});

test('apache file serves sidecars with the right type and encoding', async (t) => {
  const dir = await out(t);
  await writeDeployFiles(dir, { profile: 'apache', immutablePaths: IMMUTABLE });
  const text = await readFile(path.join(dir, '.htaccess'), 'utf8');
  assert.match(text, /ErrorDocument 404 \/404\.html/);
  assert.match(text, /RewriteRule \^\(\.\*\)\$ \$1\.br \[L\]/);
  assert.match(
    text,
    /<FilesMatch "\\\.css\\\.br\$">\n {4}ForceType text\/css\n {4}Header set Content-Encoding br/,
  );
  assert.match(text, /<If "%\{REQUEST_URI\} =~ m#\/_astro\/#">/);
});

test('immutable paths are normalized and unsafe values are rejected', () => {
  assert.equal(normalizeImmutablePath('/_astro/'), '_astro/');
  assert.equal(normalizeImmutablePath('assets'), 'assets/');
  assert.throws(() => normalizeImmutablePath('../x'), /without "\.\."/);
  assert.throws(() => normalizeImmutablePath('/'), /relative folder/);
});

test('config accepts profiles and rejects unknown ones; optimize reports deployFiles', async (t) => {
  const cfg = structuredClone(DEFAULT_CONFIG);
  assert.equal(validateConfig(cfg).optimization.deploy.profile, null);
  cfg.optimization.deploy = { profile: 'nginx', immutablePaths: ['assets'] };
  const valid = validateConfig(cfg);
  assert.deepEqual(valid.optimization.deploy, {
    profile: 'nginx',
    immutablePaths: ['assets/'],
  });
  cfg.optimization.deploy = { profile: 'heroku' };
  assert.throws(() => validateConfig(cfg), /must be null or one of/);

  const dir = await out(t);
  const result = await optimizeOutput(dir, valid.optimization);
  assert.deepEqual(result.deployFiles, ['nginx.ds.conf']);
  const manifest = JSON.parse(
    await readFile(path.join(dir, 'ds-manifest.json'), 'utf8'),
  );
  assert.ok(manifest.files['nginx.ds.conf']);
});

test('apache profile uses only directives that .htaccess allows', async (t) => {
  const dir = await out(t);
  await writeDeployFiles(dir, {
    profile: 'apache',
    immutablePaths: ['_astro/', 'v1.2/'],
  });
  const text = await readFile(path.join(dir, '.htaccess'), 'utf8');
  // Apache answers every request with 500 when .htaccess contains one of these.
  assert.doesNotMatch(text, /<(?:Location|Directory|VirtualHost)/);
  assert.match(text, /<If "%\{REQUEST_URI\} =~ m#\/_astro\/#">/);
  assert.match(text, /m#\/v1\\\.2\/#/);
  assert.match(text, /SetEnvIf Request_URI .* no-gzip no-brotli/);
});
