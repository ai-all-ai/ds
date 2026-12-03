# Changelog

All notable changes to DS are recorded here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0-beta.1] - 2026-12-03

### Added
- `docs/CONFIG.md`: every config key with type and default, what HTML minification changes, common errors.
- `docs/INTEGRATION.md`: use from DS7, UI and Nuxt sites, Nuxt module options, Node API signatures and return values.
- `docs/DELIVERY.md`: serving the `.br` and `.gz` sidecars with nginx, Caddy and CDNs.

### Changed
- Docs list 0.1.0-beta.0 as published on npm `next`.

## [0.1.0-beta.0] - 2026-12-03

### Added
- A beta CLI to initialize a static build config, run a configured generator, optimize generated HTML, and analyze output sizes.
- An optional Nuxt 4 module that enables framework minification and Nitro compression defaults without replacing explicit project settings.
- Opt-in, route-scoped document-matched critical CSS processing that preserves source stylesheets.
- Optional gzip and Brotli sidecars for compressible static assets.
- A Node API at `@ai.all/ds` (config loading, generator run, optimization, size report) so DS7 and UI can reuse the pipeline without spawning the CLI.

### Safety
- Keep framework rendering and hashed JS/CSS optimization in the framework's build tool.
- Keep HTML minification and critical CSS disabled or narrowly scoped until the generated output has been checked.
