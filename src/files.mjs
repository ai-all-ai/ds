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

/** Runs task for every item, at most limit at a time. Results keep the order of the items. */
export async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}

export function isHtml(file) {
  return /\.html?$/i.test(file);
}

export async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

/** True when child is parent itself or lies below it. Both paths must be absolute. */
export function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}
