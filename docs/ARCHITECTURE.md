# Architecture

This page describes the modules of DS and the path of a build through them. It is for contributors.

DS is a static-output pipeline, not a rendering framework. The configured framework or generator remains responsible for route discovery, rendering, asset bundling, content hashes and JavaScript/CSS minification.

## Data flow

```text
Astro staged adapter, Nuxt generate adapter, Vue SSG adapter, or configured static generator
  -> generated output directory
  -> standalone CSS/JS minification, optional private class mangling and route-scoped HTML/CSS optimization
  -> gzip and Brotli sidecars
  -> optional hosting files, size report and budgets, file manifest
  -> adapter-owned output replacement/restore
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
| `src/adapters/static-html.mjs` | Copy a folder of finished HTML to staging, optimize it and swap it into the output.        |
| `src/adapters/staged-output.mjs` | Build in a hidden folder, swap it in, restore the previous output on failure.            |
| `src/modes.mjs`          | Mode lists, starter configs and output checks for the command-driven modes.                      |
| `src/doctor.mjs`         | Report the runtime, package manager, framework versions and compatibility findings.              |
| `src/compat.mjs`         | Static-output compatibility checks for Nuxt and Astro: errors stop the build, warnings are printed. |
| `src/mangle/classes.mjs` | AST-based opt-in private class rewriting in HTML and styles (inline, and external CSS when enabled). |
| `src/mangle/run.mjs`     | Runs class mangling for generators other than Astro; pages with JavaScript count as hydrated.    |
| `src/deploy.mjs`         | Writes hosting files (`_headers`, `vercel.json`, `nginx.ds.conf`, `.htaccess`, `.nojekyll`).    |
| `src/cache.mjs`          | Content-addressed cache for minification and compression results.                                 |
| `src/manifest.mjs`       | Write `ds-manifest.json` and compare the output with it.                                         |
| `src/preview.mjs`        | Local read-only server for `ds preview`.                                                         |
| `src/base-path.mjs`, `src/files.mjs` | Shared helpers: base path, file listing, compressible types, limited parallelism.     |
| `src/api.mjs`            | Expose typed build, generate, analyze and verify APIs with typed build errors.                   |
| `src/optimize.mjs`       | Minify standalone CSS and JS, process generated HTML, optionally apply Beasties, and refresh compression sidecars. |
| `src/compress.mjs`       | gzip and Brotli settings shared by sidecars and the size report.                                 |
| `src/report.mjs`         | Measure raw, gzip and Brotli sizes for output assets.                                            |
| `src/cli.mjs`            | Expose `init`, `doctor`, `build`, `generate`, `optimize`, `analyze`, `verify`, `clean` and `preview`. |
| `src/index.mjs`          | Expose the Node API at `@ai.all/ds`.                                                             |
| `nuxt/module.mjs`        | Expose the optional Nuxt 4 integration at `@ai.all/ds/nuxt`.                                     |

What each step changes and what it never touches: [Configuration](CONFIG.md) and [Minification](MINIFY.md).

## Configuration and paths

Every key and its default: [CONFIG.md](CONFIG.md). Consumers and the Node API: [INTEGRATION.md](INTEGRATION.md).

`ds.config.json` belongs to the project root. Output paths must resolve to a directory inside that root; the project root itself and paths that escape it are rejected. The generator is an executable plus arguments, never a shell command string.

## Scope

The package targets pre-rendered static files, explicit Astro islands, native Nuxt SSG and Vue SSG routes. It also optimizes the static files of single-page and Nuxt server builds, without pre-rendering them. It does not own SSR response hooks, image transcoding, automatic route discovery, framework-wide class rewriting, keyframe/custom-property mangling or viewport-based critical CSS extraction.
