<div align="center">
  <img src="https://raw.githubusercontent.com/ai-all-ai/ds/main/brand/ai-all.svg" width="190" alt="AI.ALL" />
  <p><img src="https://raw.githubusercontent.com/ai-all-ai/ds/main/brand/ds.svg" width="56" alt="" /></p>
  <h1>DS</h1>
  <p><strong>Static-site build and delivery optimization.</strong><br />Framework-owned rendering and bundling, with opt-in output processing.</p>
  <p>
    <a href="https://www.npmjs.com/package/@ai.all/ds?activeTab=versions"><img src="https://img.shields.io/npm/v/@ai.all/ds/next?label=npm%20next" alt="npm next" /></a>
    <a href="https://img.shields.io/node/v/@ai.all/ds"><img src="https://img.shields.io/node/v/@ai.all/ds?label=Node.js" alt="Node.js version" /></a>
    <a href="https://github.com/ai-all-ai/ds/actions/workflows/ci.yml"><img src="https://github.com/ai-all-ai/ds/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license" /></a>
  </p>
</div>

```bash
npm install --save-dev @ai.all/ds@next
npx ds init
```

**Status:** Experimental beta on the npm `next` tag. The CLI, API and config may change before 1.0.

## Documentation map

| If you need to                                 | Start with                                          |
| ---------------------------------------------- | --------------------------------------------------- |
| Configure and use the CLI                      | [Quick start](#quick-start) · [Commands](#commands) |
| Start here: choose what your project needs     | [Beginner guide](docs/GUIDE.md)                     |
| Look up every config key and error             | [Configuration](docs/CONFIG.md)                     |
| Use DS from DS7, UI or a Nuxt site             | [Integration and Node API](docs/INTEGRATION.md)     |
| Build an Astro site with Vue islands           | [Astro setup](docs/ASTRO.md)                        |
| Serve the `.br` and `.gz` files                | [Delivery](docs/DELIVERY.md)                        |
| Prepare or publish a beta release              | [Release process](docs/RELEASE.md)                  |
| Choose a generator and output flow             | [Static sites](docs/STATIC-SITES.md)                |
| Configure critical CSS safely                  | [Critical CSS](docs/CRITICAL-CSS.md)                |
| Understand the package design                  | [Architecture](docs/ARCHITECTURE.md)                |
| See the package's standards and limits         | [Agent rules](ALL.md)                               |
| Understand product ownership and compatibility | [AI.ALL ecosystem](docs/ECOSYSTEM.md)               |

## AI.ALL ecosystem

<!-- ecosystem:begin -->
### Product boundaries

| Product | npm `latest` | npm `next` | GitHub release | Responsibility |
| --- | --- | --- | --- | --- |
| [AI.ALL](https://github.com/ai-all-ai/aiall) ([`@ai.all/aiall`](https://www.npmjs.com/package/@ai.all/aiall)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/aiall?label=latest)](https://www.npmjs.com/package/@ai.all/aiall) | [![npm next](https://img.shields.io/npm/v/@ai.all/aiall/next?label=next)](https://www.npmjs.com/package/@ai.all/aiall?activeTab=versions) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/aiall?include_prereleases&label=release)](https://github.com/ai-all-ai/aiall/releases) | AI agent instructions, pack routing, entrypoint synchronization, and ecosystem registry. |
| [DS7](https://github.com/ai-all-ai/ds7) ([`@ai.all/ds7`](https://www.npmjs.com/package/@ai.all/ds7)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ds7?label=latest)](https://www.npmjs.com/package/@ai.all/ds7) | [![npm next](https://img.shields.io/npm/v/@ai.all/ds7/next?label=next)](https://www.npmjs.com/package/@ai.all/ds7?activeTab=versions) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ds7?include_prereleases&label=release)](https://github.com/ai-all-ai/ds7/releases) | Framework-independent web standards, architecture guidance, templates, and quality checks. |
| [UI](https://github.com/ai-all-ai/ui) ([`@ai.all/ui`](https://www.npmjs.com/package/@ai.all/ui)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ui?label=latest)](https://www.npmjs.com/package/@ai.all/ui) | [![npm next](https://img.shields.io/npm/v/@ai.all/ui/next?label=next)](https://www.npmjs.com/package/@ai.all/ui?activeTab=versions) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ui?include_prereleases&label=release)](https://github.com/ai-all-ai/ui/releases) | Vue components, design tokens, a living Brandbook, developer tools, and the Media Engine. |
| [DS](https://github.com/ai-all-ai/ds) ([`@ai.all/ds`](https://www.npmjs.com/package/@ai.all/ds)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ds?label=latest)](https://www.npmjs.com/package/@ai.all/ds) | [![npm next](https://img.shields.io/npm/v/@ai.all/ds/next?label=next)](https://www.npmjs.com/package/@ai.all/ds?activeTab=versions) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ds?include_prereleases&label=release)](https://github.com/ai-all-ai/ds/releases) | Static build orchestration, safe HTML optimization, optional document-matched CSS inlining, compression and size reporting, as a CLI, a Node API and a Nuxt module. |

See [ecosystem boundaries, dependencies, compatibility and verified versions](docs/ECOSYSTEM.md).
<!-- ecosystem:end -->

## Astro SSG and Vue islands

Astro is the primary static generator. Use `mode: "astro-ssg"` and `ds generate` with a project-owned Astro configuration and `@astrojs/vue`. Static components do not load Vue runtime; interactive components require an explicit Astro `client:*` directive. Nuxt projects can use `mode: "nuxt-ssg"` to run the consumer's Nuxt CLI `generate` into `.output/public`. See [Astro setup and current limits](docs/ASTRO.md).

## Overview

DS orchestrates a static build and applies carefully scoped processing to its generated output. It does not replace the framework: Nuxt, Vite, Astro or another generator remains responsible for rendering, route discovery, bundling and content hashes.

- **Static generation:** run the configured framework generator and process its output directory.
- **Standalone JavaScript and CSS:** the framework owns bundling and content hashes. DS minifies the remaining `.css` and `.js` files in the output with esbuild (whitespace and syntax only, names kept). Turn this off with `optimization.assets`.
- **HTML minification:** opt in only after checking hydration and rendered text.
- **Critical CSS:** opt in for explicit generated HTML paths. The beta matches selectors against document markup; it does not calculate viewport-specific above-the-fold CSS.
- **Compression:** write gzip and Brotli sidecars for a static server or CDN configured to serve them.
- **Analysis:** report raw, gzip and Brotli output sizes.

## Requirements

- Node.js 20.19 or newer.
- A static generator that writes an output directory.
- A static server or CDN configured to negotiate and serve `.gz` and `.br` sidecars when using pre-compression ([Delivery](docs/DELIVERY.md)).

## Install

<!-- install:begin -->
Requires Node.js 20.19 or newer. Run the commands in the root folder of your project.

**macOS** (Terminal):

```bash
brew install node                       # once, only if Node.js is missing
npm install --save-dev @ai.all/ds@next
npx ds init
```

**Windows** (PowerShell):

```powershell
winget install OpenJS.NodeJS.LTS        # once, only if Node.js is missing; then open a new window
npm install --save-dev @ai.all/ds@next
npx ds init
```

If PowerShell says that running scripts is disabled, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or type `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.

On macOS the `ds` command is also available outside a project through Homebrew: `brew install ai-all-ai/tap/ds`.
<!-- install:end -->

## Quick start

Install the beta from npm, then initialize the consumer project:

```bash
npm install --save-dev @ai.all/ds@next
npx ds init
```

The starter config runs `npm run generate` into `.output/public`. DS adds `generate:optimized` only when the project already has a `generate` script.

For a Nuxt 4 project, register the optional module:

```ts
export default defineNuxtConfig({
  modules: ['@ai.all/ds/nuxt'],
});
```

The module enables production Vite JavaScript/CSS minification and Nitro gzip/Brotli defaults only when the project has not set those options explicitly. The active framework build owns bundle generation and filenames. Options (`ds: { minify, compression }`) and how to switch them off: [Integration](docs/INTEGRATION.md#nuxt-module-options).

Run the optimized build when the script is available:

```bash
npm run generate:optimized
```

For Astro, set `mode` to `astro-ssg`, configure Astro and `@astrojs/vue`, then run `ds generate`. For a Vue site without Astro or Nuxt, set `mode` to `vue-ssg` and provide the render entry described in [Configuration](docs/CONFIG.md). A folder of finished HTML, CSS and JS uses `static-html` with `staticHtml.sourceDir`. A Vite/Vue single-page build uses `vue-spa`, and a Nuxt SSR or hybrid build uses `nuxt-build`; both run your generator command with `ds build` and are not pre-rendered static sites. Other generators use the `custom` command mode with `ds build`. For example:

```json
{
  "mode": "astro-ssg",
  "generator": {
    "outputDir": "dist"
  }
}
```

To process existing output instead, run the generator followed by:

```bash
npx ds optimize
npx ds analyze
```

## Commands

- ds doctor [--cwd <project>] [--json] reports Node, package manager, framework, and Astro/Vue/Vite/Nuxt versions.
- ds init --dry-run prints the planned config action without writing files.
- ds build --dry-run validates configuration and prints the generator command, output directory, and optimization settings without running the generator.

| Command                               | Purpose                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ds init`                             | Create the starter config and add an optimized generation script when the project has a `generate` script. |
| `ds generate`                         | Run the static adapter for `astro-ssg`, `nuxt-ssg`, `vue-ssg` or `static-html` and optimize its staged output. |
| `ds build`                            | Run the configured custom generator and optimize its output.                                               |
| `ds optimize [--dir <path>]`          | Optimize an existing output directory.                                                                     |
| `ds analyze [--dir <path>] [--json]`  | Report raw, gzip and Brotli sizes.                                                                         |
| `ds verify [--dir <path>] [--strict]` | Check local HTML routes and assets, optionally rejecting localhost URLs.                                   |
| `ds clean [--dir <path>] [--dry-run]` | Remove the configured output directory.                                                                    |

## Node API

Other tools, such as DS7 and UI, can call DS directly instead of spawning the CLI:

```js
import {
  defineConfig,
  loadConfig,
  build,
  generate,
  analyze,
  verify,
  resolveOutputDirectory,
  optimizeOutput,
  formatReport,
} from '@ai.all/ds';

const config = await loadConfig(process.cwd());
const dir = await resolveOutputDirectory(
  process.cwd(),
  config.generator.outputDir,
);
const result = await optimizeOutput(dir, config.optimization);
console.log(formatReport(result.report, config.generator.outputDir));
```

The root export also provides `DEFAULT_CONFIG`, `validateConfig`, `resolveConfig`, `doctor`, `runGenerator`, `analyzeOutput` and `applyProductionDefaults`, with TypeScript declarations. Signatures and return values: [Node API](docs/INTEGRATION.md#node-api).

Generator commands are configured as an executable and argument array; DS does not run them through a shell. Output directories must stay inside the project root.

## Optimization defaults and limits

- Nuxt's `nuxt generate` prerenders pages into `.output/public`; explicit dynamic routes belong in Nuxt's `nitro.prerender.routes`.
- DS minifies standalone `.css` and `.js` files only when you switch on `optimization.assets.minifyCss` or `minifyJs` (both off by default). Names stay the same, files that reference a source map are skipped, and no file grows. Leave it off when something compares these files with their hashes (integrity attributes, framework manifests).
- HTML minification and critical CSS are disabled by default.
- Critical CSS requires explicit generated `.html` paths. Beasties matches CSS selectors against the document, not a browser viewport. The source stylesheet remains unchanged, so matching rules may be transferred both inline and externally.
- Gzip and Brotli sidecars are enabled by default for compressible files. The web server or CDN must negotiate and serve them.

See [static generation](docs/STATIC-SITES.md) and [critical CSS](docs/CRITICAL-CSS.md) before enabling post-processing.

## Release

Versioning, release steps and rules: [docs/RELEASE.md](docs/RELEASE.md). The change history is in [CHANGELOG.md](CHANGELOG.md). The package is a pre-release on the npm `next` tag; its CLI, API and config may change before a stable release.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
