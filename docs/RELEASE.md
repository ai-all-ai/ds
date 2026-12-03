# Release process

DS is an experimental package. Pre-releases use the npm `next` dist-tag; they must not replace the stable `latest` tag.

## Current release

`@ai.all/ds@0.1.0-beta.0` is the first pre-release.

## How a release runs

Pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, the same flow as DS7 and UI: it creates the GitHub Release from the matching `CHANGELOG.md` section, runs `npm run verify`, and publishes with provenance through npm trusted publishing (environment `npm`). A tag with a pre-release suffix (`-beta.N`) is marked as a GitHub pre-release and published to npm `next`; a final tag goes to `latest` and then asks `ai-all-ai/homebrew-tap` to update the `ds` formula. **Pushing a tag publishes the package**, so push it only when the release is approved.

## Before publishing a pre-release

1. Confirm `package.json`, `package-lock.json` if present, and the matching `CHANGELOG.md` entry use the same version.
2. Run `npm run verify` and inspect `npm pack --dry-run` for the expected files.
3. Check `npm view @ai.all/ds versions --json` to confirm the version is unused.
4. Commit the reviewed source and release notes, then create the matching `vVERSION` tag.
5. Push the tag only with the maintainer's explicit approval; the workflow publishes it.
6. Confirm `npm view @ai.all/ds@VERSION version dist.tarball` and install the published package in a clean fixture.

Do not publish the beta under `latest`, and do not describe it as a stable API. A stable release requires a separate compatibility review and explicit maintainer approval.
