import fs from 'node:fs/promises';
import path from 'node:path';
import { COMPRESSION_CONCURRENCY, FORMATS, isSidecar } from './compress.mjs';
import { isCompressible, listFiles, mapLimit } from './files.mjs';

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

export function analyzeOutput(outputDir) {
  return measureOutput(outputDir);
}

// knownSizes: file -> { gzip, brotli } sizes that were already computed for its current contents.
export async function measureOutput(outputDir, knownSizes = new Map()) {
  const allFiles = await listFiles(outputDir);
  const files = allFiles.filter((file) => !isSidecar(file));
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

  await mapLimit(files, COMPRESSION_CONCURRENCY, async (file) => {
    const contents = await fs.readFile(file);
    report.totalRawBytes += contents.byteLength;
    if (!isCompressible(file)) return;

    const known = knownSizes.get(file);
    const [gzipBytes, brotliBytes] = await Promise.all(
      FORMATS.map(
        async ({ name, compress }) =>
          known?.[name] ?? (await compress(contents)).byteLength,
      ),
    );
    const group = report.groups[groupFor(file)];
    group.files += 1;
    group.rawBytes += contents.byteLength;
    group.gzipBytes += gzipBytes;
    group.brotliBytes += brotliBytes;
    report.compressible.files += 1;
    report.compressible.rawBytes += contents.byteLength;
    report.compressible.gzipBytes += gzipBytes;
    report.compressible.brotliBytes += brotliBytes;
  });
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
