# Using DS from DS7 and UI

DS is the build-output layer of the AI.ALL ecosystem. DS7 and UI depend on it; DS depends on neither.

| Consumer | Uses | For |
| --- | --- | --- |
| DS7 | CLI `ds build`, Node API, Nuxt module | `generate:optimized` in initialized projects, size reports next to `ds7 audit perf`. |
| UI | Nuxt module, Node API | Production minification and compression defaults for the brandbook and Nuxt sites using UI. |
| A site | CLI or Nuxt module | Optimized static output without extra tooling. |

## In a Nuxt site

```bash
npm install --save-dev @ai.all/ds@next
npx ds init
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@ai.all/ds/nuxt'],
});
```

```bash
npm run generate:optimized   # nuxt generate, then ds optimize on .output/public
```

## Nuxt module options

The module only acts in production builds and never overrides a value the project set itself.

```ts
export default defineNuxtConfig({
  modules: ['@ai.all/ds/nuxt'],
  ds: {
    minify: true,                          // vite.build.minify and cssMinify, when unset
    compression: { gzip: true, brotli: true }, // nitro.compressPublicAssets, when unset
  },
});
```

| Option | Default | Effect | Off |
| --- | --- | --- | --- |
| `minify` | `true` | Sets `vite.build.minify` and `vite.build.cssMinify` to `true` if the project left them unset. | `minify: false` |
| `compression.gzip` / `compression.brotli` | `true` | Sets `nitro.compressPublicAssets` (or its missing keys). | `compression: false`, or set the key to `false` |

## Node API

```js
import { loadConfig, resolveOutputDirectory, runGenerator, optimizeOutput, analyzeOutput, formatReport } from '@ai.all/ds';
```

| Export | Signature | Returns / throws |
| --- | --- | --- |
| `DEFAULT_CONFIG` | object | The config `ds init` writes. |
| `loadConfig(root, file = 'ds.config.json')` | async | Validated config merged with defaults. Throws when the file is missing, not JSON or invalid. |
| `validateConfig(object)` | sync | A normalized copy. Throws on the first invalid key. |
| `resolveOutputDirectory(root, dir)` | async | Real path of `dir`. Throws when it is not a directory inside `root`. |
| `runGenerator(command, cwd)` | async | Resolves when the command exits with 0, rejects otherwise. No shell. |
| `optimizeOutput(dir, config.optimization)` | async | `{ htmlFiles, changedHtmlFiles, criticalCssFiles, gzipFiles, brotliFiles, addedOrUpdatedSidecars, initialFileCount, report }` |
| `analyzeOutput(dir)` | async | `report`: `{ fileCount, totalRawBytes, compressible: { files, rawBytes, gzipBytes, brotliBytes }, groups: { html, css, javascript, other } }`. `.gz` and `.br` files are not counted. |
| `formatReport(report, label)` | sync | The text table `ds analyze` prints. |
| `applyProductionDefaults(nuxt, options)` | sync | What the Nuxt module runs; for tools that configure Nuxt themselves. |

Typical use from another tool:

```js
const root = process.cwd();
const config = await loadConfig(root);
await runGenerator(config.generator.command, root);
const dir = await resolveOutputDirectory(root, config.generator.outputDir);
const result = await optimizeOutput(dir, config.optimization);
console.log(formatReport(result.report, config.generator.outputDir));
```

## Versions

DS is a beta on npm `next`. Consumers pin a range such as `^0.1.0-beta.0` and update DS before DS7 and UI, so the ecosystem moves in the order DS, AI.ALL, UI, DS7.
