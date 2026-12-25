# Verification results

This page records which environments DS was tested in, and what was not tested. It is for anyone who decides whether to rely on a feature.

The newest run comes first. The checks of 2026-12-09 were not repeated later.

## Version 1.1.2

Run on 2026-12-25 in a Linux container.

| Area | Setup | Result |
| --- | --- | --- |
| Unit tests | Node 20.20.2, 22.24.0 and 24.24.0 | 111 of 111 pass on each |
| Nuxt static generation | Tarball from `npm pack` in a new Nuxt 4.7.1 project | `ds doctor` reports Nuxt 4.7.1; `ds generate` exits 0; `ds verify --strict --hashes` checks 43 files with 0 issues |
| Astro with Vue islands | Same tarball in `fixtures/astro-islands` (Astro 5.18.2) | `ds generate` exits 0; `ds verify --strict --hashes` checks 25 files with 0 issues |

Not run for 1.1.2: a browser, macOS, Apache, nginx and the hosted providers. Only `ds doctor` changed since 1.1.1.

## Version 1.1.1

Run on 2026-12-25 in a Linux container.

| Area | Setup | Result |
| --- | --- | --- |
| Unit tests | Node 20.20.2, 22.24.0 and 24.24.0 | 111 of 111 pass on each |
| Astro with Vue islands | Tarball from `npm pack` in `fixtures/astro-islands` (Astro 5.18.2) | `ds generate` exits 0; `ds verify --strict --hashes` checks 25 files with 0 issues |
| Nuxt static generation | Same tarball in the Nuxt 4.7.1 project of the 1.1.0 run | `ds generate` exits 0; `ds verify --strict --hashes` checks 46 files with 0 issues |
| Documentation | Every relative link and anchor; every JSON example loaded with `loadConfig` | No broken links; all examples validate |

Not run for 1.1.1: a browser, Windows, macOS, Apache, nginx and the hosted providers. The code that writes the hosting files is the same as in 1.1.0.

## Version 1.1.0

Run on 2026-12-24.

| Area | Setup | Result |
| --- | --- | --- |
| Unit tests | Linux container, Node 20.20.2, 22.24.0 and 24.24.0 | 108 of 108 pass on each |
| Astro with Vue islands | Tarball from `npm pack` installed into `fixtures/astro-islands` (Astro 5.18.2) | `ds generate` exits 0 with 4 pages and 6 islands; `ds verify --strict --hashes` checks 25 files with 0 issues |
| Nuxt static generation | Same tarball in a new Nuxt 4.7.1 project with two pages and the DS module, `ds init --mode nuxt-ssg` | `ds generate` exits 0; `ds verify --strict --hashes` checks 46 files with 0 issues |
| Deploy profile `apache` | Apache 2.4.58, `AllowOverride All`, 8 URLs with no encoding, gzip and Brotli | Pages and files answer 200 (a folder without a slash redirects, an unknown path answers 404) with the expected type, encoding, `Vary` and cache headers |
| Deploy profile `nginx` | nginx 1.24.0, the same 8 URLs with no encoding and gzip; `brotli_static` not tested | Same result; a folder without a slash answers 200 |
| Compression speed | 495 JavaScript, CSS and JSON files, 4 cores, 1.0.1 against 1.1.0 | 40 s and 5.5 s; equal Brotli totals |

Not run for 1.1.0: a browser, Windows and macOS (the CI workflow covers Windows), and the hosted providers.

## Checks of 2026-12-09

Environments:
- Unit tests: 96 tests in `test/`. Node 20.20.2 and 24.23.0 (cloud container) ran the suite before the two Nuxt module tests were added; macOS ran all 96 on Node 24.22.2.
- Browser checks: headless Chrome (system build) with playwright-core 1.56.1.

| Area | Setup | Result |
| --- | --- | --- |
| Unit tests | `npm run verify` | 96 of 96 pass on macOS, Node 24.22.2, with esbuild 0.28.2; formatting (`prettier@3.10.1 --check`) is clean; `npm pack --dry-run` lists 50 files for version 1.0.0. The cloud runs on Node 20.20.2 and 24.23.0 passed 94 of 94 before the two Nuxt module tests were added |
| Astro static HTML with islands | Astro 5.18.2, @astrojs/vue 5.1.4, Vue 3.5.47, `fixtures/astro-islands` | 4 pages; 6 explicit islands (load, idle, media, only, visible); plain pages contain no script tags |
| Nuxt module | `@ai.all/ds/nuxt` in a Nuxt 4.7.1 site (62 prerendered HTML pages, 941 output files), installed once as a `file:` link and once from the `npm pack` tarball | `nuxt generate` exits 0 both ways; the module no longer imports `nuxt/kit`; `ds optimize` changes 0 HTML files and refreshes 624 compression sidecars; `ds verify --strict` checks 1566 files with 0 issues; sizes are unchanged because the site already sets `nitro.compressPublicAssets` and Vite minifies by default |
| Astro 7 with Vue islands | Astro 7.4.14, @astrojs/vue 7.1.6, Vue 3.5.47; 2 pages, one with `client:visible` and `client:media="(min-width: 800px)"` counters; DS linked | `ds generate` reports 2 pages and 2 explicit islands (visible, media); `ds verify --strict` 0 issues; headless Chromium: the visible counter counts clicks, the media counter hydrates at 1200 px and stays inert at 500 px, the page without islands loads 0 scripts, 0 console errors |
| Island interaction | Headless Chrome on the built `/interactive/` page | Counter goes from 0 to 3 after three clicks; no page errors; no failed requests |
| Tarball install | `npm pack` of DS, installed into a clean Astro project | `ds generate` exits 0; `ds verify` checks 24 files with 0 issues |
| Vue SSG | Vue 3.5.25, `renderToString`, routes `/`, `/about/`, `/docs/intro`, `/404` | 4 HTML files with rendered content; an entry that renders no visible text fails with "produced no visible content" |
| Nuxt static generation | Nuxt 4.7.1; pages `/`, `/about`, `/blog/[slug]` with two prerendered slugs | `ds` nuxt-ssg build exits 0; 6 HTML files; `ds verify` checks 63 files with 0 issues; each route shows its heading in Chrome without page errors |
| Nuxt subpath | Same project with `app.baseURL` `/ds-sub/`, served from a folder named `ds-sub` | `/ds-sub/`, `/ds-sub/about/` and `/ds-sub/blog/first/` load with the expected content and no errors |
| Nuxt 404 | Small static server that returns `404.html` with status 404 for unknown paths | Unknown paths return status 404 and the Nuxt 404 page in Chrome |
| `ds preview` | Built Astro fixture, `ds preview --port 8765`, headless Chrome on `/interactive/` | Island counter goes 0 to 3 after three clicks; no page errors; no failed requests |
| Output manifest | Astro fixture build, then `ds verify --hashes` | 25 files, 0 issues; after appending text to `index.html` it reports `changed: index.html` and exits 1 |
| Starter configs | `ds init --mode <mode>` for each of the 7 modes; every example config in docs/GUIDE.md loaded with `loadConfig` | All 7 starter files validate; all 6 guide examples validate; an unknown mode fails with `Unknown mode` |
| Tarball install, no config | `npm pack` of the current tree, installed into an empty folder | `ds --version` prints the package version; `ds optimize --dir` and `ds verify --dir --hashes` work without `ds.config.json`; the package exports `createPreviewServer` and `checkManifest` |
| Modes `static-html`, `vue-spa`, `nuxt-build` | Unit tests with temporary projects; CLI run of `ds generate` and `ds verify --hashes` on a `static-html` folder | `static-html` copies and optimizes, source unchanged, 7 files verified with 0 issues; `vue-spa` and `nuxt-build` fail with a clear message when the command writes no output or no `index.html`; `ds generate` rejects them. A real Vite/Vue SPA build and a real Nuxt SSR build were not run |
| Class mangling outside Astro | Static site with an inline stylesheet, an external stylesheet, a media query and a `:hover` rule; `mangle` aggressive with `externalCss`; computed styles read in headless Chrome before and after | 4 classes renamed; computed styles of all three test elements and the hover color are equal; no page errors. Unit tests cover protection of pages with JavaScript, JavaScript references, integrity-pinned stylesheets, `custom` mode and the `nuxt-build` refusal |
| Cache, deploy profile, budget | Astro fixture built twice with `optimization.cache.enabled`, `deploy.profile` `nginx`, `budgets.javascriptGzipKb` 100 and aggressive mangling | First build: 19 cache misses; second build: 19 hits and 0 misses; `nginx.ds.conf` and `ds-manifest.json` written; `ds verify --hashes` checks 26 files with 0 issues; islands still count 0 to 3 in Chrome |
| Static compatibility | Nuxt config with `ssr: false` | `ds generate` exits 1 with the message "nuxt.config sets ssr: false (SPA)..." |

Limits of this verification:
- Fixtures are small. Measured gains from critical CSS and minification on large pages are not established.
- Nuxt 4.2.2 with the current nitropack fails to prerender `/` in the test project (an unstorage "Invalid key" error). Nuxt 4.7.1 prerenders the same project without errors.
- The `vue-spa` and `nuxt-build` modes run your command and check its output; no framework project was built with them here.
- The `netlify`, `cloudflare-pages`, `github-pages` and `vercel` profiles write files in the documented format; none of them was run on the provider.
- Module name shortening (`assets.shortenModuleNames`) is covered by unit tests only; the browser comparison described in docs/MINIFY.md has not been run for it.
- Not covered: a site with a large production stylesheet, JavaScript-disabled checks for Nuxt output, hybrid and SSR projects beyond the diagnostics, and class renaming across a whole site.
