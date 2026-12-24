# Configuration

`ds init` writes `ds.config.json` in the project root. Every key is validated before any file is written; an unknown key, a wrong type or a missing value stops the command with a non-zero exit. Keys left out take the defaults below. The JSON Schema is [`ds.config.schema.json`](../ds.config.schema.json).

```json
{
  "$schema": "https://raw.githubusercontent.com/ai-all-ai/ds/main/ds.config.schema.json",
  "schemaVersion": 1,
  "generator": {
    "command": ["npm", "run", "generate"],
    "outputDir": ".output/public"
  },
  "optimization": {
    "html": { "minify": false },
    "criticalCss": {
      "enabled": false,
      "routes": [],
      "allowRules": [],
      "preload": "body"
    },
    "compression": { "gzip": true, "brotli": true }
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

| Key                                   | Type                                 | Default                      | Meaning                                                                                                                                                  |
| ------------------------------------- | ------------------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode` | `astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`, `vue-spa`, `nuxt-build`, or `custom` | `custom` | Select the adapter. `astro-ssg`: Astro build. `nuxt-ssg`: `nuxt generate`; expects `.output/public`. `vue-ssg`: project render entry. `static-html`: copy and optimize a folder of finished HTML. `vue-spa`: run the generator command for a Vite/Vue single-page build and require `index.html`. `nuxt-build`: run the generator command for a Nuxt SSR or hybrid build and optimize the output folder. `custom`: any generator command. |
| `schemaVersion`                       | `1`                                  | `1`                          | Config format version. Required.                                                                                                                         |
| `generator.command`                   | string array                         | `["npm", "run", "generate"]` | Executable and arguments that `ds build` runs. Never passed through a shell.                                                                             |
| `generator.outputDir`                 | string                               | `.output/public`             | Generated site, relative to the project root. Must resolve inside the project, also through symbolic links.                                              |
| `vueSsg.entry`                        | string                               | `ds.ssr.mjs`                 | For `vue-ssg` mode: module that exports `routes` (array or function) and `render(path)`, which returns a full HTML document. Relative to the project root; must stay inside it. |
| `vueSsg.crawl.enabled` | boolean | `false` | For `vue-ssg`: after rendering the listed routes, follow internal links in the rendered pages and render the pages they point to. Only absolute paths are followed (`/team`); external URLs, `//host` URLs, paths with a file extension, query strings and fragments are dropped. A discovered page that fails to render is skipped and reported, not fatal. |
| `vueSsg.crawl.maxPages` | integer 1 to 10000 | `100` | Upper bound for all pages, listed routes plus discovered ones. Links beyond the bound are reported as skipped. |
| `staticHtml.sourceDir` | string | `public` | For `static-html` mode: folder with finished HTML, CSS and JS, relative to the project root. It must be inside the project, must not be the project root, and must not contain or sit inside `generator.outputDir`. DS copies it to staging; the source is never changed. |
| `optimization.assets.minifyCss`       | boolean                              | `false`                      | Minify standalone `.css` files with esbuild (whitespace and syntax only). A file changes only if the result is smaller. Files that reference a source map are skipped. |
| `optimization.assets.minifyJs`        | boolean                              | `false`                      | Minify standalone `.js` files with esbuild (whitespace and syntax only). Identifiers and globals are not renamed. Same rules as `minifyCss`. |
| `optimization.assets.shortenModuleNames` | boolean | `false` | Rename local names to 1 to 2 characters (esbuild `minifyIdentifiers`) in ES module files: `.mjs`, and `.js` files that start a line with `import` or `export`. Exported names, imports and `window.*` properties keep their names. Classic scripts are never renamed, because their top-level names are global. Needs `minifyJs` to be on. |
| `optimization.budgets.javascriptGzipKb` | positive number or `null`           | `null`                       | Fail the build when the total gzip size of all `.js` files in the output exceeds this value, in KiB. `null` turns the check off. The output is not replaced. |
| `optimization.budgets.cssGzipKb`      | positive number or `null`            | `null`                       | Same check for all `.css` files. |
| `optimization.deploy.profile` | `null`, `netlify`, `cloudflare-pages`, `github-pages`, `vercel`, `nginx` or `apache` | `null` | Write the hosting files for that provider into the output folder (see [DELIVERY.md](DELIVERY.md)). DS never deploys. |
| `optimization.deploy.immutablePaths` | string array | `["_astro/", "_nuxt/", "assets/"]` | Output folders whose files have content hashes in their names. They get a one-year `immutable` cache header; everything else must revalidate. Relative folders only, no `..`. |
| `optimization.cache.enabled` | boolean | `false` | Reuse minification and compression results for files whose bytes did not change. The generator still runs in full; this is not an incremental build. |
| `optimization.cache.dir` | string | `node_modules/.cache/ds` | Cache folder, relative to the project root, never outside it. Safe to delete. |
| `optimization.manifest` | boolean | `true` | Write `ds-manifest.json` (sha256 and size of every output file). `ds verify --hashes` needs it. |
| `optimization.html.minify`            | boolean                              | `false`                      | Minify generated HTML (see below).                                                                                                                       |
| `optimization.criticalCss.enabled`    | boolean                              | `false`                      | Inline document-matched CSS with Beasties. Needs at least one route.                                                                                     |
| `optimization.criticalCss.routes`     | string array                         | `[]`                         | Exact `.html` paths relative to `outputDir`, for example `index.html`, `es/index.html`. No `..`, no absolute paths; every path must exist in the output. |
| `optimization.criticalCss.allowRules` | string array                         | `[]`                         | Selectors to keep although they are absent from the prerendered markup (states added by JavaScript).                                                     |
| `optimization.criticalCss.preload`    | `"body"` or `false`                  | `"body"`                     | How the remaining stylesheets load. `false` keeps the original render-blocking links.                                                                    |
| `optimization.compression.gzip`       | boolean                              | `true`                       | Write `.gz` next to every compressible file.                                                                                                             |
| `optimization.compression.brotli`     | boolean                              | `true`                       | Write `.br` next to every compressible file.                                                                                                             |
| `mangle.mode`                         | enum                                 | `safe`                       | Class mangler mode: `safe`, `advanced`, `aggressive`, or `audit`.                                                                                        |
| `mangle.classes`                      | boolean                              | `false`                      | Enable private class rewriting in HTML and styles. Works for every mode that writes HTML pages (not `nuxt-build`).                                                                  |
| `mangle.privatePrefixes`              | string array                         | `[]`                         | Explicitly private class prefixes eligible for rewriting. Public project/UI classes should not use these prefixes.                                       |
| `mangle.preserve`                     | string array                         | `[]`                         | Exact class names or `*` patterns to keep unchanged.                                                                                                     |
| `mangle.dynamic`                      | enum                                 | `preserve-and-report`        | Unresolved runtime class/selector access keeps candidate names unchanged and reports the reason.                                                         |
| `mangle.externalCss` | boolean | `false` | Also rename private classes that are defined in external `.css` files, in the CSS files and in the HTML together. A stylesheet pinned by an `integrity` attribute is never rewritten, and its classes stay. |
| `mangle.scriptedPages` | `protect` or `analyze` | `protect` | For generators other than Astro: classes on a page that loads or inlines JavaScript stay unchanged (`protect`), because client code may rebuild markup from the original names. `analyze` relies on static analysis of that JavaScript only; use it after checking the pages in a browser. |

Class mangling is experimental. It works for `astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`, `vue-spa` and `custom`. `advanced` and `aggressive` rewrite only classes proven private through the configured `privatePrefixes`, the generated HTML, the CSS AST (inline styles, and external stylesheets when `mangle.externalCss` is on) and JavaScript AST checks. Classes on hydrated pages (Astro islands, or any page with JavaScript outside Astro unless `scriptedPages` is `analyze`), referenced by static selectors or touched by unresolved dynamic code are preserved. The audit report exposes the proposed mapping through the build API; it does not rewrite class names. DS does not yet rename keyframes, custom properties, IDs, or source components. Keep `mode: "safe"` until visual and hydration checks pass for the project's routes.

Compressible files: `.html`, `.htm`, `.css`, `.js`, `.mjs`, `.cjs`, `.json`, `.map`, `.svg`, `.txt`, `.wasm`, `.webmanifest`, `.xml`. Gzip uses level 9, Brotli quality 11. When a compressor is switched off, DS creates no new sidecars, but it rewrites an existing `.gz` or `.br` that no longer matches its file, for example one written by the framework before DS minified the file.

## What HTML minification changes

It is conservative on purpose: whitespace is collapsed but one space is kept where the browser would render one (`conservativeCollapse`), comments are kept (frameworks use them as hydration markers), optional tags are kept, and inline `<style>` and `<script>` are not touched, because the framework has already minified them. Check hydration and rendered text after switching it on.

## Common errors

| Message                                                          | Fix                                                                                            |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `Configuration not found … Run "ds init" first.`                 | Run `npx ds init`, or pass `--config <file>`.                                                  |
| `The output directory must be a child of the project directory.` | Point `generator.outputDir` (or `--dir`) at a folder inside the project, not the project root. |
| `Output path is not a directory` / `ENOENT`                      | Run the generator first, or check `outputDir`.                                                 |
| `Critical CSS route does not exist in the output: …`             | Fix the path in `criticalCss.routes`; it is relative to `outputDir` and ends in `.html`.       |
| `List at least one path in optimization.criticalCss.routes …`    | Add a route or set `criticalCss.enabled` to `false`.                                           |
| `Generator failed with exit code N.`                             | The framework build failed; its own output above the message says why.                         |
| `Unknown … option: …`                                            | Remove or correct the key; DS rejects unknown keys so typos do not pass silently.              |
