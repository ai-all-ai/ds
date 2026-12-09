import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseDocument, DomUtils } from 'htmlparser2';
import { resolvePlannedOutputDirectory } from '../config.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { listFiles, relativePosix } from '../files.mjs';
import { mangleAstroClasses } from '../mangle/classes.mjs';

// Resolve the consumer's toolchain so DS never installs another Vue runtime.
export async function buildAstro(projectRoot, outputDir, optimization, mangle) {
  const target = await resolvePlannedOutputDirectory(projectRoot, outputDir);
  const root = await fs.realpath(projectRoot);
  const relativeTarget = path.relative(root, target);
  const targetParts = relativeTarget.split(path.sep);
  const protectedDirectories = new Set([
    '.git',
    'node_modules',
    'src',
    'pages',
    'components',
    'server',
    'public',
    'fixtures',
  ]);
  if (
    targetParts.some((part) => protectedDirectories.has(part)) ||
    targetParts.some((part) => part.startsWith('.ds-stage-'))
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
  const temporary = await fs.mkdtemp(path.join(root, '.ds-stage-'));
  const stage = path.join(temporary, 'site');
  const backup = path.join(temporary, 'previous');
  let moved = false;
  let keepBackup = false;
  try {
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
    const mangleReport =
      mangle && ['advanced', 'aggressive', 'audit'].includes(mangle.mode)
        ? await mangleAstroClasses(stage, mangle)
        : undefined;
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
    try {
      await fs.rename(stage, target);
    } catch (error) {
      if (moved) {
        try {
          await fs.rename(backup, target);
        } catch (restoreError) {
          keepBackup = true;
          throw new AggregateError(
            [error, restoreError],
            `Build failed and the previous output could not be restored. It remains at ${backup}`,
          );
        }
      }
      throw error;
    }
    return result
      ? { ...result, islandManifest: pages, mangle: mangleReport }
      : { islandManifest: pages, mangle: mangleReport };
  } finally {
    if (keepBackup) {
      await fs.rm(stage, { recursive: true, force: true });
    } else {
      await fs.rm(temporary, { recursive: true, force: true });
    }
  }
}
