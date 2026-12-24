import fs from 'node:fs/promises';
import path from 'node:path';
import { resolvePlannedOutputDirectory } from '../config.mjs';
import { runGenerator } from '../build.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { listFiles } from '../files.mjs';
import { mangleOutput } from '../mangle/run.mjs';

async function findPackageRoot(projectRoot, expectedName) {
  let directory = projectRoot;
  while (directory !== path.dirname(directory)) {
    const candidate = path.join(directory, 'node_modules', expectedName);
    try {
      const packageDirectory = await fs.realpath(candidate);
      const metadata = JSON.parse(
        await fs.readFile(path.join(packageDirectory, 'package.json'), 'utf8'),
      );
      if (metadata.name === expectedName)
        return { directory: packageDirectory, metadata };
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    }
    directory = path.dirname(directory);
  }
  throw new Error(`Could not locate ${expectedName} package metadata.`);
}

const expectedOutput = '.output/public';

// path.normalize returns backslashes on Windows, so compare in POSIX form.
export function isNuxtOutput(outputDir) {
  return (
    path.posix.normalize(outputDir.replaceAll('\\', '/')).replace(/\/$/, '') ===
    expectedOutput
  );
}

export async function buildNuxt(projectRoot, outputDir, optimization, mangle) {
  if (!isNuxtOutput(outputDir)) {
    throw new Error(
      `Nuxt mode expects generator.outputDir to be ${expectedOutput}.`,
    );
  }
  const root = await fs.realpath(projectRoot);
  const target = await resolvePlannedOutputDirectory(root, outputDir);
  let nuxtPackage;
  try {
    nuxtPackage = await findPackageRoot(root, 'nuxt');
  } catch {
    throw new Error('Nuxt mode requires Nuxt installed in the project.');
  }
  const { directory, metadata } = nuxtPackage;
  const bin =
    typeof metadata.bin === 'string' ? metadata.bin : metadata.bin?.nuxt;
  if (!bin)
    throw new Error('The installed Nuxt package has no nuxt CLI entry.');
  const cliEntry = path.resolve(directory, bin);
  const temporary = await fs.mkdtemp(path.join(root, '.ds-nuxt-stage-'));
  const backup = path.join(temporary, 'previous');
  let hasBackup = false;
  let keepBackup = false;
  try {
    await fs.mkdir(path.dirname(target), { recursive: true });
    try {
      await fs.rename(target, backup);
      hasBackup = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await runGenerator([process.execPath, cliEntry, 'generate'], root);
      const files = await listFiles(target);
      if (!files.some((file) => file.endsWith('.html'))) {
        throw new Error('Nuxt generate produced no static HTML routes.');
      }
      const mangleReport = await mangleOutput(target, mangle);
      const result = await optimizeOutput(target, optimization, {
        projectRoot: root,
      });
      return mangleReport ? { ...result, mangle: mangleReport } : result;
    } catch (error) {
      if (hasBackup) {
        try {
          await fs.rm(target, { recursive: true, force: true });
          await fs.mkdir(path.dirname(target), { recursive: true });
          await fs.rename(backup, target);
          hasBackup = false;
        } catch (restoreError) {
          keepBackup = true;
          throw new AggregateError(
            [error, restoreError],
            `Nuxt generation failed and the previous output could not be restored. It remains at ${backup}`,
          );
        }
      }
      throw error;
    }
  } finally {
    if (!keepBackup) await fs.rm(temporary, { recursive: true, force: true });
  }
}
