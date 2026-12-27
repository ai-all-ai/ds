import fs from 'node:fs/promises';
import path from 'node:path';
import { DEPLOY_PROFILES, normalizeImmutablePath } from './deploy.mjs';
import { isInside } from './files.mjs';
import { ALL_MODES } from './modes.mjs';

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
    assets: { minifyCss: false, minifyJs: false, shortenModuleNames: false },
    cssPurge: { enabled: false, safelist: [] },
    cssTargets: { enabled: false, browsers: [] },
    budgets: { javascriptGzipKb: null, cssGzipKb: null },
    deploy: { profile: null, immutablePaths: ['_astro/', '_nuxt/', 'assets/'] },
    cache: { enabled: false, dir: 'node_modules/.cache/ds' },
    manifest: true,
  },
  mangle: {
    mode: 'safe',
    classes: false,
    privatePrefixes: [],
    preserve: [],
    dynamic: 'preserve-and-report',
    externalCss: false,
    scriptedPages: 'protect',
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
    'mode',
    'mangle',
    'vueSsg',
    'staticHtml',
  ]);
  if (input.mode !== undefined && !ALL_MODES.includes(input.mode))
    throw new Error(`mode must be one of: ${ALL_MODES.join(', ')}.`);
  const vueSsg = {
    entry: 'ds.ssr.mjs',
    ...input.vueSsg,
    crawl: { enabled: false, maxPages: 100, ...input.vueSsg?.crawl },
  };
  assertRecord(vueSsg, 'vueSsg');
  assertKeys(vueSsg, 'vueSsg', ['entry', 'crawl']);
  assertRecord(vueSsg.crawl, 'vueSsg.crawl');
  assertKeys(vueSsg.crawl, 'vueSsg.crawl', ['enabled', 'maxPages']);
  if (typeof vueSsg.crawl.enabled !== 'boolean') {
    throw new Error('vueSsg.crawl.enabled must be a boolean.');
  }
  if (
    !Number.isInteger(vueSsg.crawl.maxPages) ||
    vueSsg.crawl.maxPages < 1 ||
    vueSsg.crawl.maxPages > 10000
  ) {
    throw new Error(
      'vueSsg.crawl.maxPages must be an integer from 1 to 10000.',
    );
  }
  if (typeof vueSsg.entry !== 'string' || !vueSsg.entry.trim()) {
    throw new Error('vueSsg.entry must be a non-empty path.');
  }
  const staticHtml = { sourceDir: 'public', ...input.staticHtml };
  assertRecord(staticHtml, 'staticHtml');
  assertKeys(staticHtml, 'staticHtml', ['sourceDir']);
  if (
    typeof staticHtml.sourceDir !== 'string' ||
    !staticHtml.sourceDir.trim() ||
    path.isAbsolute(staticHtml.sourceDir)
  ) {
    throw new Error('staticHtml.sourceDir must be a relative folder path.');
  }
  const mangle = { ...DEFAULT_CONFIG.mangle, ...input.mangle };
  assertRecord(mangle, 'mangle');
  assertKeys(mangle, 'mangle', [
    'mode',
    'classes',
    'privatePrefixes',
    'preserve',
    'dynamic',
    'externalCss',
    'scriptedPages',
  ]);
  if (!['safe', 'advanced', 'aggressive', 'audit'].includes(mangle.mode)) {
    throw new Error(
      'mangle.mode must be safe, advanced, aggressive, or audit.',
    );
  }
  if (typeof mangle.classes !== 'boolean') {
    throw new Error('mangle.classes must be a boolean.');
  }
  assertStringArray(mangle.privatePrefixes, 'mangle.privatePrefixes');
  assertStringArray(mangle.preserve, 'mangle.preserve');
  if (mangle.dynamic !== 'preserve-and-report') {
    throw new Error('mangle.dynamic must be preserve-and-report.');
  }
  if (typeof mangle.externalCss !== 'boolean') {
    throw new Error('mangle.externalCss must be a boolean.');
  }
  if (!['protect', 'analyze'].includes(mangle.scriptedPages)) {
    throw new Error('mangle.scriptedPages must be protect or analyze.');
  }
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
    'assets',
    'budgets',
    'deploy',
    'cache',
    'manifest',
    'cssPurge',
    'cssTargets',
  ]);
  const budgets = {
    ...DEFAULT_CONFIG.optimization.budgets,
    ...input.optimization.budgets,
  };
  assertRecord(budgets, 'optimization.budgets');
  assertKeys(budgets, 'optimization.budgets', [
    'javascriptGzipKb',
    'cssGzipKb',
  ]);
  for (const key of ['javascriptGzipKb', 'cssGzipKb']) {
    if (
      budgets[key] !== null &&
      (typeof budgets[key] !== 'number' || !(budgets[key] > 0))
    ) {
      throw new Error(
        `optimization.budgets.${key} must be a positive number or null.`,
      );
    }
  }
  const deploy = {
    ...DEFAULT_CONFIG.optimization.deploy,
    ...input.optimization.deploy,
  };
  assertRecord(deploy, 'optimization.deploy');
  assertKeys(deploy, 'optimization.deploy', ['profile', 'immutablePaths']);
  if (deploy.profile !== null && !DEPLOY_PROFILES.includes(deploy.profile)) {
    throw new Error(
      `optimization.deploy.profile must be null or one of: ${DEPLOY_PROFILES.join(', ')}.`,
    );
  }
  assertStringArray(
    deploy.immutablePaths,
    'optimization.deploy.immutablePaths',
  );
  const immutablePaths = deploy.immutablePaths.map(normalizeImmutablePath);
  const manifest =
    input.optimization.manifest ?? DEFAULT_CONFIG.optimization.manifest;
  if (typeof manifest !== 'boolean') {
    throw new Error('optimization.manifest must be a boolean.');
  }
  const cache = {
    ...DEFAULT_CONFIG.optimization.cache,
    ...input.optimization.cache,
  };
  assertRecord(cache, 'optimization.cache');
  assertKeys(cache, 'optimization.cache', ['enabled', 'dir']);
  if (typeof cache.enabled !== 'boolean') {
    throw new Error('optimization.cache.enabled must be a boolean.');
  }
  if (
    typeof cache.dir !== 'string' ||
    !cache.dir.trim() ||
    path.isAbsolute(cache.dir) ||
    cache.dir.split(/[\\/]/).includes('..')
  ) {
    throw new Error(
      'optimization.cache.dir must be a relative folder inside the project, without "..".',
    );
  }
  const assets = {
    ...DEFAULT_CONFIG.optimization.assets,
    ...input.optimization.assets,
  };
  assertRecord(assets, 'optimization.assets');
  assertKeys(assets, 'optimization.assets', [
    'minifyCss',
    'minifyJs',
    'shortenModuleNames',
  ]);
  for (const key of ['minifyCss', 'minifyJs', 'shortenModuleNames']) {
    if (typeof assets[key] !== 'boolean') {
      throw new Error(`optimization.assets.${key} must be a boolean.`);
    }
  }
  const cssPurge = {
    ...DEFAULT_CONFIG.optimization.cssPurge,
    ...input.optimization.cssPurge,
  };
  assertRecord(cssPurge, 'optimization.cssPurge');
  assertKeys(cssPurge, 'optimization.cssPurge', ['enabled', 'safelist']);
  if (typeof cssPurge.enabled !== 'boolean') {
    throw new Error('optimization.cssPurge.enabled must be a boolean.');
  }
  assertStringArray(cssPurge.safelist, 'optimization.cssPurge.safelist');
  const cssTargets = {
    ...DEFAULT_CONFIG.optimization.cssTargets,
    ...input.optimization.cssTargets,
  };
  assertRecord(cssTargets, 'optimization.cssTargets');
  assertKeys(cssTargets, 'optimization.cssTargets', ['enabled', 'browsers']);
  if (typeof cssTargets.enabled !== 'boolean') {
    throw new Error('optimization.cssTargets.enabled must be a boolean.');
  }
  assertStringArray(cssTargets.browsers, 'optimization.cssTargets.browsers');
  if (cssTargets.enabled && cssTargets.browsers.length === 0) {
    throw new Error(
      'List at least one browser query in optimization.cssTargets.browsers when CSS targets are enabled.',
    );
  }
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
    ...(input.mode ? { mode: input.mode } : {}),
    ...(input.mode === 'vue-ssg'
      ? {
          vueSsg: {
            entry: vueSsg.entry,
            crawl: {
              enabled: vueSsg.crawl.enabled,
              maxPages: vueSsg.crawl.maxPages,
            },
          },
        }
      : {}),
    ...(input.mode === 'static-html'
      ? { staticHtml: { sourceDir: staticHtml.sourceDir } }
      : {}),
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
      assets: {
        minifyCss: assets.minifyCss,
        minifyJs: assets.minifyJs,
        shortenModuleNames: assets.shortenModuleNames,
      },
      cssPurge: {
        enabled: cssPurge.enabled,
        safelist: [...cssPurge.safelist],
      },
      cssTargets: {
        enabled: cssTargets.enabled,
        browsers: [...cssTargets.browsers],
      },
      budgets: {
        javascriptGzipKb: budgets.javascriptGzipKb,
        cssGzipKb: budgets.cssGzipKb,
      },
      deploy: { profile: deploy.profile, immutablePaths },
      cache: { enabled: cache.enabled, dir: cache.dir },
      manifest,
    },
    mangle: {
      mode: mangle.mode,
      classes: mangle.classes,
      privatePrefixes: [...mangle.privatePrefixes],
      preserve: [...mangle.preserve],
      dynamic: mangle.dynamic,
      externalCss: mangle.externalCss,
      scriptedPages: mangle.scriptedPages,
    },
  };
}

/** Fills in the default of every group that validateConfig expects to be complete. */
export function withDefaults(config) {
  const { optimization } = DEFAULT_CONFIG;
  const given = config?.optimization;
  return {
    ...DEFAULT_CONFIG,
    ...config,
    generator: { ...DEFAULT_CONFIG.generator, ...config?.generator },
    optimization: {
      ...optimization,
      ...given,
      html: { ...optimization.html, ...given?.html },
      criticalCss: { ...optimization.criticalCss, ...given?.criticalCss },
      compression: { ...optimization.compression, ...given?.compression },
      cssPurge: { ...optimization.cssPurge, ...given?.cssPurge },
      cssTargets: { ...optimization.cssTargets, ...given?.cssTargets },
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

  return validateConfig(withDefaults(parsed));
}

export async function resolvePlannedOutputDirectory(projectRoot, outputDir) {
  const root = await fs.realpath(projectRoot);
  const output = path.resolve(root, outputDir);
  if (output === root || !isInside(root, output)) {
    throw new Error(
      'The output directory must be a child of the project directory.',
    );
  }
  let current = root;
  for (const segment of path.relative(root, output).split(path.sep)) {
    current = path.join(current, segment);
    try {
      const info = await fs.lstat(current);
      if (info.isSymbolicLink()) {
        throw new Error('Output paths must not traverse symbolic links.');
      }
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return output;
}

export async function resolveOutputDirectory(projectRoot, outputDir) {
  // Refuses paths outside the project and symbolic links, so the real path stays inside too.
  const output = await resolvePlannedOutputDirectory(projectRoot, outputDir);
  const realOutput = await fs.realpath(output);
  const stat = await fs.stat(realOutput);
  if (!stat.isDirectory())
    throw new Error(`Output path is not a directory: ${output}`);
  return realOutput;
}

const SOURCE_FOLDERS = ['components', 'node_modules', 'pages', 'server', 'src'];

/** True when a project-relative path contains a folder that DS must not delete. */
export function hasProtectedFolder(relative, extra = []) {
  const refused = [...SOURCE_FOLDERS, '.git', 'public', ...extra];
  return relative.split(path.sep).some((part) => refused.includes(part));
}

/**
 * For adapters that replace the whole output folder: refuses a source folder of the project,
 * because the swap would delete its files. Nested folders such as dist/pages stay allowed.
 */
export function assertNotSourceFolder(projectRoot, target) {
  const relative = path.relative(projectRoot, target);
  if (
    SOURCE_FOLDERS.includes(relative) ||
    relative.split(path.sep).includes('.git')
  ) {
    throw new Error(
      `Refusing to replace a source folder of the project: ${relative}. Set generator.outputDir to a build folder such as dist.`,
    );
  }
}
