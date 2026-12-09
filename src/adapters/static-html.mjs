import fs from 'node:fs/promises';
import path from 'node:path';
import { resolvePlannedOutputDirectory } from '../config.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { listFiles } from '../files.mjs';
import { mangleOutput } from '../mangle/run.mjs';

// static-html adapter: the project already contains finished HTML, CSS and JS in
// one folder. DS copies that folder into a staging directory, optimizes the copy
// and swaps it into the output directory. The source folder is never modified.

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  );
}

export async function buildStaticHtml(
  projectRoot,
  outputDir,
  optimization,
  staticHtml,
  mangle,
) {
  const root = await fs.realpath(projectRoot);
  const target = await resolvePlannedOutputDirectory(root, outputDir);
  const source = path.resolve(root, staticHtml.sourceDir);
  if (!inside(root, source) || source === root) {
    throw new Error(
      'staticHtml.sourceDir must be a folder inside the project, not the project root.',
    );
  }
  let realSource;
  try {
    realSource = await fs.realpath(source);
  } catch {
    throw new Error(
      `static-html source folder not found: ${staticHtml.sourceDir}`,
    );
  }
  if (!inside(root, realSource)) {
    throw new Error(
      'staticHtml.sourceDir must not resolve outside the project.',
    );
  }
  if (inside(realSource, target) || inside(target, realSource)) {
    throw new Error(
      'staticHtml.sourceDir and generator.outputDir must not contain each other.',
    );
  }
  const sourceFiles = await listFiles(realSource);
  if (!sourceFiles.some((file) => /\.html?$/i.test(file))) {
    throw new Error(
      `static-html source folder ${staticHtml.sourceDir} contains no .html files.`,
    );
  }

  const temporary = await fs.mkdtemp(path.join(root, '.ds-static-stage-'));
  const stage = path.join(temporary, 'site');
  const backup = path.join(temporary, 'previous');
  let moved = false;
  let keepBackup = false;
  try {
    await fs.cp(realSource, stage, { recursive: true, dereference: false });
    const mangleReport = await mangleOutput(stage, mangle);
    const result = optimization
      ? await optimizeOutput(stage, optimization, { projectRoot: root })
      : undefined;
    await fs.mkdir(path.dirname(target), { recursive: true });
    try {
      await fs.rename(target, backup);
      moved = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await fs.rename(stage, target);
    return {
      ...(result ?? {}),
      ...(mangleReport ? { mangle: mangleReport } : {}),
      sourceFiles: sourceFiles.length,
    };
  } catch (error) {
    if (moved) {
      try {
        await fs.rm(target, { recursive: true, force: true });
        await fs.rename(backup, target);
        moved = false;
      } catch (restoreError) {
        keepBackup = true;
        throw new AggregateError(
          [error, restoreError],
          `static-html failed and the previous output could not be restored. It remains at ${backup}`,
        );
      }
    }
    throw error;
  } finally {
    if (!keepBackup) await fs.rm(temporary, { recursive: true, force: true });
  }
}
