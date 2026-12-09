import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkStaticCompatibility } from '../src/compat.mjs';

async function project(t, files) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-compat-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
  return root;
}

test('nuxt SPA config is an error for nuxt-ssg', async (t) => {
  const root = await project(t, {
    'nuxt.config.ts': 'export default defineNuxtConfig({ ssr: false })',
  });
  const findings = await checkStaticCompatibility(root, 'nuxt-ssg');
  assert.equal(findings[0].level, 'error');
  assert.match(findings[0].message, /ssr: false/);
});

test('nuxt server folder and ssr:false route rules are warnings', async (t) => {
  const root = await project(t, {
    'nuxt.config.ts':
      'export default defineNuxtConfig({ ssr: true, routeRules: { "/app/**": { ssr: false } } })',
    'server/api/hello.ts': 'export default () => ({})',
  });
  const findings = await checkStaticCompatibility(root, 'nuxt-ssg');
  assert.deepEqual(
    findings.map((f) => f.level),
    ['warning', 'warning'],
  );
});

test('astro output server is an error, hybrid and api folder are warnings', async (t) => {
  const server = await project(t, {
    'astro.config.mjs': "export default { output: 'server' }",
  });
  assert.equal(
    (await checkStaticCompatibility(server, 'astro-ssg'))[0].level,
    'error',
  );
  const hybrid = await project(t, {
    'astro.config.mjs': "export default { output: 'hybrid' }",
    'src/pages/api/x.ts': 'export const GET = () => new Response("")',
  });
  const levels = (await checkStaticCompatibility(hybrid, 'astro-ssg')).map(
    (f) => f.level,
  );
  assert.deepEqual(levels, ['warning', 'warning']);
});

test('a clean static project has no findings', async (t) => {
  const root = await project(t, {
    'astro.config.mjs': "export default { output: 'static' }",
  });
  assert.deepEqual(await checkStaticCompatibility(root, 'astro-ssg'), []);
});
