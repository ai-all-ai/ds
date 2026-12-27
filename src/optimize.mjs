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
import {
  exists,
  isHtml,
  listFiles,
  relativePosix,
  isCompressible,
  mapLimit,
} from './files.mjs';
import { COMPRESSION_CONCURRENCY, FORMATS, isSidecar } from './compress.mjs';
import { measureOutput } from './report.mjs';
import { writeManifest } from './manifest.mjs';
import { writeDeployFiles } from './deploy.mjs';
import { PurgeCSS } from 'purgecss';
import browserslist from 'browserslist';
import {
  transform as lightningTransform,
  browserslistToTargets,
} from 'lightningcss';

async function writeAtomic(file, contents) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, contents);
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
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
  const htmlFiles = files.filter(isHtml);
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

export async function optimizeCssExtensions(root, cssPurge, cssTargets, cache) {
  const result = {
    purge: { files: 0, savedBytes: 0 },
    targets: { files: 0, savedBytes: 0 },
  };
  if (!cssPurge?.enabled && !cssTargets?.enabled) return result;
  const files = await listFiles(root);
  const cssFiles = files.filter(
    (file) => path.extname(file).toLowerCase() === '.css',
  );
  if (!cssFiles.length) return result;

  let content = [];
  let contentHash = '';
  if (cssPurge?.enabled) {
    for (const file of files) {
      const extension = path.extname(file).toLowerCase();
      if (
        ![
          '.html',
          '.htm',
          '.js',
          '.mjs',
          '.vue',
          '.astro',
          '.jsx',
          '.tsx',
        ].includes(extension)
      )
        continue;
      content.push({
        raw: await fs.readFile(file, 'utf8'),
        extension: extension.slice(1),
      });
    }
    contentHash = cache
      ? cacheKey('purge-content', JSON.stringify(content))
      : '';
  }

  for (const file of cssFiles) {
    const original = await fs.readFile(file, 'utf8');
    let code = original;
    let purgeSaved = 0;
    if (cssPurge.enabled) {
      const purgeKey = cache
        ? cacheKey(
            'css-purge',
            JSON.stringify(cssPurge.safelist),
            original,
            contentHash,
          )
        : null;
      let purged = cache ? await cache.get(purgeKey) : null;
      if (!purged) {
        const purgeResults = await new PurgeCSS().purge({
          content,
          css: [{ raw: original, file }],
          safelist: { standard: cssPurge.safelist },
        });
        purged = Buffer.from(purgeResults[0]?.css ?? original);
        if (cache) await cache.set(purgeKey, purged);
      }
      code = purged.toString('utf8');
      purgeSaved = Buffer.byteLength(original) - Buffer.byteLength(code);
      if (purgeSaved > 0) {
        result.purge.files += 1;
        result.purge.savedBytes += purgeSaved;
      }
    }

    if (cssTargets.enabled) {
      const targetKey = cache
        ? cacheKey('css-targets', JSON.stringify(cssTargets.browsers), code)
        : null;
      let targeted = cache ? await cache.get(targetKey) : null;
      if (!targeted) {
        const targets = browserslistToTargets(
          browserslist(cssTargets.browsers),
        );
        const transformed = lightningTransform({
          filename: file,
          code: Buffer.from(code),
          targets,
          minify: true,
        });
        targeted = transformed.code;
        if (cache) await cache.set(targetKey, targeted);
      }
      const next = targeted.toString('utf8');
      const targetSaved = Buffer.byteLength(code) - Buffer.byteLength(next);
      if (targetSaved > 0) {
        result.targets.files += 1;
        result.targets.savedBytes += targetSaved;
        code = next;
      }
    }

    if (code !== original) await writeAtomic(file, code);
  }
  return result;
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

// True when a sidecar exists and does not unpack to the current contents of its file. Class
// mangling, minification or critical CSS may have changed the file after it was compressed.
async function isStaleSidecar(sidecar, contents, decompress) {
  if (!(await exists(sidecar))) return false;
  try {
    return !contents.equals(await decompress(await fs.readFile(sidecar)));
  } catch {
    return true;
  }
}

// Writes the enabled sidecars. With an algorithm switched off, only a stale sidecar that is
// already there is rewritten. Returns the compressed sizes so the report does not repeat the work.
async function writeCompressionSidecars(files, compression, cache) {
  const counts = { gzip: 0, brotli: 0 };
  const sizes = new Map();
  await mapLimit(
    files.filter(isCompressible),
    COMPRESSION_CONCURRENCY,
    async (file) => {
      const contents = await fs.readFile(file);
      const size = {};
      for (const sidecar of FORMATS) {
        const target = `${file}${sidecar.extension}`;
        if (
          !compression[sidecar.name] &&
          !(await isStaleSidecar(target, contents, sidecar.decompress))
        )
          continue;
        const key = cache
          ? cacheKey(sidecar.name, sidecar.level, contents)
          : null;
        let compressed = key ? await cache.get(key) : null;
        if (!compressed) {
          compressed = await sidecar.compress(contents);
          if (key) await cache.set(key, compressed);
        }
        await writeAtomic(target, compressed);
        counts[sidecar.name] += 1;
        size[sidecar.name] = compressed.byteLength;
      }
      sizes.set(file, size);
    },
  );
  return { gzipCount: counts.gzip, brotliCount: counts.brotli, sizes };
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
  const cssExtensions = await optimizeCssExtensions(
    outputDir,
    optimization.cssPurge,
    optimization.cssTargets,
    cache,
  );
  const { htmlFiles, changedFiles } = await optimizeHtml(
    outputDir,
    optimization,
  );
  const files = await listFiles(outputDir);
  const compressed = await writeCompressionSidecars(
    files.filter((file) => !isSidecar(file)),
    optimization.compression,
    cache,
  );
  const deployFiles = await writeDeployFiles(outputDir, optimization.deploy);
  const report = await measureOutput(outputDir, compressed.sizes);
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
    cssExtensions,
    manifestFiles: manifest.files,
    deployFiles,
    cache: cacheStore.stats,
  };
}
