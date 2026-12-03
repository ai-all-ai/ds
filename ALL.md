# DS — Agent Rules

> DS is an experimental static-output optimization engine in the AI.ALL ecosystem. Read this file before changing code or documentation.

## Product boundary

- Frameworks own rendering, route discovery, bundling, content hashing and framework-specific minification.
- DS can run a configured static generator, optimize its generated HTML, optionally inline document-matched CSS, write gzip/Brotli sidecars and report output sizes.
- Never rewrite hashed JavaScript or CSS after the bundler emits it.
- Critical CSS is opt-in and must target explicit generated HTML paths. Preserve the source stylesheet and test the rendered result.
- Beasties matches selectors against the generated document; it does not measure a browser viewport. Do not describe this mode as viewport-accurate above-the-fold extraction.
- The package is a beta. Do not claim a stable API or publish without maintainer approval.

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
