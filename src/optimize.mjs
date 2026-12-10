import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import Beasties from 'beasties';
import {
  transform as esbuildTransform,
  version as esbuildVersion,
} from 'esbuild';
import { cacheKey, createCache } from './cache.mjs';
import { minify as minifyHtml } from 'html-minifier-terser';
import { listFiles, relativePosix, isCompressible } from './files.mjs';
import { analyzeOutput } from './report.mjs';
import { writeManifest } from './manifest.mjs';
import { writeDeployFiles } from './deploy.mjs';
import { promisify } from 'node:util';
import {
  brotliCompress as brotliCompressCallback,
  constants as zlibConstants,
  gzip as gzipCallback,
} from 'node:zlib';

const gzip = promisify(gzipCallback);
const brotliCompress = promisify(brotliCompressCallback);

async function writeAtomic(file, contents) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, contents);
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function validateCriticalRoutes(root, routes, htmlFiles) {
  const available = new Set(htmlFiles.map((file) => relativePosix(root, file)));
  for (const route of routes) {
    if (!available.has(route)) {
      throw new Error(
        `Critical CSS route does not exist in the output: ${route}`,
      );
    }
  }
}

async function optimizeHtml(root, config) {
  const files = await listFiles(root);
  const htmlFiles = files.filter((file) =>
    ['.html', '.htm'].includes(path.extname(file).toLowerCase()),
  );
  const critical = config.criticalCss;
  if (critical.enabled)
    validateCriticalRoutes(root, critical.routes, htmlFiles);

  const criticalRoutes = new Set(critical.routes);
  const beasties = critical.enabled
    ? new Beasties({
        path: root,
        publicPath: '/',
        allowRules: critical.allowRules,
        compress: true,
        preload: critical.preload,
        pruneSource: false,
      })
    : null;
  const pendingWrites = [];
  const changedFiles = new Set();

  for (const file of htmlFiles) {
    const original = await fs.readFile(file, 'utf8');
    let output = original;
    if (beasties && criticalRoutes.has(relativePosix(root, file))) {
      output = await beasties.process(output);
    }
    if (config.html.minify) {
      output = await minifyHtml(output, {
        collapseWhitespace: true,
        conservativeCollapse: true,
        // without this the minifier writes disabled="disabled": every boolean attribute would grow the page
        collapseBooleanAttributes: true,
        removeComments: false,
        minifyCSS: false,
        minifyJS: false,
        removeOptionalTags: false,
      });
    }
    if (output !== original) {
      pendingWrites.push([file, output]);
      changedFiles.add(file);
    }
  }

  for (const [file, contents] of pendingWrites)
    await writeAtomic(file, contents);
  return { htmlFiles: htmlFiles.length, changedFiles };
}

// True for files that are ES modules: .mjs, or .js with a top-level import or export.
function isEsModule(source, file) {
  if (file.endsWith('.mjs')) return true;
  return /^\s*(?:import\s*[\w{*'"]|export\s+(?:default|const|let|var|function|class|async|\{|\*))/m.test(
    source,
  );
}

// Minify standalone CSS and JS files. Never increases a file: if the minified
// output is not smaller, the original file is kept. Files with a source map
// reference are left unchanged. JS identifiers are left alone unless
// assets.shortenModuleNames is on, and then only inside ES modules.
export async function minifyAssets(root, assets, cache) {
  const result = {
    css: { files: 0, savedBytes: 0 },
    js: { files: 0, savedBytes: 0 },
  };
  if (!assets || (!assets.minifyCss && !assets.minifyJs)) return result;
  const files = await listFiles(root);
  for (const file of files) {
    const extension = path.extname(file).toLowerCase();
    const kind =
      extension === '.css' && assets.minifyCss
        ? 'css'
        : (extension === '.js' || extension === '.mjs') && assets.minifyJs
          ? 'js'
          : null;
    if (!kind || file.endsWith('.min.js') || file.endsWith('.min.css'))
      continue;
    const original = await fs.readFile(file, 'utf8');
    // Names are shortened only in ES modules. Their top-level names are private to the
    // module (exports keep their names), so renaming cannot break other files. Classic
    // scripts share global names, so they never get renamed.
    const shorten =
      kind === 'js' && assets.shortenModuleNames && isEsModule(original, file);
    const key = cache
      ? cacheKey('minify', kind, shorten, esbuildVersion, original)
      : null;
    const cached = key ? await cache.get(key) : null;
    let code;
    if (cached) {
      code = cached.toString('utf8');
    } else {
      ({ code } = await esbuildTransform(original, {
        loader: kind,
        format: shorten ? 'esm' : undefined,
        minifyWhitespace: true,
        minifySyntax: true,
        minifyIdentifiers: shorten,
        legalComments: 'none',
        charset: 'utf8',
      }));
      if (key) await cache.set(key, code);
    }
    // A file that points to a source map keeps its original layout, so the map stays valid.
    if (/sourceMappingURL=/.test(original)) continue;
    if (Buffer.byteLength(code) >= Buffer.byteLength(original)) continue;
    await writeAtomic(file, code);
    result[kind].files += 1;
    result[kind].savedBytes +=
      Buffer.byteLength(original) - Buffer.byteLength(code);
  }
  return result;
}

async function writeCompressionSidecars(
  root,
  files,
  changedFiles,
  compression,
  cache,
) {
  let gzipCount = 0;
  let brotliCount = 0;

  for (const file of files) {
    if (!isCompressible(file)) continue;
    const shouldRefresh = changedFiles.has(file);
    const gzipPath = `${file}.gz`;
    const brotliPath = `${file}.br`;
    const writeGzip =
      compression.gzip || (shouldRefresh && (await exists(gzipPath)));
    const writeBrotli =
      compression.brotli || (shouldRefresh && (await exists(brotliPath)));
    if (!writeGzip && !writeBrotli) continue;

    const contents = await fs.readFile(file);
    if (writeGzip) {
      const key = cache ? cacheKey('gzip', 9, contents) : null;
      let compressed = key ? await cache.get(key) : null;
      if (!compressed) {
        compressed = await gzip(contents, {
          level: zlibConstants.Z_BEST_COMPRESSION,
        });
        if (key) await cache.set(key, compressed);
      }
      await writeAtomic(gzipPath, compressed);
      gzipCount += 1;
    }
    if (writeBrotli) {
      const key = cache ? cacheKey('brotli', 11, contents) : null;
      let compressed = key ? await cache.get(key) : null;
      if (!compressed) {
        compressed = await brotliCompress(contents, {
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
        });
        if (key) await cache.set(key, compressed);
      }
      await writeAtomic(brotliPath, compressed);
      brotliCount += 1;
    }
  }
  return { gzipCount, brotliCount };
}

// Budgets are total gzip sizes per file group across the whole output, in KiB.
// A budget that is exceeded fails the build before the output is replaced.
export function checkBudgets(report, budgets) {
  const violations = [];
  for (const [key, group] of [
    ['javascriptGzipKb', report.groups.javascript],
    ['cssGzipKb', report.groups.css],
  ]) {
    const limit = budgets?.[key];
    if (limit === null || limit === undefined) continue;
    const actual = group.gzipBytes / 1024;
    if (actual > limit) {
      violations.push(
        `${key.replace('GzipKb', '')} gzip ${actual.toFixed(1)} KiB exceeds budget ${limit} KiB`,
      );
    }
  }
  return violations;
}

export async function optimizeOutput(outputDir, optimization, context = {}) {
  const cacheStore = createCache(optimization.cache, context);
  const cache = cacheStore.stats.enabled ? cacheStore : null;
  const initialFiles = await listFiles(outputDir);
  const assets = await minifyAssets(outputDir, optimization.assets, cache);
  const { htmlFiles, changedFiles } = await optimizeHtml(
    outputDir,
    optimization,
  );
  const files = await listFiles(outputDir);
  const compressed = await writeCompressionSidecars(
    outputDir,
    files.filter((file) => !file.endsWith('.gz') && !file.endsWith('.br')),
    changedFiles,
    optimization.compression,
    cache,
  );
  const deployFiles = await writeDeployFiles(outputDir, optimization.deploy);
  const report = await analyzeOutput(outputDir);
  const violations = checkBudgets(report, optimization.budgets);
  if (violations.length > 0) {
    throw new Error(`Performance budget exceeded: ${violations.join('; ')}.`);
  }
  const manifest =
    optimization.manifest === false
      ? { files: 0 }
      : await writeManifest(outputDir);
  return {
    htmlFiles,
    changedHtmlFiles: changedFiles.size,
    criticalCssFiles: optimization.criticalCss.enabled
      ? optimization.criticalCss.routes.length
      : 0,
    gzipFiles: compressed.gzipCount,
    brotliFiles: compressed.brotliCount,
    addedOrUpdatedSidecars: compressed.gzipCount + compressed.brotliCount,
    report,
    initialFileCount: initialFiles.length,
    assets,
    manifestFiles: manifest.files,
    deployFiles,
    cache: cacheStore.stats,
  };
}
