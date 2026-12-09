# Architecture

DS is a static-output pipeline, not a rendering framework. The configured framework or generator remains responsible for route discovery, rendering, asset bundling, content hashes and JavaScript/CSS minification.

## Data flow

```text
Astro staged adapter, Nuxt generate adapter, Vue SSG adapter, or configured static generator
  -> generated output directory
  -> standalone CSS/JS minification, optional private class mangling and route-scoped HTML/CSS optimization
  -> gzip and Brotli sidecars
  -> adapter-owned output replacement/restore
  -> size report
```

## Modules

| File                     | Responsibility                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| `src/config.mjs`         | Load, validate and resolve `ds.config.json`.                                                     |
| `src/build.mjs`          | Run the configured generator as an argument array without a shell.                               |
| `src/nuxt-options.mjs`   | Apply non-overriding production minification and compression defaults.                           |
| `src/adapters/astro.mjs` | Build static Astro routes through the consumer's toolchain and emit the island manifest.         |
| `src/adapters/nuxt.mjs`  | Invoke the consumer's Nuxt CLI for static generation and restore prior public output on failure. |
| `src/adapters/vue-ssg.mjs` | Render the routes of a project entry (`routes`, `render(path)`) to HTML files. Refuses empty client shells and pages without visible text. |
| `src/compat.mjs`         | Static-output compatibility checks for Nuxt and Astro: errors stop the build, warnings are printed. |
| `src/mangle/classes.mjs` | AST-based opt-in private class rewriting in HTML and styles (inline, and external CSS when enabled). |
| `src/mangle/run.mjs`     | Runs class mangling for generators other than Astro; pages with JavaScript count as hydrated.    |
| `src/deploy.mjs`         | Writes hosting files (`_headers`, `vercel.json`, `nginx.ds.conf`, `.htaccess`, `.nojekyll`).    |
| `src/cache.mjs`          | Content-addressed cache for minification and compression results.                                 |
| `src/api.mjs`            | Expose typed build, generate, analyze and verify APIs with typed build errors.                   |
| `src/optimize.mjs`       | Minify standalone CSS and JS, process generated HTML, optionally apply Beasties, and refresh compression sidecars. |
| `src/report.mjs`         | Measure raw, gzip and Brotli sizes for output assets.                                            |
| `src/cli.mjs`            | Expose `init`, `doctor`, `build`, `generate`, `optimize`, `analyze`, `verify`, and `clean`.      |
| `src/index.mjs`          | Expose the Node API at `@ai.all/ds` for DS7, UI and other tools.                                 |
| `nuxt/module.mjs`        | Expose the optional Nuxt 4 integration at `@ai.all/ds/nuxt`.                                     |

The optimizer minifies standalone CSS and JavaScript files when `optimization.assets.minifyCss` or `minifyJs` is switched on (both are off by default). It never changes file names and skips files that reference a source map. The experimental Astro class mangler only rewrites matched private class names in generated HTML and inline CSS; hydrated pages, external stylesheets, dynamic selectors and public contracts are preserved. Compression sidecars are generated after the resulting HTML is finalized.

## Configuration and paths

Every key and its default: [CONFIG.md](CONFIG.md). Consumers and the Node API: [INTEGRATION.md](INTEGRATION.md).

`ds.config.json` belongs to the project root. Output paths must resolve to a directory inside that root; the project root itself and paths that escape it are rejected. The generator is an executable plus arguments, never a shell command string.

## Beta boundary

The package targets pre-rendered static files, explicit Astro islands, native Nuxt SSG and Vue SSG routes. It does not own SSR response hooks, image transcoding, automatic route discovery, framework-wide class rewriting, keyframe/custom-property mangling or viewport-based critical CSS extraction.

## Astro static adapter

The Astro adapter in src/adapters/astro.mjs resolves the consumer toolchain and calls the native static build API. Explicit client directives control Vue hydration. See [Astro setup](ASTRO.md).
