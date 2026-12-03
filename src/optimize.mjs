import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import Beasties from 'beasties';
import { minify as minifyHtml } from 'html-minifier-terser';
import { listFiles, relativePosix, isCompressible } from './files.mjs';
import { analyzeOutput } from './report.mjs';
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

async function writeCompressionSidecars(
  root,
  files,
  changedFiles,
  compression,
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
      const compressed = await gzip(contents, {
        level: zlibConstants.Z_BEST_COMPRESSION,
      });
      await writeAtomic(gzipPath, compressed);
      gzipCount += 1;
    }
    if (writeBrotli) {
      const compressed = await brotliCompress(contents, {
        params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
      });
      await writeAtomic(brotliPath, compressed);
      brotliCount += 1;
    }
  }
  return { gzipCount, brotliCount };
}

export async function optimizeOutput(outputDir, optimization) {
  const initialFiles = await listFiles(outputDir);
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
  );
  return {
    htmlFiles,
    changedHtmlFiles: changedFiles.size,
    criticalCssFiles: optimization.criticalCss.enabled
      ? optimization.criticalCss.routes.length
      : 0,
    gzipFiles: compressed.gzipCount,
    brotliFiles: compressed.brotliCount,
    addedOrUpdatedSidecars: compressed.gzipCount + compressed.brotliCount,
    report: await analyzeOutput(outputDir),
    initialFileCount: initialFiles.length,
  };
}
