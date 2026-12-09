import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { minifyAssets } from '../src/optimize.mjs';
import { validateConfig, DEFAULT_CONFIG } from '../src/config.mjs';

const MODULE = `const greetingTemplate = 'Hello';
function buildMessage(userName) { const fullText = greetingTemplate + ', ' + userName; return fullText; }
export function greet(userName) { return buildMessage(userName); }
window.appState = { ready: true };
`;
const CLASSIC = `var greetingTemplate = 'Hello';
function buildMessage(userName) { return greetingTemplate + ', ' + userName; }
`;

async function site(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-shorten-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'module.mjs'), MODULE);
  await writeFile(path.join(root, 'module.js'), MODULE);
  await writeFile(path.join(root, 'classic.js'), CLASSIC);
  return root;
}

const ON = { minifyCss: true, minifyJs: true, shortenModuleNames: true };

test('shortenModuleNames renames local names in ES modules and keeps exports and globals', async (t) => {
  const root = await site(t);
  await minifyAssets(root, ON);
  for (const name of ['module.mjs', 'module.js']) {
    const code = await readFile(path.join(root, name), 'utf8');
    assert.ok(
      !code.includes('greetingTemplate'),
      `${name} keeps a long local name`,
    );
    assert.ok(!code.includes('buildMessage'));
    assert.match(code, /export\{\w+ as greet\}/);
    assert.ok(code.includes('window.appState'));
  }
});

test('shortenModuleNames never renames names in classic scripts', async (t) => {
  const root = await site(t);
  await minifyAssets(root, ON);
  const code = await readFile(path.join(root, 'classic.js'), 'utf8');
  assert.ok(code.includes('greetingTemplate'));
  assert.ok(code.includes('buildMessage'));
});

test('names stay unchanged when shortenModuleNames is off', async (t) => {
  const root = await site(t);
  await minifyAssets(root, { ...ON, shortenModuleNames: false });
  const code = await readFile(path.join(root, 'module.mjs'), 'utf8');
  assert.ok(code.includes('greetingTemplate'));
});

test('config accepts shortenModuleNames only as a boolean and defaults to false', () => {
  const base = structuredClone(DEFAULT_CONFIG);
  assert.equal(
    validateConfig(base).optimization.assets.shortenModuleNames,
    false,
  );
  base.optimization.assets.shortenModuleNames = true;
  assert.equal(
    validateConfig(base).optimization.assets.shortenModuleNames,
    true,
  );
  base.optimization.assets.shortenModuleNames = 'yes';
  assert.throws(() => validateConfig(base), /must be a boolean/);
});
