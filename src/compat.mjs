import fs from 'node:fs/promises';
import path from 'node:path';

// Static-output compatibility checks. Errors mean the project cannot produce
// HTML per route; warnings mean some routes or server features will not be in
// the static output. Only the project's own config files are read.

async function readFirst(root, names) {
  for (const name of names) {
    try {
      return { name, text: await fs.readFile(path.join(root, name), 'utf8') };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return null;
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

// Remove the routeRules object so per-route ssr flags are not read as the
// project-wide setting. Brace counting is enough for config files.
function withoutRouteRules(text) {
  const start = text.indexOf('routeRules');
  if (start === -1) return text;
  const open = text.indexOf('{', start);
  if (open === -1) return text;
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === '{') depth += 1;
    if (text[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(0, start) + text.slice(index + 1);
      }
    }
  }
  return text.slice(0, start);
}

export async function checkStaticCompatibility(projectRoot, mode) {
  const findings = [];
  if (mode === 'nuxt-ssg') {
    const config = await readFirst(projectRoot, [
      'nuxt.config.ts',
      'nuxt.config.mjs',
      'nuxt.config.js',
    ]);
    if (config && /\bssr\s*:\s*false\b/.test(withoutRouteRules(config.text))) {
      findings.push({
        level: 'error',
        message:
          'nuxt.config sets ssr: false (SPA). nuxt-ssg needs ssr: true to write HTML per route.',
      });
    }
    if (
      config &&
      /\brouteRules\b[\s\S]*\bssr\s*:\s*false\b/.test(config.text)
    ) {
      findings.push({
        level: 'warning',
        message:
          'routeRules set ssr: false for some routes; those routes are not prerendered as HTML.',
      });
    }
    if (await exists(path.join(projectRoot, 'server'))) {
      findings.push({
        level: 'warning',
        message:
          'The project has a server/ folder. Server routes and API handlers are not part of the static output and will not run on static hosting.',
      });
    }
  }
  if (mode === 'astro-ssg') {
    const config = await readFirst(projectRoot, [
      'astro.config.mjs',
      'astro.config.ts',
      'astro.config.js',
    ]);
    if (config && /\boutput\s*:\s*['"]server['"]/.test(config.text)) {
      findings.push({
        level: 'error',
        message:
          'astro.config sets output: "server". Use output: "static" (or "hybrid" with warnings) for astro-ssg.',
      });
    }
    if (config && /\boutput\s*:\s*['"]hybrid['"]/.test(config.text)) {
      findings.push({
        level: 'warning',
        message:
          'astro.config sets output: "hybrid". Pages with prerender = false are not in the static output.',
      });
    }
    if (await exists(path.join(projectRoot, 'src', 'pages', 'api'))) {
      findings.push({
        level: 'warning',
        message:
          'src/pages/api exists. API endpoints are not part of the static output.',
      });
    }
  }
  return findings;
}
