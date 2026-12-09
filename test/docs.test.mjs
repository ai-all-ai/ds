import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRERELEASE = /\b\d+\.\d+\.\d+-(?:alpha|beta|rc)\.\d+\b/g;
// Files that may name versions: the history, the generated registry page and the dated test log.
const DATED = new Set([
  'CHANGELOG.md',
  'docs/ECOSYSTEM.md',
  'docs/TEST-RESULTS.md',
]);

async function guides() {
  const files = ['README.md', 'ALL.md'];
  for (const name of await readdir(path.join(root, 'docs'))) {
    if (name.endsWith('.md')) files.push(`docs/${name}`);
  }
  return files.filter((file) => !DATED.has(file));
}

test('guides name no hand-written pre-release versions; badges and package.json carry them', async () => {
  for (const file of await guides()) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.deepEqual(
      text.match(PRERELEASE),
      null,
      `${file} names a version; link a badge instead`,
    );
  }
});

test('the newest CHANGELOG heading is the package version', async () => {
  const { version } = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8'),
  );
  const changelog = await readFile(path.join(root, 'CHANGELOG.md'), 'utf8');
  const first = /^## \[(\d[^\]]*)\]/m.exec(changelog);
  assert.equal(first?.[1], version);
});
