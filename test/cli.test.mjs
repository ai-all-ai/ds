import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

test('init dry-run reports planned writes without creating files', async (t) => {
  const cwd = await temporaryProject(t);
  const result = run(cwd, ['init', '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /create-if-absent/);
  await assert.rejects(readFile(path.join(cwd, 'ds.config.json')));
});

test('build dry-run does not execute the configured generator', async (t) => {
  const cwd = await temporaryProject(t);
  await writeFile(
    path.join(cwd, 'ds.config.json'),
    JSON.stringify({
      schemaVersion: 1,
      generator: {
        command: [process.execPath, '-e', "throw Error('must not run')"],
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
  const result = run(cwd, ['build', '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /dist/);
});

test('doctor reports local runtime as JSON without exposing the project path', async (t) => {
  const cwd = await temporaryProject(t);
  await writeFile(path.join(cwd, 'package-lock.json'), '{}');
  const result = run(root, ['doctor', '--json', '--cwd', cwd]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.packageManager, 'npm');
  assert.equal(report.project, path.basename(cwd));
  assert.equal(Object.values(report).includes(cwd), false);
});

test('init supports an explicit project working directory', async (t) => {
  const cwd = await temporaryProject(t);
  const result = run(root, ['init', '--cwd', cwd]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(
    await readFile(path.join(cwd, 'ds.config.json'), 'utf8'),
    /schemaVersion/,
  );
});

test('Astro adapter refuses to replace project source directories', async () => {
  const { buildAstro } = await import('../src/adapters/astro.mjs');
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-astro-safe-'));
  try {
    await assert.rejects(
      buildAstro(root, 'src', {}),
      /protected project directory/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('verify reports broken local assets and returns a failing exit code', async (t) => {
  const cwd = await temporaryProject(t);
  const { mkdir } = await import('node:fs/promises');
  await mkdir(path.join(cwd, 'dist'));
  await writeFile(
    path.join(cwd, 'dist/index.html'),
    '<img src="/missing.svg">',
  );
  await writeFile(
    path.join(cwd, 'ds.config.json'),
    JSON.stringify({
      schemaVersion: 1,
      generator: { command: ['true'], outputDir: 'dist' },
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
  const result = run(cwd, ['verify', '--json']);
  assert.equal(result.status, 1);
  assert.equal(
    JSON.parse(result.stdout).errors[0].reason,
    'missing local resource',
  );
});

test('clean dry-run preserves output and clean removes only the declared directory', async (t) => {
  const cwd = await temporaryProject(t);
  const { mkdir } = await import('node:fs/promises');
  await mkdir(path.join(cwd, 'dist'));
  await writeFile(
    path.join(cwd, 'dist/index.html'),
    '<h1>Keep until confirmed</h1>',
  );
  await writeFile(
    path.join(cwd, 'ds.config.json'),
    JSON.stringify({
      schemaVersion: 1,
      generator: { command: ['true'], outputDir: 'dist' },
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
  const preview = run(cwd, ['clean', '--dry-run']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(
    await readFile(path.join(cwd, 'dist/index.html'), 'utf8'),
    /Keep until confirmed/,
  );
  const cleaned = run(cwd, ['clean']);
  assert.equal(cleaned.status, 0, cleaned.stderr);
  await assert.rejects(readFile(path.join(cwd, 'dist/index.html')));
  assert.notEqual(run(cwd, ['clean', '--dir', 'src']).status, 0);
});

test('init --mode writes a starter config that validates for every mode', async (t) => {
  const { validateConfig } = await import('../src/config.mjs');
  const { ALL_MODES } = await import('../src/modes.mjs');
  for (const mode of ALL_MODES) {
    const cwd = await temporaryProject(t);
    const result = run(cwd, ['init', '--mode', mode]);
    assert.equal(result.status, 0, result.stderr);
    const config = JSON.parse(
      await readFile(path.join(cwd, 'ds.config.json'), 'utf8'),
    );
    assert.equal(validateConfig(config).mode, mode);
  }
  const cwd = await temporaryProject(t);
  const bad = run(cwd, ['init', '--mode', 'spa']);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Unknown mode "spa"/);
  const dry = run(cwd, ['init', '--mode', 'static-html', '--dry-run']);
  assert.match(dry.stdout, /"mode": "static-html"/);
});

test('doctor prints compatibility findings as text', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ds-doctor-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const nuxt = path.join(root, 'node_modules', 'nuxt');
  await mkdir(nuxt, { recursive: true });
  await writeFile(path.join(root, 'package.json'), '{}');
  await writeFile(
    path.join(nuxt, 'package.json'),
    JSON.stringify({
      name: 'nuxt',
      version: '4.7.1',
      // like the real package: no entry that require() can resolve
      exports: { '.': { import: './dist/index.mjs' } },
    }),
  );
  await writeFile(
    path.join(root, 'nuxt.config.ts'),
    'export default { ssr: false }',
  );
  const result = spawnSync(process.execPath, [cli, 'doctor', '--cwd', root], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^framework: nuxt$/m);
  assert.match(result.stdout, /^nuxt: 4\.7\.1$/m);
  assert.match(result.stdout, /^compatibility: error \(nuxt-ssg\): .*ssr/m);
  assert.match(result.stdout, /^warnings: none$/m);
});
