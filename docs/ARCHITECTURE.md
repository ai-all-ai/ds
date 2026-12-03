# Architecture

DS is a static-output pipeline, not a rendering framework. The configured framework or generator remains responsible for route discovery, rendering, asset bundling, content hashes and JavaScript/CSS minification.

## Data flow

```text
configured static generator
  -> generated output directory
  -> optional route-scoped HTML/CSS optimization
  -> gzip and Brotli sidecars
  -> size report
```

## Modules

| File | Responsibility |
| --- | --- |
| `src/config.mjs` | Load, validate and resolve `ds.config.json`. |
| `src/build.mjs` | Run the configured generator as an argument array without a shell. |
| `src/nuxt-options.mjs` | Apply non-overriding production minification and compression defaults. |
| `src/optimize.mjs` | Process generated HTML, optionally apply Beasties, and refresh compression sidecars. |
| `src/report.mjs` | Measure raw, gzip and Brotli sizes for output assets. |
| `src/cli.mjs` | Expose `init`, `build`, `optimize` and `analyze`. |
| `src/index.mjs` | Expose the Node API at `@ai.all/ds` for DS7, UI and other tools. |
| `nuxt/module.mjs` | Expose the optional Nuxt 4 integration at `@ai.all/ds/nuxt`. |

The optimizer does not rewrite hashed JavaScript or CSS. Compression sidecars are generated from the final contents, including HTML changed by optimization.

## Configuration and paths

Every key and its default: [CONFIG.md](CONFIG.md). Consumers and the Node API: [INTEGRATION.md](INTEGRATION.md).

`ds.config.json` belongs to the project root. Output paths must resolve to a directory inside that root; the project root itself and paths that escape it are rejected. The generator is an executable plus arguments, never a shell command string.

## Beta boundary

The current beta targets pre-rendered static files. It does not own SSR response hooks, hydration, image transcoding, route discovery, CSS class mangling or viewport-based critical CSS extraction.
