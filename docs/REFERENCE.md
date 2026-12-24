# DS reference: commands, modes, configuration

This page describes the current package. Anything marked "planned" is not implemented.

## 1. Commands

| Command | What it does | Flags |
| --- | --- | --- |
| `ds init` | Creates `ds.config.json` if it is missing. Never overwrites an existing file. | `--mode <mode>` writes a starter config for that mode; `--dry-run` prints the planned write and creates nothing |
| `ds doctor` | Reports the runtime, package manager, framework versions and whether the configured generator can run. | `--cwd <project>`, `--json` |
| `ds build` | Runs the adapter for the configured `mode` (or the custom generator command), then optimizes the output. | `--cwd`, `--config <file>`, `--dry-run` (prints the plan, runs nothing) |
| `ds generate` | Same as build, but only for static modes `astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`. The modes `vue-spa`, `nuxt-build` and `custom` must use `build`. | `--cwd`, `--config`, `--dry-run` |
| `ds optimize` | Optimizes an existing output directory without running any generator. | `--cwd`, `--dir <output>`, `--config` |
| `ds analyze` | Prints raw, gzip and Brotli sizes per file type. | `--cwd`, `--dir`, `--config`, `--json` |
| `ds verify` | Checks the output and lists every problem: broken local links and assets (`href`, `src`, `srcset`, `imagesrcset`, `poster`) and, with `--strict`, localhost URLs. Relative URLs are resolved from the folder of the page. With `--hashes`, compares every file with `ds-manifest.json` and reports changed, missing and unlisted files (exit code 1 on any difference; also when the manifest is absent). With `--base /docs`, root-relative links must start with `/docs`; they are resolved after removing that prefix, and links outside it are reported. | `--cwd`, `--dir`, `--config`, `--base <path>`, `--hashes`, `--strict`, `--json` |
| `ds clean` | Removes the output directory declared in the config. | `--cwd`, `--dir`, `--config`, `--dry-run` |
| `ds preview` | Serves the output on `127.0.0.1` (default port 4173) with clean URLs, `404.html` for unknown paths, and `.br`/`.gz` sidecars when the browser accepts them. Read-only; stops with Ctrl+C. With `--base /docs` the site is served only under that prefix: `/` redirects to `/docs/` and other paths return 404. Does not need `ds.config.json` when `--dir` is given. | `--cwd`, `--dir`, `--config`, `--base <path>`, `--port <0-65535>` |

Global behaviour: errors go to stderr with a non-zero exit code. `--cwd` sets the project folder. `--config` points at a file other than `ds.config.json`.

## 2. Modes

Set with `"mode"` in the config. Default when absent: the custom generator path.

| Mode | Input | Output | Requires in the project | Result |
| --- | --- | --- | --- | --- |
| `astro-ssg` | Astro pages (`.astro`), optional Vue islands | Static HTML per page, islands hydrate only where declared | `astro`, `@astrojs/vue`, `vue` | Pure static HTML plus per-island JS. Class mangling also counts island hydration, so it protects only the classes islands use. |
| `nuxt-ssg` | Nuxt 4 app | Output of `nuxt generate` | `nuxt` 4 | Static files. `generator.outputDir` must be `.output/public`. |
| `vue-ssg` | Project entry module (default `ds.ssr.mjs`) that exports `routes` and `render(path)` | One HTML file per route (`/about/` → `about/index.html`, `/404` → `404.html`) | `vue` and `vue/server-renderer` used by the entry | Static HTML. Refuses an empty `<div id="app">` shell and pages with no visible text. |
| `custom` | Anything | Whatever `generator.command` writes to `generator.outputDir` | Whatever the command needs | DS mangles (when enabled) and optimizes the output in place. |
| `static-html` | A folder (`staticHtml.sourceDir`) of finished HTML, CSS and JS | Optimized copy of that folder in `generator.outputDir` | None | Needs at least one `.html` file. The source folder is never changed. |
| `vue-spa` | Vite/Vue project built by `generator.command` | HTML shell plus JS and CSS in `generator.outputDir` | Whatever the command needs | Not pre-rendered and not called SSG. DS requires `index.html` in the output and then optimizes it. `ds generate` rejects it. |
| `nuxt-build` | Nuxt 4 SSR or hybrid project built by `generator.command` | Node server build; DS optimizes the folder named in `generator.outputDir` (normally `.output/public`) | `nuxt` 4 | Not static: routes need the Node server. DS changes only static assets in that folder. `ds generate` rejects it. |

Adapter rules shared by the static modes (`astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`):
- The new output is built in a hidden staging folder inside the project and swapped in only after success. If a build fails, the previous output stays in place.
- Protected folders (`src`, `pages`, `components`, `server`, `public`, `node_modules`, `.git`, `fixtures`) can never be the output target.
- Output paths must stay inside the project. Symlinked output directories are refused.

## 3. Configuration (`ds.config.json`)

All keys are optional except `schemaVersion`, `generator` and the keys you change. Unknown keys fail validation.

```json
{
  "schemaVersion": 1,
  "mode": "astro-ssg",
  "generator": { "command": ["npm", "run", "generate"], "outputDir": "dist" },
  "vueSsg": { "entry": "ds.ssr.mjs" },
  "optimization": {
    "html": { "minify": false },
    "criticalCss": { "enabled": false, "routes": [], "allowRules": [], "preload": "body" },
    "compression": { "gzip": true, "brotli": true },
    "assets": { "minifyCss": false, "minifyJs": false, "shortenModuleNames": false }
  },
  "mangle": {
    "mode": "safe",
    "classes": false,
    "privatePrefixes": [],
    "preserve": [],
    "dynamic": "preserve-and-report"
  }
}
```

| Key | Values | Effect |
| --- | --- | --- |
| `mode` | `astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`, `vue-spa`, `nuxt-build`, `custom` | Adapter (section 2) |
| `staticHtml.sourceDir` | relative folder, default `public` | Source folder for `static-html`; must stay inside the project and not overlap the output |
| `generator.command` | non-empty array of strings | Command for `custom` mode |
| `generator.outputDir` | relative path | Where output is written and read |
| `vueSsg.entry` | relative path to a `.mjs` file | Entry for `vue-ssg`; must stay inside the project |
| `vueSsg.crawl.enabled` / `.maxPages` | boolean, default false / integer 1 to 10000, default 100 | Follow internal links in rendered pages, up to `maxPages` pages in total (listed plus discovered). The API result lists `crawl.discovered` and `crawl.skipped` |
| `optimization.html.minify` | boolean | Minifies HTML after optional critical CSS |
| `optimization.criticalCss.enabled` | boolean | Inlines the CSS each listed route needs (Beasties). Source CSS files are not changed. |
| `optimization.criticalCss.routes` | `.html` paths, relative, no `..` | Pages that get inline critical CSS. Required when enabled. Each must exist in the output. |
| `optimization.criticalCss.allowRules` | strings | CSS rules kept even if the page does not use them (for example runtime classes) |
| `optimization.criticalCss.preload` | `"body"` or `false` | Where Beasties places the preload for the full stylesheet |
| `optimization.compression.gzip` / `.brotli` | boolean | Writes `.gz` and `.br` next to each compressible file. When off, only an existing sidecar that no longer matches its file is rewritten. |
| `optimization.assets.minifyCss` / `.minifyJs` | boolean, default false | Minifies standalone `.css` and `.js` files with esbuild. Whitespace and syntax only; JS names are kept. A file is changed only if the result is smaller. Files named `*.min.js` or `*.min.css` are skipped. |
| `optimization.assets.shortenModuleNames` | boolean, default false | Renames local names to 1 to 2 characters in ES module files only. Exports, imports and `window.*` stay. Classic scripts are never renamed. See docs/MINIFY.md. |
| `mangle.mode` | `safe`, `advanced`, `aggressive`, `audit` | Class renaming strength. `audit` reports only. Non-safe modes need `mangle.classes: true` to rewrite anything; they work in every mode that writes HTML pages except `nuxt-build`. |
| `mangle.classes` | boolean | Turns class renaming on |
| `mangle.privatePrefixes` | strings | Only classes with these prefixes are candidates for renaming |
| `mangle.preserve` | strings, `*` wildcard | Classes that keep their names |
| `mangle.dynamic` | `preserve-and-report` | Dynamic class names are kept and listed in the report |
| `mangle.externalCss` | boolean, default false | Also renames private classes defined in external `.css` files; stylesheets with an `integrity` attribute are skipped |
| `mangle.scriptedPages` | `protect` (default) or `analyze` | Outside Astro, pages that load JavaScript keep their classes (`protect`) or are judged by static JavaScript analysis only (`analyze`) |
| `optimization.deploy.profile` / `.immutablePaths` | `null` or a provider name / folder list | Writes hosting files for `netlify`, `cloudflare-pages`, `github-pages`, `vercel`, `nginx` or `apache`; see docs/DELIVERY.md |
| `optimization.cache.enabled` / `.dir` | boolean, default false / folder, default `node_modules/.cache/ds` | Reuses minification and compression results for unchanged files |

`ds init` writes a starting config. `ds build --dry-run` prints the effective config without running anything.

## 4. Output

After `build`, `generate` or `optimize` you get:
- the generated pages and assets in `outputDir`;
- `.gz` and `.br` sidecars for compressible files, when enabled;
- a report with the number of HTML files, changed files, sidecars, islands (Astro), mangled and protected classes and total sizes.

## 5. Programmatic API

Exported from `@ai.all/ds` (`src/index.mjs`):
- `defineConfig`, `loadConfig`, `resolveConfig`, `validateConfig`, `DEFAULT_CONFIG`
- `build(projectRoot, config)`, `generate(projectRoot, config)`, `verify(outputDir, options)`
- `analyze`, `analyzeOutput`, `formatReport`, `optimizeOutput(outputDir, optimization)`
- `buildAstro`, `buildNuxt`, `buildVueSsg`, `buildStaticHtml`, `runGenerator`, `doctor`, `applyProductionDefaults`
- `writeManifest`, `checkManifest`, `MANIFEST_NAME`, `MANIFEST_SCHEMA_VERSION`
- `createCache`, `writeDeployFiles`, `DEPLOY_PROFILES`, `createPreviewServer`, `resolveRequest`
- `resolveOutputDirectory`, `resolvePlannedOutputDirectory`, `normalizeBasePath`
- `DSBuildError`, and the Nuxt module at `@ai.all/ds/nuxt`

TypeScript declarations ship in `src/index.d.ts`.

## 6. Limits (what DS does not do)

- No SPA fallback as prerender. Vite SPA builds are not supported as a static mode.
- No runtime API, auth or server routes are mocked.
- No Tailwind removal and no replacement of the project's own bundler.
- Class renaming (`mangle`) is experimental and off by default. It works in every mode that writes HTML pages, not in `nuxt-build`. Outside Astro, pages that load JavaScript keep their classes unless `mangle.scriptedPages` is `analyze`.
- Local-name shortening to 1–2 characters is implemented for ES modules only (`assets.shortenModuleNames`). Classic scripts are never renamed.
- Keyframe names and CSS custom properties are never renamed.
- Node: 20.19 or newer (`engines`). Unit tests pass on Node 20.20.2, 22.23.5 and 24.23.0.

## Output manifest

`ds build`, `ds generate` and `ds optimize` write `ds-manifest.json` into the output directory after optimization. It holds `schemaVersion` (1) and `files`: for every file except the manifest itself, the `sha256` and `bytes`, sorted by path. `ds verify --hashes` recomputes the hashes and reports `changed`, `missing` and `unlisted` files. Running `ds optimize` again rewrites the manifest, so the manifest always describes the last optimized output.

`ds verify`, `ds analyze` and `ds optimize` accept `--dir` without `ds.config.json`; `ds optimize` then uses the default optimization settings. `ds preview` serves the output read-only and also needs no config when `--dir` is given.
