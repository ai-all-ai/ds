import fs from 'node:fs/promises';
import path from 'node:path';

const COMPRESSIBLE_EXTENSIONS = new Set([
  '.css',
  '.cjs',
  '.html',
  '.htm',
  '.js',
  '.json',
  '.map',
  '.mjs',
  '.svg',
  '.txt',
  '.wasm',
  '.webmanifest',
  '.xml',
]);

export async function listFiles(root, current = root, files = []) {
  const entries = await fs.readdir(current, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) await listFiles(root, absolute, files);
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

export function isCompressible(file) {
  return COMPRESSIBLE_EXTENSIONS.has(path.extname(file).toLowerCase());
}

export function relativePosix(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}
