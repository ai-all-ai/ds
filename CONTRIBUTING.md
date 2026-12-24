# Contributing to @ai.all/ds

`@ai.all/ds` runs a static generator and optimizes its output: HTML minification, document-matched critical CSS, gzip and Brotli sidecars and a size report. Changes should keep it safe for any generator and leave rendering and bundling to the framework.

## Before you start

- Open an issue first for a new command, a new config key or a change that breaks existing projects.
- Small corrections (typos, a wrong example, a clearer error) can go straight to a pull request.

## Development

```bash
npm install
npm test             # every test file
npm run verify       # formatting, tests and npm pack --dry-run
```

The package supports Node 20.19+. CI runs the same checks on Linux with Node 20, 22 and 24 and on Windows with Node 22 (`.github/workflows/ci.yml`).

## Rules

- Every option is validated before any file is written, and errors are actionable and non-zero.
- Post-processing is opt-in where it can change rendering (HTML minification, critical CSS). Minifying standalone JavaScript and CSS is off by default, and file names never change.
- Generator commands run as argument arrays, never through a shell.
- Every document is in English.
- A user-visible change needs a test and a line in `CHANGELOG.md` under `Unreleased`.
- Commits follow Conventional Commits (`feat(ds): …`, `fix(config): …`) with no trailers.

## Release

See [docs/RELEASE.md](docs/RELEASE.md). Final versions publish to npm `latest`, pre-releases to `next`.
