import fs from 'node:fs/promises';
import path from 'node:path';
import {
  assertNotSourceFolder,
  resolvePlannedOutputDirectory,
} from '../config.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { isHtml, isInside, listFiles } from '../files.mjs';
import { mangleOutput } from '../mangle/run.mjs';
import { withStagedOutput } from './staged-output.mjs';

// static-html adapter: the project already contains finished HTML, CSS and JS in
// one folder. DS copies that folder into a staging directory, optimizes the copy
// and swaps it into the output directory. The source folder is never modified.

export async function buildStaticHtml(
  projectRoot,
  outputDir,
  optimization,
  staticHtml,
  mangle,
) {
  const root = await fs.realpath(projectRoot);
  const target = await resolvePlannedOutputDirectory(root, outputDir);
  assertNotSourceFolder(root, target);
  const source = path.resolve(root, staticHtml.sourceDir);
  if (!isInside(root, source) || source === root) {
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
  if (!isInside(root, realSource)) {
    throw new Error(
      'staticHtml.sourceDir must not resolve outside the project.',
    );
  }
  if (isInside(realSource, target) || isInside(target, realSource)) {
    throw new Error(
      'staticHtml.sourceDir and generator.outputDir must not contain each other.',
    );
  }
  const sourceFiles = await listFiles(realSource);
  if (!sourceFiles.some(isHtml)) {
    throw new Error(
      `static-html source folder ${staticHtml.sourceDir} contains no .html files.`,
    );
  }

  return withStagedOutput(root, target, 'static-html', async (stage) => {
    await fs.cp(realSource, stage, { recursive: true, dereference: false });
    const mangleReport = await mangleOutput(stage, mangle);
    const result = optimization
      ? await optimizeOutput(stage, optimization, { projectRoot: root })
      : undefined;
    return {
      ...(result ?? {}),
      ...(mangleReport ? { mangle: mangleReport } : {}),
      sourceFiles: sourceFiles.length,
    };
  });
}
