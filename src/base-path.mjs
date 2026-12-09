/** Normalizes "/sub/" or "sub" to "/sub"; empty or "/" means no base path. */
export function normalizeBasePath(value) {
  if (!value || value === '/') return '';
  const trimmed = `/${String(value).replace(/^\/+|\/+$/g, '')}`;
  if (trimmed.split('/').includes('..')) {
    throw new Error("The base path must not contain '..'.");
  }
  return trimmed;
}
