import fs from 'node:fs/promises';
import path from 'node:path';
import { parseDocument, DomUtils } from 'htmlparser2';
import { buildAstro } from './adapters/astro.mjs';
import { buildNuxt } from './adapters/nuxt.mjs';
import { buildVueSsg } from './adapters/vue-ssg.mjs';
import { buildStaticHtml } from './adapters/static-html.mjs';
import {
  STATIC_MODES,
  assertCommandOutput,
  resolveCommandOutput,
} from './modes.mjs';
import {
  DEFAULT_CONFIG,
  loadConfig,
  resolveOutputDirectory,
  validateConfig,
} from './config.mjs';
import { listFiles, relativePosix } from './files.mjs';
import { runGenerator } from './build.mjs';
import { optimizeOutput } from './optimize.mjs';
import { checkManifest } from './manifest.mjs';
import { manglingRequested, mangleOutput } from './mangle/run.mjs';
import { normalizeBasePath } from './base-path.mjs';

export { normalizeBasePath };
import { analyzeOutput } from './report.mjs';

export class DSBuildError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'DSBuildError';
    this.code = 'DS_BUILD_FAILED';
  }
}

export function defineConfig(config) {
  const merged = {
    ...DEFAULT_CONFIG,
    ...config,
    generator: { ...DEFAULT_CONFIG.generator, ...config?.generator },
    optimization: {
      ...DEFAULT_CONFIG.optimization,
      ...config?.optimization,
      html: {
        ...DEFAULT_CONFIG.optimization.html,
        ...config?.optimization?.html,
      },
      criticalCss: {
        ...DEFAULT_CONFIG.optimization.criticalCss,
        ...config?.optimization?.criticalCss,
      },
      compression: {
        ...DEFAULT_CONFIG.optimization.compression,
        ...config?.optimization?.compression,
      },
    },
  };
  return validateConfig(merged);
}

export function resolveConfig(projectRoot, configFile) {
  return loadConfig(projectRoot, configFile);
}

export async function build(projectRoot, config) {
  const resolved = config?.generator
    ? validateConfig(config)
    : await resolveConfig(projectRoot, config);
  try {
    if (resolved.mode === 'astro-ssg') {
      return await buildAstro(
        projectRoot,
        resolved.generator.outputDir,
        resolved.optimization,
        resolved.mangle,
      );
    }
    if (resolved.mode === 'nuxt-ssg') {
      return await buildNuxt(
        projectRoot,
        resolved.generator.outputDir,
        resolved.optimization,
        resolved.mangle,
      );
    }
    if (resolved.mode === 'vue-ssg') {
      return await buildVueSsg(
        projectRoot,
        resolved.generator.outputDir,
        resolved.optimization,
        resolved.vueSsg,
        resolved.mangle,
      );
    }
    if (resolved.mode === 'nuxt-build' && manglingRequested(resolved.mangle)) {
      throw new DSBuildError(
        'CSS class mangling needs HTML pages. nuxt-build output has none.',
      );
    }
    if (resolved.mode === 'static-html') {
      return await buildStaticHtml(
        projectRoot,
        resolved.generator.outputDir,
        resolved.optimization,
        resolved.staticHtml,
        resolved.mangle,
      );
    }
    await runGenerator(resolved.generator.command, projectRoot);
    const outputDir = await resolveCommandOutput(
      resolved.mode,
      resolved.generator.outputDir,
      () => resolveOutputDirectory(projectRoot, resolved.generator.outputDir),
    );
    if (resolved.mode && resolved.mode !== 'custom') {
      await assertCommandOutput(resolved.mode, outputDir);
    }
    const mangleReport = await mangleOutput(outputDir, resolved.mangle);
    const optimized = await optimizeOutput(outputDir, resolved.optimization, {
      projectRoot,
    });
    return mangleReport ? { ...optimized, mangle: mangleReport } : optimized;
  } catch (error) {
    throw new DSBuildError(error.message, { cause: error });
  }
}

export async function generate(projectRoot, config) {
  const resolved = config?.generator
    ? validateConfig(config)
    : await resolveConfig(projectRoot, config);
  if (!STATIC_MODES.includes(resolved.mode)) {
    throw new DSBuildError(
      'generate supports mode astro-ssg, nuxt-ssg, vue-ssg and static-html only.',
    );
  }
  return build(projectRoot, resolved);
}

export const analyze = analyzeOutput;

const VERIFIED_ELEMENTS = new Set([
  'a',
  'audio',
  'img',
  'link',
  'script',
  'source',
  'video',
]);

// URLs of a srcset value. As in the HTML standard, a URL ends at whitespace and may contain commas.
function srcsetUrls(value) {
  const urls = [];
  let rest = value;
  while ((rest = rest.replace(/^[\s,]+/, ''))) {
    const [url] = rest.match(/^\S+/);
    urls.push(url.replace(/,+$/, ''));
    rest = rest.slice(url.length);
    if (!url.endsWith(',')) rest = rest.replace(/^[^,]*/, '');
  }
  return urls;
}

function referencedUrls({ name, attribs }) {
  if (name === 'a') return [attribs.href];
  if (name === 'link')
    return [attribs.href, ...srcsetUrls(attribs.imagesrcset ?? '')];
  return [attribs.src, attribs.poster, ...srcsetUrls(attribs.srcset ?? '')];
}

export async function verify(outputDir, options = {}) {
  const root = await fs.realpath(outputDir);
  const files = await listFiles(root);
  const fileSet = new Set(files.map((file) => relativePosix(root, file)));
  const errors = [];
  const basePath = normalizeBasePath(options.basePath);
  for (const file of files.filter((entry) => /\.html?$/i.test(entry))) {
    const currentFile = relativePosix(root, file);
    const source = await fs.readFile(file, 'utf8');
    const document = parseDocument(source);
    const elements = DomUtils.findAll(
      (node) => VERIFIED_ELEMENTS.has(node.name),
      document.children,
    );
    for (const value of elements.flatMap(referencedUrls)) {
      if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) continue;
      let pathname;
      try {
        pathname = decodeURIComponent(
          new URL(
            value,
            `https://ds.invalid${basePath}/${encodeURI(currentFile)}`,
          ).pathname,
        );
      } catch {
        errors.push({
          file: relativePosix(root, file),
          value,
          reason: 'invalid URL',
        });
        continue;
      }
      if (pathname.split('/').includes('..')) {
        errors.push({
          file: relativePosix(root, file),
          value,
          reason: 'path traversal',
        });
        continue;
      }
      let rootRelative = pathname;
      if (basePath) {
        if (pathname === basePath || pathname.startsWith(`${basePath}/`)) {
          rootRelative = pathname.slice(basePath.length);
        } else {
          errors.push({
            file: currentFile,
            value,
            reason: `outside base path ${basePath}`,
          });
          continue;
        }
      }
      const candidate = path.posix.normalize(rootRelative.slice(1));
      const normalized = candidate === '.' ? '' : candidate.replace(/\/$/, '');
      const routeCandidates = [
        normalized || 'index.html',
        `${normalized}.html`,
        `${normalized}/index.html`,
      ];
      if (!routeCandidates.some((item) => fileSet.has(item))) {
        errors.push({
          file: relativePosix(root, file),
          value,
          reason: 'missing local resource',
        });
      }
    }
    if (
      options.strict &&
      /(?:https?:)?\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i.test(source)
    ) {
      errors.push({
        file: relativePosix(root, file),
        reason: 'development URL',
      });
    }
  }
  const result = { valid: errors.length === 0, files: files.length, errors };
  if (options.hashes) {
    const manifest = await checkManifest(root);
    result.hashes = manifest;
    if (!manifest.valid) result.valid = false;
  }
  return result;
}
