# Serving pre-compressed files

DS writes `index.html.br` and `index.html.gz` next to `index.html`. The sidecars only help if the web server or CDN sends them to browsers that accept them, with the right headers.

Requirements for the server:

- Pick `.br` when the request has `Accept-Encoding: br`, otherwise `.gz` for `gzip`, otherwise the original file.
- Send `Content-Encoding: br` or `gzip`, the original `Content-Type` (not `application/gzip`) and `Vary: Accept-Encoding`.
- Do not compress the same response again on the fly.

## nginx

Needs `ngx_brotli` for `.br`; `gzip_static` is built in.

```nginx
gzip_static on;
brotli_static on;    # ngx_brotli
gzip_vary on;
```

## Caddy

```caddy
file_server {
  precompressed br gzip
}
```

## CDN and object storage

Managed hosts such as Netlify, Cloudflare Pages and Vercel usually compress responses themselves; check whether yours serves the sidecars, and switch `compression` off if it does not, to save build time. S3 or similar storage behind a CDN needs one object per encoding with `Content-Encoding` set at upload.

## DS7 templates

DS7 ships tested configurations for both servers, with cache headers per file type and security headers: `templates/nginx.conf` and `templates/Caddyfile` in [`@ai.all/ds7`](https://github.com/ai-all-ai/ds7), explained in its `03-performance-web-vitals/DELIVERY-AND-CACHING.md`. `ds7 audit perf` reports compressible files without a `.br` or `.gz` variant.

## Check

```bash
curl -sI -H 'Accept-Encoding: br' https://example.com/ | grep -i -E 'content-encoding|vary|content-type'
```

The answer should contain `content-encoding: br`, `vary: Accept-Encoding` and `content-type: text/html`.
