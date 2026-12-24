import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeBasePath } from './base-path.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
};

// Sidecars are served only when the client asks for them through Accept-Encoding.
const ENCODINGS = [
  { ext: '.br', encoding: 'br' },
  { ext: '.gz', encoding: 'gzip' },
];

async function isFile(file) {
  try {
    return (await fs.stat(file)).isFile();
  } catch {
    return false;
  }
}

/**
 * Maps a request path to a file inside root. Returns null when nothing matches.
 * Clean URLs: /about -> about.html or about/index.html; /about/ -> about/index.html.
 */
export async function resolveRequest(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.split('/').includes('..')) return null;
  const relative = decoded.replace(/^\/+/, '');
  const candidates = [];
  if (relative === '' || decoded.endsWith('/')) {
    candidates.push(path.join(relative, 'index.html'));
  } else {
    candidates.push(
      relative,
      `${relative}.html`,
      path.join(relative, 'index.html'),
    );
  }
  for (const candidate of candidates) {
    const file = path.join(root, candidate);
    if (!file.startsWith(root + path.sep) && file !== root) continue;
    if (await isFile(file)) return file;
  }
  return null;
}

async function pickEncodedFile(file, acceptEncoding) {
  for (const { ext, encoding } of ENCODINGS) {
    if (acceptEncoding.includes(encoding) && (await isFile(file + ext))) {
      return { file: file + ext, encoding };
    }
  }
  return { file, encoding: null };
}

function send(res, status, body, headers) {
  res.writeHead(status, headers);
  res.end(body);
}

/**
 * Serves a built static output directory. Unknown paths return 404.html when it exists.
 * With options.basePath ("/docs"), the site is served under that prefix only: "/" redirects
 * to "/docs/", and paths outside the prefix return 404. Read-only; it never changes files.
 */
export function createPreviewServer(outputDir, options = {}) {
  const root = path.resolve(outputDir);
  const basePath = normalizeBasePath(options.basePath);
  async function notFound(req, res) {
    const page = path.join(root, '404.html');
    if (await isFile(page)) {
      const body = await fs.readFile(page);
      send(res, 404, req.method === 'HEAD' ? undefined : body, {
        'Content-Type': TYPES['.html'],
        'Content-Length': body.length,
      });
    } else {
      send(res, 404, 'Not Found', {
        'Content-Type': 'text/plain; charset=utf-8',
      });
    }
  }
  async function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }
    if (!req.url?.startsWith('/')) {
      send(res, 400, 'Bad Request', {
        'Content-Type': 'text/plain; charset=utf-8',
      });
      return;
    }
    // Not new URL(req.url, base): it reads "//" as a host and throws.
    const url = new URL(`http://localhost${req.url}`);
    let pathname = url.pathname;
    if (basePath) {
      if (pathname === '/' || pathname === basePath) {
        send(res, 302, undefined, { Location: `${basePath}/${url.search}` });
        return;
      }
      if (!pathname.startsWith(`${basePath}/`)) {
        await notFound(req, res);
        return;
      }
      pathname = pathname.slice(basePath.length);
    }
    const file = await resolveRequest(root, pathname);
    if (!file) {
      await notFound(req, res);
      return;
    }
    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    const picked = await pickEncodedFile(file, acceptEncoding);
    const body = await fs.readFile(picked.file);
    const headers = {
      'Content-Type':
        TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-cache',
      Vary: 'Accept-Encoding',
    };
    if (picked.encoding) headers['Content-Encoding'] = picked.encoding;
    send(res, 200, req.method === 'HEAD' ? undefined : body, headers);
  }
  return http.createServer((req, res) => {
    // For example a file that disappears during a rebuild: answer 500 and keep serving.
    handle(req, res).catch(() => {
      if (res.headersSent) res.destroy();
      else
        send(res, 500, 'Internal Server Error', {
          'Content-Type': 'text/plain; charset=utf-8',
        });
    });
  });
}
