# DS — Agent Rules

> DS is the static-output optimization engine in the AI.ALL ecosystem. Read this file before changing code or documentation.

## Product boundary

- Frameworks own rendering, route discovery, bundling, content hashing and framework-specific minification.
- DS can run the Astro, Nuxt or Vue SSG adapter, or a configured static generator; optimize its generated HTML; minify standalone CSS and JS files; optionally inline document-matched CSS; write gzip/Brotli sidecars; and report output sizes.
- Standalone `.css` and `.js` files may be minified (`optimization.assets.minifyCss` and `minifyJs`, off by default). Never change file names, skip files that reference a source map, keep JavaScript identifiers intact, and leave the option off when hashes or integrity attributes are checked.
- Critical CSS is opt-in and must target explicit generated HTML paths. Preserve the source stylesheet and test the rendered result.
- Beasties matches selectors against the generated document; it does not measure a browser viewport. Do not describe this mode as viewport-accurate above-the-fold extraction.
- Follow semantic versioning for public CLI, Node API, and configuration changes, and do not publish without maintainer approval.

## Engineering rules

- Code, comments, identifiers, technical documentation and commit messages are in English.
- Prefer small, explicit changes and preserve existing user configuration.
- Validate all configuration before writing generated output. Errors must be actionable and non-zero.
- Execute generator commands as argument arrays without a shell.
- Add tests and a changelog entry for every user-visible behavior change.
- Run `npm run verify` before declaring work complete.
- Do not commit or push unless the owner explicitly asks.

## Entry points

- [README.md](README.md): installation, commands and configuration.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): package modules and data flow.
- [docs/STATIC-SITES.md](docs/STATIC-SITES.md): static generation and post-processing.
- [docs/CRITICAL-CSS.md](docs/CRITICAL-CSS.md): supported CSS inlining modes and limits.
- [docs/CONFIG.md](docs/CONFIG.md): every config key, defaults and errors.
- [docs/INTEGRATION.md](docs/INTEGRATION.md): DS7, UI, Nuxt module options and the Node API.
- [docs/DELIVERY.md](docs/DELIVERY.md): serving pre-compressed files.

## CLI diagnostics

Use ds doctor [--json] to inspect the local runtime and framework availability. Use ds init --dry-run and ds build --dry-run to preview supported actions without modifying project files or running its generator.

## Astro adapter

Prioritize Astro static generation and explicit Vue islands. Keep content server-rendered by default. Hydration is chosen by project client directives. Read docs/ASTRO.md before changing the adapter or claiming island compatibility.
