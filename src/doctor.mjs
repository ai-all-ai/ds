import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { checkStaticCompatibility } from './compat.mjs';

export async function doctor(projectRoot = process.cwd()) {
  const require = createRequire(path.join(projectRoot, 'package.json'));
  const versions = {};
  for (const name of ['astro', '@astrojs/vue', 'vue', 'vite', 'nuxt']) {
    try {
      let directory = path.dirname(require.resolve(name));
      versions[name] = null;
      while (directory !== path.dirname(directory)) {
        try {
          const metadata = JSON.parse(
            await fs.readFile(path.join(directory, 'package.json'), 'utf8'),
          );
          if (metadata.name === name) {
            versions[name] = metadata.version;
            break;
          }
        } catch (error) {
          if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
        }
        directory = path.dirname(directory);
      }
    } catch (error) {
      if (
        error.code !== 'MODULE_NOT_FOUND' &&
        error.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED'
      )
        throw error;
      versions[name] = null;
    }
  }
  const frameworks = ['astro', 'nuxt'].filter((name) => versions[name]);
  const locks = [];
  for (const [file, name] of [
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
    ['package-lock.json', 'npm'],
  ]) {
    try {
      await fs.access(path.join(projectRoot, file));
      locks.push(name);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const compatibility = [];
  if (versions.nuxt) {
    compatibility.push(
      ...(await checkStaticCompatibility(projectRoot, 'nuxt-ssg')).map(
        (item) => ({ ...item, mode: 'nuxt-ssg' }),
      ),
    );
  }
  if (versions.astro) {
    compatibility.push(
      ...(await checkStaticCompatibility(projectRoot, 'astro-ssg')).map(
        (item) => ({ ...item, mode: 'astro-ssg' }),
      ),
    );
  }
  return {
    compatibility,
    node: process.version,
    platform: process.platform,
    project: path.basename(projectRoot),
    packageManager: locks.length === 1 ? locks[0] : 'unknown',
    framework:
      frameworks.length === 1
        ? frameworks[0]
        : frameworks.length > 1
          ? 'ambiguous'
          : versions.vite && versions.vue
            ? 'vue-vite'
            : 'unknown',
    ...versions,
    warnings: [
      ...(locks.length > 1
        ? ['Multiple package-manager lockfiles detected.']
        : []),
      ...(frameworks.length > 1
        ? ['Multiple framework toolchains detected.']
        : []),
    ],
  };
}
