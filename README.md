<div align="center">
  <img src="https://raw.githubusercontent.com/ai-all-ai/ds/main/brand/ai-all.svg" width="190" alt="AI.ALL" />
  <p><img src="https://raw.githubusercontent.com/ai-all-ai/ds/main/brand/ds.svg" width="56" alt="" /></p>
  <h1>DS</h1>
  <p><strong>Static-site build and delivery optimization.</strong><br />Framework-owned rendering and bundling, with opt-in output processing.</p>
  <p>
    <a href="https://www.npmjs.com/package/@ai.all/ds"><img src="https://img.shields.io/npm/v/@ai.all/ds?label=npm" alt="npm" /></a>
    <a href="https://img.shields.io/node/v/@ai.all/ds"><img src="https://img.shields.io/node/v/@ai.all/ds?label=Node.js" alt="Node.js version" /></a>
    <a href="https://github.com/ai-all-ai/ds/actions/workflows/ci.yml"><img src="https://github.com/ai-all-ai/ds/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license" /></a>
  </p>
</div>

```bash
npm install --save-dev @ai.all/ds
npx ds init
```

DS runs a static site generator, or takes a folder of finished files, and optimizes, checks and measures the output. It does not replace the framework: Astro, Nuxt, Vite or another generator keeps rendering, route discovery, bundling and content hashes. It does not deploy the site.

## Documentation map

| If you need to                                 | Start with                                          |
| ---------------------------------------------- | --------------------------------------------------- |
| Configure and use the CLI                      | [Quick start](#quick-start) · [Commands](#commands) |
| Choose what your project needs, or fix an error | [Beginner guide](docs/GUIDE.md)                     |
| Look up every config key                       | [Configuration](docs/CONFIG.md)                     |
| Look up commands, flags and modes              | [Reference](docs/REFERENCE.md)                      |
| Make CSS, JavaScript and class names smaller   | [Minification](docs/MINIFY.md)                      |
| See what was tested, and where                 | [Verification results](docs/TEST-RESULTS.md)        |
| Use DS from DS7, a Nuxt site or another tool   | [Integration and Node API](docs/INTEGRATION.md)     |
| Build an Astro site with Vue islands           | [Astro setup](docs/ASTRO.md)                        |
| Serve the `.br` and `.gz` files                | [Delivery](docs/DELIVERY.md)                        |
| Prepare or publish a release                   | [Release process](docs/RELEASE.md)                  |
| Choose a generator and output flow             | [Static sites](docs/STATIC-SITES.md)                |
| Configure critical CSS safely                  | [Critical CSS](docs/CRITICAL-CSS.md)                |
| Understand the package design                  | [Architecture](docs/ARCHITECTURE.md)                |
| See the package's standards and limits         | [Agent rules](ALL.md)                               |
| Understand product ownership and compatibility | [AI.ALL ecosystem](docs/ECOSYSTEM.md)               |

## Install

<!-- install:begin -->
Requires Node.js 20.19 or newer. Run the commands in the root folder of your project.

**macOS** (Terminal):

```bash
brew install node                  # once, only if Node.js is missing
npm install --save-dev @ai.all/ds
npx ds init
```

**Windows** (PowerShell):

```powershell
winget install OpenJS.NodeJS.LTS   # once, only if Node.js is missing; then open a new window
npm install --save-dev @ai.all/ds
npx ds init
```

If PowerShell says that running scripts is disabled, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or type `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.

On macOS the `ds` command is also available outside a project through Homebrew: `brew install ai-all-ai/tap/ds`.
<!-- install:end -->

## Quick start

`npx ds init` writes `ds.config.json`, which runs `npm run generate` and expects the site in `.output/public`. For Astro, Vue, plain HTML and other sites, name the mode instead, for example `npx ds init --mode astro-ssg`; the [beginner guide](docs/GUIDE.md#choose-the-mode) helps to choose one.

```bash
npx ds build      # run the generator, then optimize its output
npx ds verify     # check local links and files
npx ds preview    # open the printed address in a browser
```

To process a site that is already built:

```bash
npx ds optimize
npx ds analyze
```

A Nuxt 4 project can also load the [Nuxt module](docs/INTEGRATION.md#nuxt-module-options), which switches on minification and compression in the framework's own build.

## Commands

| Command                               | Purpose                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ds doctor [--json]`                  | Report Node, package manager, framework versions and static compatibility.                                 |
| `ds init`                             | Create the starter config and add an optimized generation script when the project has a `generate` script. |
| `ds generate`                         | Run the static adapter for `astro-ssg`, `nuxt-ssg`, `vue-ssg` or `static-html` and optimize its staged output. |
| `ds build`                            | Run the adapter or generator command of the configured mode and optimize its output.                       |
| `ds optimize [--dir <path>]`          | Optimize an existing output directory.                                                                     |
| `ds analyze [--dir <path>] [--json]`  | Report raw, gzip and Brotli sizes.                                                                         |
| `ds verify [--dir <path>] [--strict]` | Check local HTML routes and assets, including `srcset` and media files, optionally rejecting localhost URLs. |
| `ds preview [--dir <path>]`           | Serve the output on localhost with clean URLs, `404.html` and precompressed files.                         |
| `ds clean [--dir <path>] [--dry-run]` | Remove the configured output directory.                                                                    |

Every flag: [Reference](docs/REFERENCE.md).

## Optimization steps

Only compression and the file manifest are on by default. Every other step is a choice in `ds.config.json`.

| Step | Default | Details |
| --- | --- | --- |
| Run the site generator, or take a finished folder | by mode | [Modes](docs/REFERENCE.md#modes) |
| Write gzip and Brotli copies and a file manifest | on | [Delivery](docs/DELIVERY.md) |
| Minify CSS, JavaScript and HTML | off | [Minification](docs/MINIFY.md) |
| Inline the CSS that matches chosen pages | off | [Critical CSS](docs/CRITICAL-CSS.md) |
| Fail the build over a size budget, write hosting files, cache results | off | [Beginner guide](docs/GUIDE.md) |
| Report sizes, check links, preview the result | command | [Commands](#commands) |

## Node API

Other tools can call DS directly instead of spawning the CLI:

```js
import { build, formatReport, loadConfig } from '@ai.all/ds';

const root = process.cwd();
const config = await loadConfig(root);
const result = await build(root, config);
console.log(formatReport(result.report, config.generator.outputDir));
```

All exports, signatures and return values: [Node API](docs/INTEGRATION.md#node-api).

## AI.ALL ecosystem

<!-- ecosystem:begin -->
### Product boundaries

| Product | npm `latest` | GitHub release | Responsibility |
| --- | --- | --- | --- |
| [AI.ALL](https://github.com/ai-all-ai/aiall) ([`@ai.all/aiall`](https://www.npmjs.com/package/@ai.all/aiall)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/aiall?label=latest)](https://www.npmjs.com/package/@ai.all/aiall) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/aiall?label=release)](https://github.com/ai-all-ai/aiall/releases) | AI agent instructions, pack routing, entrypoint synchronization, and ecosystem registry. |
| [DS7](https://github.com/ai-all-ai/ds7) ([`@ai.all/ds7`](https://www.npmjs.com/package/@ai.all/ds7)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ds7?label=latest)](https://www.npmjs.com/package/@ai.all/ds7) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ds7?label=release)](https://github.com/ai-all-ai/ds7/releases) | Framework-independent web standards, architecture guidance, templates, and quality checks. |
| [UI](https://github.com/ai-all-ai/ui) ([`@ai.all/ui`](https://www.npmjs.com/package/@ai.all/ui)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ui?label=latest)](https://www.npmjs.com/package/@ai.all/ui) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ui?label=release)](https://github.com/ai-all-ai/ui/releases) | Vue components, design tokens, a living Brandbook, developer tools, and the Media Engine. |
| [DS](https://github.com/ai-all-ai/ds) ([`@ai.all/ds`](https://www.npmjs.com/package/@ai.all/ds)) | [![npm latest](https://img.shields.io/npm/v/@ai.all/ds?label=latest)](https://www.npmjs.com/package/@ai.all/ds) | [![GitHub release](https://img.shields.io/github/v/release/ai-all-ai/ds?label=release)](https://github.com/ai-all-ai/ds/releases) | Static build orchestration, safe HTML optimization, optional document-matched CSS inlining, compression and size reporting, as a CLI, a Node API and a Nuxt module. |

See [ecosystem boundaries, dependencies, compatibility and verified versions](docs/ECOSYSTEM.md).
<!-- ecosystem:end -->

## Release

**Pushing a version tag publishes the package to npm.** Steps: [release guide](docs/RELEASE.md). Changes in each version: [CHANGELOG.md](CHANGELOG.md).

## Graph navigation

When Graphify is installed, refresh project navigation after structural code or documentation changes:

```bash
npm run graphify:update
npm run graphify:check
```

Commit `graphify-out/graph.json`, `graphify-out/GRAPH_REPORT.md` and `graphify-out/wiki/index.md`.
Leave cache, HTML, hidden build state and generated community articles out of Git.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
