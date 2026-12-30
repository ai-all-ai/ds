# Changelog

All notable changes to DS are recorded here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/).

## [1.1.6] - 2026-12-30

### Changed
- `README.md` links to the shared AI.ALL Graphify guide instead of repeating Graphify commands and tracked artifact rules.
- Added `CSS-PURGE-01` and `CSS-TARGETS-01` to the technology catalog table in `docs/INTEGRATION.md`.

## [1.1.5] - 2026-12-27

### Fixed
- When both `optimization.cssPurge` and `optimization.cssTargets` are enabled, purged CSS is now written even if target lowering does not shrink it further.
- Computed PurgeCSS content cache hash once per run instead of re-serializing all content for each CSS file.
- Added regression test for combined `cssPurge` + `cssTargets` optimization.
- Updated `browserslist` minimum to `^4.28.7` to resolve the high-severity `GHSA-c83g-rgw3-j3cx` / `GHSA-73wf-gq98-2v4g` advisories.

## [1.1.4] - 2026-12-27

### Added
- Opt-in `optimization.cssPurge` and `optimization.cssTargets` build extensions, both off by default; PurgeCSS requires an explicit safelist, Lightning CSS requires browser queries and keeps CSS unchanged when lowering grows it.

## [1.1.3] - 2026-12-27

### Added
- Optional Graphify automation uses package scripts and selectively tracks review artifacts.

## [1.1.2] - 2026-12-25

### Fixed

- `ds doctor` finds Nuxt 4 and checks its static compatibility. Before, it printed `nuxt: not installed` and `framework: vue-vite` in a Nuxt project, because it looked for an entry that `require()` can load and Nuxt 4 has none. Builds were not affected.

## [1.1.1] - 2026-12-25

### Changed

- Repeated code is gone: one staged-output swap for the Astro, Vue and static HTML adapters, one set of compression settings, and the CLI builds through the Node API. Behaviour is the same.
- GitHub Actions are pinned to exact commits in the CI and release workflows.
- `docs/INTEGRATION.md`: only DS7 depends on DS, UI does not; the release order is AI.ALL, then UI and DS, then DS7.
- The guide's "Maximum size reduction" recipe uses `mangle.mode` `advanced`; with `safe` no class was renamed.
- Corrected what stays in place when a build fails, what critical CSS inlines, and which options are off by default.
- README, CONTRIBUTING, SECURITY, RELEASE and the guides follow the documentation format shared by the AI.ALL packages. Commands that publish or delete carry a warning.
- Each topic is described in one place: config keys in `docs/CONFIG.md`, commands and modes in `docs/REFERENCE.md`, exports in `docs/INTEGRATION.md`, errors in `docs/GUIDE.md`. The other pages link there.

### Fixed

- `vue-ssg` and `static-html` refuse `src`, `pages`, `components`, `server`, `node_modules` and `.git` as the output folder. Before, `generator.outputDir: "src"` replaced the folder and deleted the source files in it.
- `ds doctor` prints compatibility findings as text instead of `[object Object]`.

## [1.1.0] - 2026-12-24

### Added

- `ds verify` also checks `srcset`, `imagesrcset`, `poster`, `<video>` and `<audio>`, and lists every broken link in the text output. A build that passed before can now report a missing responsive image.
- `ds preview` sends the right `Content-Type` for `.wasm`, `.pdf`, `.mp4`, `.webm` and `.mp3`.

### Changed

- Compression runs in parallel and the size report reuses its result. On 495 files in a 4-core container, `ds optimize` took 5.5 s instead of 40 s with byte-identical sidecar totals.
- `ds --help` lists `verify` and `clean`.
- acorn 8.19.2 and postcss 8.5.35.
- CI uses `actions/setup-node@v7`, like the release workflow.
- README, RELEASE, INTEGRATION, SECURITY and CONTRIBUTING describe the stable 1.x package instead of a pre-release. The guide explains what `ds verify --strict` really does.

### Fixed

- Deploy profile `apache`: the generated `.htaccess` contained `<LocationMatch>`, which Apache does not allow there, so every request was answered with 500. Precompressed files are also no longer compressed a second time by `mod_deflate`.
- Deploy profiles `netlify` and `cloudflare-pages`: hashed files matched two `Cache-Control` rules, which Cloudflare joins into conflicting values. Each file now gets one value.
- Deploy profile `nginx`: precompressed responses carry `Vary: Accept-Encoding`, and dots in folder names are escaped.
- Release workflow: a failed `npm publish` now fails the run instead of continuing to the GitHub Release and the Homebrew tap.
- `ds verify` resolves relative URLs from the folder of the page. Before, `pic.png` on `/about/` was looked up in the site root, which reported working links and missed broken ones.
- `ds verify --hashes --json` prints JSON only.
- `ds preview` no longer stops when a request target is malformed, such as `//`.
- `nuxt-ssg` works on Windows: the `.output/public` check compared a path with backslashes and always failed.
- With compression switched off, `.gz` and `.br` files written by the framework are rewritten when DS changed the CSS, JavaScript or HTML file next to them, instead of serving old content.

## [1.0.1] - 2026-12-10

### Changed

- Remove npm `next` badges and make GitHub release badges stable-only in ecosystem documentation.
- `docs/REFERENCE.md`: class renaming limits per mode, the full exported API list, `ds init --mode`, TypeScript declarations.

### Fixed

- HTML minification writes boolean attributes short (`checked`, `disabled`), so a minified page is never larger than the source.
- Windows: the `vue-spa` and `nuxt-build` tests leave their folder before removing it and retry removal, so `EBUSY` no longer fails them.

## [1.0.0] - 2026-12-09

### Added

- First stable release of `@ai.all/ds` on npm `latest`, promoting the 0.2.0 beta feature set to a stable CLI, Node API and Nuxt 4 module contract.
- Full support for `nuxt-ssg`, `astro-ssg`, `vue-ssg` (with optional link crawl), `static-html`, `vue-spa`, `nuxt-build` and `custom` modes.
- Safe HTML optimization, opt-in route-scoped critical CSS (`beasties`), standalone CSS/JS asset minification (`esbuild`) and optional ES module name shortening, class mangling (`safe`, `advanced`, `aggressive`, `audit`), gzip/Brotli compression sidecars, content-addressed cache, gzip budgets, `ds-manifest.json` integrity verification, hosting deploy files, local `ds preview` server, `ds doctor` and `ds clean`.

## [0.2.0-beta.0] - 2026-12-09

### Added

- `ds init --mode <mode>`: writes a starter `ds.config.json` for one mode (output folder and mode settings filled in).
- `docs/GUIDE.md`: beginner guide that explains how to choose the mode and which options to switch on for a project.
- `optimization.manifest` (default true): set to false to stop writing `ds-manifest.json`.
- `mangle.externalCss` and `mangle.scriptedPages`: class mangling now works for `nuxt-ssg`, `vue-ssg`, `static-html`, `vue-spa` and `custom` as well as Astro. Pages with JavaScript keep their classes unless `scriptedPages` is `analyze`; `externalCss` also renames private classes in external stylesheets (not when an `integrity` attribute pins the file).
- `optimization.deploy`: writes hosting files for Netlify, Cloudflare Pages, GitHub Pages, Vercel, nginx or Apache (`_headers`, `vercel.json`, `nginx.ds.conf`, `.htaccess`, `.nojekyll`). Off by default.
- `optimization.cache`: optional content-addressed cache for minification and compression of unchanged files. Off by default; not an incremental build.
- `vueSsg.crawl` (`enabled`, `maxPages`): optional link crawl for `vue-ssg`. Follows internal absolute links, drops external URLs, file links, queries and fragments, stops at `maxPages` and reports discovered and skipped pages.
- `ds preview --base <path>`: serves the output under a subpath; `/` redirects to it and other paths return 404.
- `static-html` mode (`staticHtml.sourceDir`): copies a folder of finished HTML, CSS and JS to staging, optimizes it and swaps it into the output. The source folder is not changed.
- `vue-spa` mode: runs the generator command for a Vite/Vue single-page build, requires `index.html` in the output, then optimizes it. It is not pre-rendered and `ds generate` rejects it.
- `nuxt-build` mode: runs the generator command for a Nuxt SSR or hybrid build and optimizes the configured folder. It is not static and `ds generate` rejects it.
- `optimization.assets.shortenModuleNames` (off by default): shortens local names to 1 to 2 characters in ES module files; exports, imports and `window.*` keep their names. `.mjs` files are now minified too.
- `ds-manifest.json`: sha256 and size of every output file, written by build, generate and optimize; `ds verify --hashes` reports changed, missing and unlisted files.
- `ds verify --base <path>`: checks output that is served from a subpath (for example Astro `base`). Links outside the base path are reported.
- `ds preview`: local static server for the build output with clean URLs, `404.html`, precompressed `.br`/`.gz` sidecars, read-only.
- Astro static adapter (`mode: "astro-ssg"`): builds through the project's Astro installation, keeps the previous output if a build fails, and returns a page and island manifest from the API.
- Vue SSG adapter (`mode: "vue-ssg"`): renders routes from a project entry (`routes`, `render(path)`) to static HTML. Refuses empty client shells and pages without visible text.
- Static compatibility checks for `nuxt-ssg` and `astro-ssg`: errors stop the build with exit code 1; warnings cover SSR-only parts, server routes and hybrid output.
- `ds doctor` reports the runtime, framework versions and static compatibility findings.
- `optimization.assets`: minifies standalone `.css` and `.js` files with esbuild. Off by default; switch on `minifyCss` and `minifyJs` per project. Names are kept, files that reference a source map are skipped, and no file grows.
- `optimization.budgets`: optional total gzip budgets for JavaScript and CSS in KiB. A budget that is exceeded fails the build and keeps the previous output.
- `ds clean` and dry-run planning for `init` and `build`.
- TypeScript declarations for the new modes and options. The package exports its types.

### Changed

- esbuild 0.28.2 (was 0.27.7); the minification tests and the Astro island browser check pass on it.
- `docs/INTEGRATION.md` maps each DS7 technology catalog ID that DS implements to its option and default.

### Fixed

- Nuxt module no longer imports `nuxt/kit`, so `@ai.all/ds/nuxt` also loads when DS is linked into a project (`npm link`, `file:`).

## [0.1.0-beta.1] - 2026-12-03

### Added

- `docs/CONFIG.md`: every config key with type and default, what HTML minification changes, common errors.
- `docs/INTEGRATION.md`: use from DS7, UI and Nuxt sites, Nuxt module options, Node API signatures and return values.
- `docs/DELIVERY.md`: serving the `.br` and `.gz` sidecars with nginx, Caddy and CDNs.

### Changed

- Docs list 0.1.0-beta.0 as published on npm `next`.

## [0.1.0-beta.0] - 2026-12-03

### Added

- A beta CLI to initialize a static build config, run a configured generator, optimize generated HTML, and analyze output sizes.
- An optional Nuxt 4 module that enables framework minification and Nitro compression defaults without replacing explicit project settings.
- Opt-in, route-scoped document-matched critical CSS processing that preserves source stylesheets.
- Optional gzip and Brotli sidecars for compressible static assets.
- A Node API at `@ai.all/ds` (config loading, generator run, optimization, size report) so DS7 and UI can reuse the pipeline without spawning the CLI.

### Changed

- Keep framework rendering and hashed JS/CSS optimization in the framework's build tool.
- Keep HTML minification and critical CSS disabled or narrowly scoped until the generated output has been checked.
