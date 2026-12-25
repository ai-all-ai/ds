import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseDocument, DomUtils } from 'htmlparser2';
import {
  hasProtectedFolder,
  resolvePlannedOutputDirectory,
} from '../config.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { listFiles, relativePosix } from '../files.mjs';
import { mangleAstroClasses } from '../mangle/classes.mjs';
import { manglingRequested } from '../mangle/run.mjs';
import { STAGE_PREFIX, withStagedOutput } from './staged-output.mjs';

// Resolve the consumer's toolchain so DS never installs another Vue runtime.
export async function buildAstro(projectRoot, outputDir, optimization, mangle) {
  const target = await resolvePlannedOutputDirectory(projectRoot, outputDir);
  const root = await fs.realpath(projectRoot);
  const relativeTarget = path.relative(root, target);
  if (
    hasProtectedFolder(relativeTarget, ['fixtures']) ||
    relativeTarget.split(path.sep).some((part) => part.startsWith(STAGE_PREFIX))
  ) {
    throw new Error(
      `Refusing to replace a protected project directory: ${relativeTarget}`,
    );
  }
  const require = createRequire(path.join(projectRoot, 'package.json'));
  let entry;
  try {
    entry = require.resolve('astro');
  } catch {
    throw new Error(
      'Astro mode requires astro in the project. Install astro and @astrojs/vue to render Vue components.',
    );
  }
  const { build } = await import(pathToFileURL(entry).href);
  return withStagedOutput(root, target, 'astro-ssg', async (stage) => {
    await build({ root: projectRoot, output: 'static', outDir: stage });
    const files = await listFiles(stage);
    if (!files.some((file) => file.endsWith('.html')))
      throw new Error('Astro generated no HTML pages.');
    const pages = [];
    for (const file of files.filter((entry) => entry.endsWith('.html'))) {
      const source = await fs.readFile(file, 'utf8');
      const document = parseDocument(source);
      const islands = DomUtils.findAll(
        (node) => node.name === 'astro-island',
        document.children,
      ).map(({ attribs }) => ({
        component: attribs['component-url'] ?? null,
        renderer: attribs['renderer-url'] ?? null,
        strategy: attribs.client ?? null,
        options: attribs.opts ? JSON.parse(attribs.opts) : {},
      }));
      pages.push({ path: relativePosix(stage, file), islands });
    }
    const mangleReport = manglingRequested(mangle)
      ? await mangleAstroClasses(stage, mangle)
      : undefined;
    const result = optimization
      ? await optimizeOutput(stage, optimization, { projectRoot: root })
      : undefined;
    return { ...result, islandManifest: pages, mangle: mangleReport };
  });
}
