import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

// Optional content-addressed cache for the two slow, pure steps of optimization:
// esbuild minification and gzip/Brotli compression. A key is the SHA-256 of the step
// name, its settings, the tool version and the input bytes, so a changed file, setting
// or tool version is always a miss. This is not an incremental build: the generator
// still runs in full and every file is still read and hashed.

export const DEFAULT_CACHE_DIR = 'node_modules/.cache/ds';

export function resolveCacheDirectory(projectRoot, dir) {
  const root = path.resolve(projectRoot);
  const resolved = path.resolve(root, dir);
  if (resolved === root || !resolved.startsWith(root + path.sep)) {
    throw new Error(
      `optimization.cache.dir must stay inside the project: ${dir}`,
    );
  }
  return resolved;
}

export function cacheKey(...parts) {
  const hash = createHash('sha256');
  for (const part of parts) {
    hash.update(Buffer.isBuffer(part) ? part : String(part));
    hash.update('\0');
  }
  return hash.digest('hex');
}

/** Returns an object with get/set/stats. When disabled, every get misses and set does nothing. */
export function createCache(settings, context = {}) {
  const stats = { enabled: Boolean(settings?.enabled), hits: 0, misses: 0 };
  if (!stats.enabled) {
    return { stats, get: async () => null, set: async () => {} };
  }
  const dir = resolveCacheDirectory(
    context.projectRoot ?? process.cwd(),
    settings.dir ?? DEFAULT_CACHE_DIR,
  );
  const fileFor = (key) => path.join(dir, key.slice(0, 2), key);
  return {
    stats,
    async get(key) {
      try {
        const value = await fs.readFile(fileFor(key));
        stats.hits += 1;
        return value;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        stats.misses += 1;
        return null;
      }
    },
    async set(key, value) {
      const file = fileFor(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await fs.writeFile(temporary, value);
      await fs.rename(temporary, file);
    },
  };
}
