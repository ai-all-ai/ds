import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cli = path.join(root, 'bin', 'ds.js');

async function temporaryProject(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ds-cli-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function run(cwd, args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
}

test('init writes a config and adds an optimized script without replacing custom scripts', async (t) => {
  const cwd = await temporaryProject(t);
  await writeFile(
    path.join(cwd, 'package.json'),
    JSON.stringify({
      scripts: {
        generate: 'nuxt generate',
        'generate:optimized': 'custom build',
      },
    }),
  );

  const result = run(cwd, ['init']);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(
    (await readFile(path.join(cwd, 'ds.config.json'), 'utf8')).includes(
      '"schemaVersion": 1',
    ),
  );
  const pkg = JSON.parse(
    await readFile(path.join(cwd, 'package.json'), 'utf8'),
  );
  assert.equal(pkg.scripts['generate:optimized'], 'custom build');
});

test('build runs the configured generator before optimizing its static output', async (t) => {
  const cwd = await temporaryProject(t);
  const config = {
    schemaVersion: 1,
    generator: {
      command: [
        process.execPath,
        '-e',
        `const fs=require('node:fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','<h1>Built</h1>')`,
      ],
      outputDir: 'dist',
    },
    optimization: {
      html: { minify: true },
      criticalCss: {
        enabled: false,
        routes: [],
        allowRules: [],
        preload: 'body',
      },
      compression: { gzip: false, brotli: false },
    },
  };
  await writeFile(path.join(cwd, 'ds.config.json'), JSON.stringify(config));

  const result = run(cwd, ['build']);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(
    await readFile(path.join(cwd, 'dist/index.html'), 'utf8'),
    '<h1>Built</h1>',
  );
});

test('analyze supports JSON output and rejects unknown commands', async (t) => {
  const cwd = await temporaryProject(t);
  await writeFile(
    path.join(cwd, 'ds.config.json'),
    JSON.stringify({
      schemaVersion: 1,
      generator: {
        command: [process.execPath, '-e', "console.log('')"],
        outputDir: 'dist',
      },
      optimization: {
        html: { minify: false },
        criticalCss: {
          enabled: false,
          routes: [],
          allowRules: [],
          preload: 'body',
        },
        compression: { gzip: false, brotli: false },
      },
    }),
  );
  const { mkdir } = await import('node:fs/promises');
  await mkdir(path.join(cwd, 'dist'));
  await writeFile(path.join(cwd, 'dist/index.html'), '<p>Report</p>');

  const report = run(cwd, ['analyze', '--json']);
  assert.equal(report.status, 0, report.stderr);
  assert.equal(JSON.parse(report.stdout).groups.html.files, 1);
  assert.notEqual(run(cwd, ['unknown']).status, 0);
});
