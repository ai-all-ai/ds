import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_CONFIG = {
  $schema:
    'https://raw.githubusercontent.com/ai-all-ai/ds/main/ds.config.schema.json',
  schemaVersion: 1,
  generator: {
    command: ['npm', 'run', 'generate'],
    outputDir: '.output/public',
  },
  optimization: {
    html: { minify: false },
    criticalCss: {
      enabled: false,
      routes: [],
      allowRules: [],
      preload: 'body',
    },
    compression: { gzip: true, brotli: true },
  },
};

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertRecord(value, name) {
  if (!isRecord(value)) throw new Error(`${name} must be an object.`);
}

function assertKeys(value, name, allowed) {
  const unexpected = Object.keys(value).find((key) => !allowed.includes(key));
  if (unexpected) throw new Error(`Unknown ${name} option: ${unexpected}`);
}

function assertStringArray(value, name, { allowEmpty = true } = {}) {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
    throw new Error(
      `${name} must be ${allowEmpty ? 'an' : 'a non-empty'} array of strings.`,
    );
  }
  if (value.some((item) => typeof item !== 'string' || item.length === 0)) {
    throw new Error(`${name} must contain only non-empty strings.`);
  }
}

export function validateConfig(input) {
  assertRecord(input, 'Configuration');
  assertKeys(input, 'configuration', [
    '$schema',
    'schemaVersion',
    'generator',
    'optimization',
  ]);
  if (input.$schema !== undefined && typeof input.$schema !== 'string') {
    throw new Error('$schema must be a string.');
  }
  if (input.schemaVersion !== 1) {
    throw new Error('Unsupported or missing schemaVersion; expected 1.');
  }
  assertRecord(input.generator, 'generator');
  assertKeys(input.generator, 'generator', ['command', 'outputDir']);
  assertStringArray(input.generator.command, 'generator.command', {
    allowEmpty: false,
  });
  if (
    typeof input.generator.outputDir !== 'string' ||
    !input.generator.outputDir.trim()
  ) {
    throw new Error('generator.outputDir must be a non-empty path.');
  }

  assertRecord(input.optimization, 'optimization');
  assertKeys(input.optimization, 'optimization', [
    'html',
    'criticalCss',
    'compression',
  ]);
  assertRecord(input.optimization.html, 'optimization.html');
  assertKeys(input.optimization.html, 'optimization.html', ['minify']);
  if (typeof input.optimization.html.minify !== 'boolean') {
    throw new Error('optimization.html.minify must be a boolean.');
  }

  assertRecord(input.optimization.criticalCss, 'optimization.criticalCss');
  const critical = input.optimization.criticalCss;
  assertKeys(critical, 'optimization.criticalCss', [
    'enabled',
    'routes',
    'allowRules',
    'preload',
  ]);
  if (typeof critical.enabled !== 'boolean') {
    throw new Error('optimization.criticalCss.enabled must be a boolean.');
  }
  assertStringArray(critical.routes, 'optimization.criticalCss.routes');
  assertStringArray(critical.allowRules, 'optimization.criticalCss.allowRules');
  if (critical.preload !== 'body' && critical.preload !== false) {
    throw new Error(
      'optimization.criticalCss.preload must be "body" or false.',
    );
  }
  if (critical.enabled && critical.routes.length === 0) {
    throw new Error(
      'List at least one path in optimization.criticalCss.routes when critical CSS is enabled.',
    );
  }
  for (const route of critical.routes) {
    if (
      route.includes('\\') ||
      path.posix.isAbsolute(route) ||
      route.split('/').some((part) => part === '..') ||
      !route.toLowerCase().endsWith('.html')
    ) {
      throw new Error(
        `Critical CSS route must be a relative .html path without "..": ${route}`,
      );
    }
  }

  assertRecord(input.optimization.compression, 'optimization.compression');
  assertKeys(input.optimization.compression, 'optimization.compression', [
    'gzip',
    'brotli',
  ]);
  for (const algorithm of ['gzip', 'brotli']) {
    if (typeof input.optimization.compression[algorithm] !== 'boolean') {
      throw new Error(
        `optimization.compression.${algorithm} must be a boolean.`,
      );
    }
  }

  return {
    ...(input.$schema ? { $schema: input.$schema } : {}),
    schemaVersion: 1,
    generator: {
      command: [...input.generator.command],
      outputDir: input.generator.outputDir,
    },
    optimization: {
      html: { minify: input.optimization.html.minify },
      criticalCss: {
        enabled: critical.enabled,
        routes: [...critical.routes],
        allowRules: [...critical.allowRules],
        preload: critical.preload,
      },
      compression: { ...input.optimization.compression },
    },
  };
}

export async function loadConfig(projectRoot, configFile = 'ds.config.json') {
  const configPath = path.resolve(projectRoot, configFile);
  let contents;
  try {
    contents = await fs.readFile(configPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        `Configuration not found: ${configPath}. Run "ds init" first.`,
      );
    }
    throw error;
  }

  let parsed;
  try {
    parsed = JSON.parse(contents);
  } catch (error) {
    throw new Error(`Invalid JSON in ${configPath}: ${error.message}`);
  }

  const merged = {
    ...DEFAULT_CONFIG,
    ...parsed,
    generator: { ...DEFAULT_CONFIG.generator, ...parsed?.generator },
    optimization: {
      ...DEFAULT_CONFIG.optimization,
      ...parsed?.optimization,
      html: {
        ...DEFAULT_CONFIG.optimization.html,
        ...parsed?.optimization?.html,
      },
      criticalCss: {
        ...DEFAULT_CONFIG.optimization.criticalCss,
        ...parsed?.optimization?.criticalCss,
      },
      compression: {
        ...DEFAULT_CONFIG.optimization.compression,
        ...parsed?.optimization?.compression,
      },
    },
  };
  return validateConfig(merged);
}

export async function resolveOutputDirectory(projectRoot, outputDir) {
  const root = await fs.realpath(projectRoot);
  const output = path.resolve(root, outputDir);
  const relative = path.relative(root, output);
  if (
    !relative ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(
      'The output directory must be a child of the project directory.',
    );
  }

  const realOutput = await fs.realpath(output);
  const realRelative = path.relative(root, realOutput);
  if (
    !realRelative ||
    realRelative === '..' ||
    realRelative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(realRelative)
  ) {
    throw new Error(
      'The resolved output directory must remain inside the project directory.',
    );
  }
  const stat = await fs.stat(realOutput);
  if (!stat.isDirectory())
    throw new Error(`Output path is not a directory: ${output}`);
  return realOutput;
}
