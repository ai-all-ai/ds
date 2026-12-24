# Release process

DS is a stable package that follows semantic versioning. Final versions use the npm `latest` dist-tag. Pre-releases use `next` and must not replace `latest`.

## Current release

The version is set in `package.json`, and each release is described in `CHANGELOG.md`.

## How a release runs

Pushing a `vX.Y.Z` tag runs `.github/workflows/publish.yml`, the workflow shared by all AI.ALL packages: it checks the tag against `package.json` and `CHANGELOG.md`, runs `npm run verify`, publishes to npm with provenance through trusted publishing (environment `npm`; final versions go to `latest`, `-beta.N` pre-releases to `next`), then creates the GitHub Release from the matching `CHANGELOG.md` section and, for final versions, asks `ai-all-ai/homebrew-tap` to update the formula. **Pushing a tag publishes the package**, so push it only when the release is approved.

## Before publishing

1. Confirm `package.json`, `package-lock.json` and the matching `CHANGELOG.md` entry use the same version.
2. Run `npm run verify` and inspect `npm pack --dry-run` for the expected files.
3. Check `npm view @ai.all/ds versions --json` to confirm the version is unused.
4. Commit the reviewed source and release notes, then create the matching `vVERSION` tag.
5. Push the tag only with the maintainer's explicit approval; the workflow publishes it.
6. Confirm `npm view @ai.all/ds@VERSION version dist.tarball` and install the published package in a clean fixture.

Publish stable releases to `latest` and pre-releases (`-beta.N`) to `next`, only with maintainer approval.
