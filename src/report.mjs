import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  brotliCompress as brotliCompressCallback,
  constants as zlibConstants,
  gzip as gzipCallback,
} from 'node:zlib';
import { isCompressible, listFiles } from './files.mjs';

const gzip = promisify(gzipCallback);
const brotliCompress = promisify(brotliCompressCallback);

function groupFor(file) {
  switch (path.extname(file).toLowerCase()) {
    case '.html':
    case '.htm':
      return 'html';
    case '.css':
      return 'css';
    case '.js':
    case '.mjs':
    case '.cjs':
      return 'javascript';
    default:
      return 'other';
  }
}

function emptyGroup() {
  return { files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 };
}

export async function analyzeOutput(outputDir) {
  const allFiles = await listFiles(outputDir);
  const files = allFiles.filter(
    (file) => !file.endsWith('.gz') && !file.endsWith('.br'),
  );
  const report = {
    fileCount: files.length,
    totalRawBytes: 0,
    compressible: {
      files: 0,
      rawBytes: 0,
      gzipBytes: 0,
      brotliBytes: 0,
    },
    groups: {
      html: emptyGroup(),
      css: emptyGroup(),
      javascript: emptyGroup(),
      other: emptyGroup(),
    },
  };

  for (const file of files) {
    const contents = await fs.readFile(file);
    report.totalRawBytes += contents.byteLength;
    if (!isCompressible(file)) continue;

    const gzipContents = await gzip(contents, {
      level: zlibConstants.Z_BEST_COMPRESSION,
    });
    const brotliContents = await brotliCompress(contents, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
    });
    const group = report.groups[groupFor(file)];
    group.files += 1;
    group.rawBytes += contents.byteLength;
    group.gzipBytes += gzipContents.byteLength;
    group.brotliBytes += brotliContents.byteLength;
    report.compressible.files += 1;
    report.compressible.rawBytes += contents.byteLength;
    report.compressible.gzipBytes += gzipContents.byteLength;
    report.compressible.brotliBytes += brotliContents.byteLength;
  }
  return report;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

export function formatReport(report, outputDir) {
  const lines = [
    `Output: ${outputDir}`,
    `Files: ${report.fileCount} (${formatBytes(report.totalRawBytes)} raw total)`,
    '',
    'Compressible assets             Raw       Gzip    Brotli',
  ];
  for (const [name, group] of Object.entries(report.groups)) {
    if (group.files === 0) continue;
    lines.push(
      `${name.padEnd(27)} ${formatBytes(group.rawBytes).padStart(9)} ${formatBytes(group.gzipBytes).padStart(9)} ${formatBytes(group.brotliBytes).padStart(9)}`,
    );
  }
  lines.push(
    `${'Total'.padEnd(27)} ${formatBytes(report.compressible.rawBytes).padStart(9)} ${formatBytes(report.compressible.gzipBytes).padStart(9)} ${formatBytes(report.compressible.brotliBytes).padStart(9)}`,
  );
  return lines.join('\n');
}
