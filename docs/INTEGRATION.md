# Integration and Node API

This guide covers DS inside DS7, in Astro and Nuxt sites, and as a Node API. It is for sites and tools that call DS from their own build.

DS is the build-output layer of the AI.ALL ecosystem. DS7 depends on it and runs it as `ds7 build` and `ds7 ds …`. UI and AI.ALL do not depend on it, and DS depends on none of them.

| Consumer | Uses                                  | For                                                                                         |
| -------- | ------------------------------------- | ------------------------------------------------------------------------------------------- |
| DS7      | CLI, as `ds7 build` and `ds7 ds …`    | Optimized builds in projects that have DS7; a DS version installed in the project wins.     |
| A site   | CLI or Nuxt module                    | Optimized static output without extra tooling.                                              |
| A tool   | Node API                              | The same pipeline without spawning the CLI.                                                 |

## Technology catalog

DS7 owns the rules; DS builds and optimises the output and measures it against those rules. The [DS7 technology catalog](https://github.com/ai-all-ai/ds7/blob/main/01-architecture/TECHNOLOGY-PROFILES.md) gives each technology a permanent ID, its default, when it applies, alternatives and limits, and the test that proves it. DS implements these IDs:

| ID | DS feature | Default |
| --- | --- | --- |
| `RENDER-ASTRO-01` | `astro-ssg` mode, Vue islands | project choice |
| `BUILD-NUXT-01` | `nuxt-ssg` and `nuxt-build` modes, Nuxt module | project choice |
| `BUILD-ASSETS-01` | `optimization.assets.minifyCss`, `minifyJs` | off |
| `BUILD-HTML-MINIFY-01` | `optimization.html.minify` | off |
| `BUILD-CRITICAL-CSS-01` | `optimization.criticalCss` | off |
| `CSS-MANGLE-01` | `mangle` | off |
| `DELIVERY-COMPRESS-01` | `optimization.compression` | on |
| `BUILD-MANIFEST-01` | `optimization.manifest`, `ds verify --hashes` | on |
| `PERF-BUDGET-01` | `optimization.budgets` (the numbers come from the project's DS7 policy) | off |
| `BUILD-CACHE-01` | `optimization.cache` | off |
| `DELIVERY-HOSTING-01` | `optimization.deploy.profile` | off |
| `DEV-PREVIEW-01` | `ds preview` | command |
| `CSS-PURGE-01` | `optimization.cssPurge` | off |
| `CSS-TARGETS-01` | `optimization.cssTargets` | off |

DS has no image processing and no quality checks (SEO, accessibility, Lighthouse). Quality checks and the image commands belong to DS7, the Media Engine to UI. To choose options, start with the [beginner guide](GUIDE.md).

## In an Astro site

Install Astro, `@astrojs/vue`, Vue and DS in the site. Keep the project's Astro
configuration and route files in the project; DS owns only the build adapter.
Choose `mode: "astro-ssg"`, set `generator.outputDir`, then run `ds generate`.
The framework's explicit `client:*` directives decide island hydration.

## In a Nuxt site

```bash
npm install --save-dev @ai.all/ds
npx ds init
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@ai.all/ds/nuxt'],
});
```

```bash
npm run generate:optimized   # ds build: the generate script, then optimization of .output/public
```

Alternatively set `mode: "nuxt-ssg"` in `ds.config.json` and run `ds generate`.
For a Vue site with its own render entry, set `mode: "vue-ssg"` (see [Configuration](CONFIG.md)).
DS invokes the locally installed Nuxt CLI without a shell, requires the native
`.output/public` directory, preserves an existing output if generation or
optimization fails, then measures and compresses the generated public files.

## Nuxt module options

The module only acts in production builds and never overrides a value the project set itself.

```ts
export default defineNuxtConfig({
  modules: ['@ai.all/ds/nuxt'],
  ds: {
    minify: true, // vite.build.minify and cssMinify, when unset
    compression: { gzip: true, brotli: true }, // nitro.compressPublicAssets, when unset
  },
});
```

| Option                                    | Default | Effect                                                                                        | Off                                             |
| ----------------------------------------- | ------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `minify`                                  | `true`  | Sets `vite.build.minify` and `vite.build.cssMinify` to `true` if the project left them unset. | `minify: false`                                 |
| `compression.gzip` / `compression.brotli` | `true`  | Sets `nitro.compressPublicAssets` (or its missing keys).                                      | `compression: false`, or set the key to `false` |

Install the module from npm, from a packed tarball (`npm pack`, then `npm install ./ai.all-ds-<version>.tgz`) or as a linked folder (`npm link` or a `file:` dependency). The module does not import `nuxt/kit`, so a linked copy loads even though Node cannot resolve `nuxt` from the DS folder.

## Node API

Import from `@ai.all/ds`. TypeScript declarations ship in the package.

| Export                                      | Signature | Returns / throws                                                                                                                                                                      |
| ------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DEFAULT_CONFIG`                            | object    | The config `ds init` writes.                                                                                                                                                          |
| `loadConfig(root, file = 'ds.config.json')` | async     | Validated config merged with defaults. Throws when the file is missing, not JSON or invalid.                                                                                          |
| `validateConfig(object)`                    | sync      | A normalized copy. Throws on the first invalid key.                                                                                                                                   |
| `defineConfig(object)`                      | sync      | Validate and return a config object with safe defaults.                                                                                                                               |
| `resolveConfig(root, file?)`                | async     | Alias for `loadConfig`.                                                                                                                                                               |
| `doctor(root?)`                             | async     | Runtime, package manager, framework versions and conflict warnings.                                                                                                                   |
| `build(root, config?)`                      | async     | Run the adapter or generator command of the configured mode; typed `DSBuildError` on failure.                                                                                              |
| `generate(root, config?)`                   | async     | Generate the configured static site for `astro-ssg`, `nuxt-ssg`, `vue-ssg` or `static-html`. Rejects `custom`, `vue-spa` and `nuxt-build`.                                                                                                                       |
| `analyze(dir)`                              | async     | Analyze raw, gzip and Brotli output sizes.                                                                                                                                            |
| `verify(dir, options?)`                     | async     | Validate local HTML routes/assets; strict mode also rejects localhost URLs.                                                                                                           |
| `resolveOutputDirectory(root, dir)`         | async     | Real path of `dir`. Throws when it is not a directory inside `root`.                                                                                                                  |
| `runGenerator(command, cwd)`                | async     | Resolves when the command exits with 0, rejects otherwise. No shell.                                                                                                                  |
| `optimizeOutput(dir, config.optimization)`  | async     | `{ htmlFiles, changedHtmlFiles, criticalCssFiles, gzipFiles, brotliFiles, addedOrUpdatedSidecars, initialFileCount, assets, manifestFiles, deployFiles, cache, report }`                                                         |
| `analyzeOutput(dir)`                        | async     | `report`: `{ fileCount, totalRawBytes, compressible: { files, rawBytes, gzipBytes, brotliBytes }, groups: { html, css, javascript, other } }`. `.gz` and `.br` files are not counted. |
| `formatReport(report, label)`               | sync      | The text table `ds analyze` prints.                                                                                                                                                   |
| `applyProductionDefaults(nuxt, options)`    | sync      | What the Nuxt module runs; for tools that configure Nuxt themselves.                                                                                                                  |
| `resolvePlannedOutputDirectory(root, dir)` | async | Absolute path of an output folder that may not exist yet. Throws for paths outside `root` and for symbolic links. |
| `buildAstro`, `buildNuxt`, `buildVueSsg`, `buildStaticHtml` | async | One adapter without a config file: `(root, outputDir, optimization, …)`. `build` calls them for you. |
| `writeManifest(dir)`, `checkManifest(dir)` | async | Write `ds-manifest.json`; compare the output with it: `{ valid, manifestMissing, changed, missing, unlisted }`. |
| `MANIFEST_NAME`, `MANIFEST_SCHEMA_VERSION` | constants | `ds-manifest.json` and `1`. |
| `writeDeployFiles(dir, deploy)`, `DEPLOY_PROFILES` | async, constant | Write the hosting files of one profile and return their names; the list of profiles. |
| `createPreviewServer(dir, options?)`, `resolveRequest(root, path)` | sync, async | The `ds preview` server; the file that answers a request path, or `null`. |
| `createCache(settings, context?)` | sync | The cache behind `optimization.cache`: `get`, `set` and `stats`. |
| `normalizeBasePath(value)` | sync | `/docs` for `docs`, `/docs/` and `/docs`; an empty string for no base path. |
| `DSBuildError` | class | Error with code `DS_BUILD_FAILED` that `build` and `generate` throw. |

The Astro `build` result includes `islandManifest` with each generated page,
component/renderer assets, hydration strategy and options. When class mangling is
enabled it also includes the private transform report. The CLI prints counts,
not the private class mapping.

Typical use from another tool:

```js
import {
  formatReport,
  loadConfig,
  optimizeOutput,
  resolveOutputDirectory,
  runGenerator,
} from '@ai.all/ds';

const root = process.cwd();
const config = await loadConfig(root);
await runGenerator(config.generator.command, root);
const dir = await resolveOutputDirectory(root, config.generator.outputDir);
const result = await optimizeOutput(dir, config.optimization);
console.log(formatReport(result.report, config.generator.outputDir));
```

## Versions

DS is stable on npm `latest` and follows semantic versioning. DS7 pins a caret range of the DS version it tested. A coordinated release goes in this order: AI.ALL (it owns the shared release workflow and the ecosystem pages), then UI and DS, then DS7.
