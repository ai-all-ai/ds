import fs from 'node:fs/promises';
import path from 'node:path';

// Modes whose output comes from the project's own generator command.
export const COMMAND_MODES = ['custom', 'vue-spa', 'nuxt-build'];
// Modes that produce an HTML file for every route and may be used with `ds generate`.
export const STATIC_MODES = ['astro-ssg', 'nuxt-ssg', 'vue-ssg', 'static-html'];
export const ALL_MODES = [...STATIC_MODES, ...COMMAND_MODES];

/**
 * Checks what a command-driven mode produced. Nothing here claims the output is
 * pre-rendered: a vue-spa build is an HTML shell plus JS and CSS, and a nuxt-build
 * output needs a Node server for its routes.
 */
export async function assertCommandOutput(mode, outputDir) {
  let entries;
  try {
    entries = await fs.readdir(outputDir);
  } catch {
    throw new Error(
      `${mode}: the generator command produced no output at ${path.basename(outputDir)}.`,
    );
  }
  if (entries.length === 0) {
    throw new Error(`${mode}: the output directory is empty.`);
  }
  if (mode === 'vue-spa') {
    try {
      await fs.access(path.join(outputDir, 'index.html'));
    } catch {
      throw new Error(
        'vue-spa: the output has no index.html. A single-page build needs an HTML shell.',
      );
    }
  }
}

export function modeNotice(mode) {
  if (mode === 'vue-spa')
    return 'vue-spa output is a client-rendered shell, not pre-rendered HTML.';
  if (mode === 'nuxt-build')
    return 'nuxt-build output is a Node server build; only its public asset folder is optimized.';
  return null;
}

/**
 * Resolves the output directory of a command-driven mode. A missing directory
 * becomes a message that says the command produced nothing.
 */
export async function resolveCommandOutput(mode, configuredDir, resolve) {
  try {
    return await resolve();
  } catch (error) {
    if (error.code === 'ENOENT' && mode && mode !== 'custom') {
      throw new Error(
        `${mode}: the generator command produced no output at ${configuredDir}.`,
        { cause: error },
      );
    }
    throw error;
  }
}

/**
 * Config written by `ds init --mode <mode>`: the defaults plus the settings that
 * mode needs, so a beginner starts from a file that already runs.
 */
export function starterConfig(mode, defaults) {
  const config = structuredClone(defaults);
  if (!mode) return config;
  if (!ALL_MODES.includes(mode)) {
    throw new Error(
      `Unknown mode "${mode}". Use one of: ${ALL_MODES.join(', ')}.`,
    );
  }
  const base = { mode, ...config };
  switch (mode) {
    case 'astro-ssg':
      base.generator = { ...config.generator, outputDir: 'dist' };
      break;
    case 'nuxt-ssg':
      base.generator = { ...config.generator, outputDir: '.output/public' };
      break;
    case 'vue-ssg':
      base.generator = { ...config.generator, outputDir: 'dist' };
      base.vueSsg = {
        entry: 'ds.ssr.mjs',
        crawl: { enabled: false, maxPages: 100 },
      };
      break;
    case 'static-html':
      base.generator = { ...config.generator, outputDir: 'dist' };
      base.staticHtml = { sourceDir: 'public' };
      break;
    case 'vue-spa':
      base.generator = { command: ['npm', 'run', 'build'], outputDir: 'dist' };
      break;
    case 'nuxt-build':
      base.generator = {
        command: ['npm', 'run', 'build'],
        outputDir: '.output/public',
      };
      break;
    default:
      break;
  }
  return base;
}
