import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DomUtils, parseDocument } from 'htmlparser2';
import { resolvePlannedOutputDirectory } from '../config.mjs';
import { optimizeOutput } from '../optimize.mjs';
import { mangleOutput } from '../mangle/run.mjs';

// Vue SSG adapter. DS does not depend on Vue. The project's entry module
// imports vue/server-renderer itself and exports:
//   routes: string[] | () => string[] | Promise<string[]>   (absolute paths, e.g. "/about")
//   render(path): string | Promise<string>                   (complete HTML document)
// Routes are written as static files; there is no SPA fallback.

const ROUTE_PATTERN = /^\/[^?#\\]*$/;

function normalizeRoute(route) {
  if (typeof route !== 'string' || !ROUTE_PATTERN.test(route)) {
    throw new Error(`vue-ssg route must be an absolute path: ${String(route)}`);
  }
  if (route.split('/').some((part) => part === '..')) {
    throw new Error(`vue-ssg route must not contain "..": ${route}`);
  }
  return route;
}

function routeToFile(route) {
  if (route === '/404') return '404.html';
  const clean = route.replace(/^\/+|\/+$/g, '');
  return clean ? path.posix.join(clean, 'index.html') : 'index.html';
}

// Internal links worth following: absolute paths without a file extension.
// Query strings and fragments are dropped; external and protocol-relative URLs are ignored.
function extractLinks(html) {
  const links = [];
  const anchors = DomUtils.findAll(
    (node) => node.name === 'a' && typeof node.attribs?.href === 'string',
    parseDocument(html).children,
  );
  for (const { attribs } of anchors) {
    const href = attribs.href.trim();
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    const route = href.replace(/[?#].*$/, '');
    if (!ROUTE_PATTERN.test(route) || route.split('/').includes('..')) continue;
    const last = route.split('/').pop();
    if (last.includes('.')) continue;
    links.push(route);
  }
  return links;
}

function assertPrerendered(route, html) {
  if (typeof html !== 'string' || !/<html[\s>]/i.test(html)) {
    throw new Error(
      `vue-ssg render("${route}") must return a full HTML document.`,
    );
  }
  if (/<div id="(app|root)">\s*<\/div>/i.test(html)) {
    throw new Error(
      `vue-ssg render("${route}") returned an empty client shell (SPA fallback). Render the page on the server.`,
    );
  }
  // The title and meta tags are not page content: only the body counts.
  const body = html.replace(/<head[\s\S]*?<\/head>/i, '');
  const text = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
  if (!text) {
    throw new Error(`vue-ssg render("${route}") produced no visible content.`);
  }
}

export async function buildVueSsg(
  projectRoot,
  outputDir,
  optimization,
  vueSsg,
  mangle,
) {
  const root = await fs.realpath(projectRoot);
  const target = await resolvePlannedOutputDirectory(root, outputDir);
  const entryFile = path.resolve(root, vueSsg.entry);
  if (!entryFile.startsWith(root + path.sep)) {
    throw new Error('vueSsg.entry must stay inside the project.');
  }
  try {
    await fs.access(entryFile);
  } catch {
    throw new Error(
      `vue-ssg entry not found: ${vueSsg.entry}. Create a module that exports routes and render(path).`,
    );
  }
  // Fresh module instance per build, so repeated API builds see edited routes.
  const entry = await import(
    `${pathToFileURL(entryFile).href}?ds=${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  if (typeof entry.render !== 'function') {
    throw new Error(`vue-ssg entry ${vueSsg.entry} must export render(path).`);
  }
  const listed =
    typeof entry.routes === 'function' ? await entry.routes() : entry.routes;
  if (!Array.isArray(listed) || listed.length === 0) {
    throw new Error(
      `vue-ssg entry ${vueSsg.entry} must export a non-empty routes list.`,
    );
  }
  const routes = [...new Set(listed.map(normalizeRoute))];

  const temporary = await fs.mkdtemp(path.join(root, '.ds-vue-stage-'));
  const stage = path.join(temporary, 'site');
  const backup = path.join(temporary, 'previous');
  let moved = false;
  let keepBackup = false;
  try {
    await fs.mkdir(stage, { recursive: true });
    const crawl = vueSsg.crawl ?? { enabled: false, maxPages: 100 };
    const queue = routes.map((route) => ({ route, explicit: true }));
    const seen = new Set(routes.map(routeToFile));
    const rendered = [];
    const discovered = new Set();
    const skipped = new Map();
    for (let index = 0; index < queue.length; index += 1) {
      const { route, explicit } = queue[index];
      let html;
      try {
        html = await entry.render(route);
        assertPrerendered(route, html);
      } catch (error) {
        if (explicit) throw error;
        discovered.delete(route);
        skipped.set(route, error.message);
        continue;
      }
      const file = path.join(stage, routeToFile(route));
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, html, 'utf8');
      rendered.push(route);
      if (!crawl.enabled) continue;
      for (const link of extractLinks(html)) {
        const key = routeToFile(link);
        if (seen.has(key)) continue;
        if (seen.size >= crawl.maxPages) {
          skipped.set(link, `page limit of ${crawl.maxPages} reached`);
          continue;
        }
        seen.add(key);
        discovered.add(link);
        queue.push({ route: link, explicit: false });
      }
    }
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
      routes: rendered,
      crawl: {
        enabled: crawl.enabled,
        discovered: [...discovered],
        skipped: [...skipped].map(([route, reason]) => ({ route, reason })),
      },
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
          `vue-ssg failed and the previous output could not be restored. It remains at ${backup}`,
        );
      }
    }
    throw error;
  } finally {
    if (!keepBackup) await fs.rm(temporary, { recursive: true, force: true });
  }
}
