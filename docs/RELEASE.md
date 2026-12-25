# Release guide

This guide lists the steps to release DS. It is for maintainers.

## Before the release

1. Set the version in `package.json` and `package-lock.json`, and move the `Unreleased` notes in `CHANGELOG.md` under that version. `X.Y.Z` below stands for it.
2. Run the checks and read the list of packed files:

   ```bash
   npm ci
   npm run verify
   ```

3. Confirm that the version is not on npm yet:

   ```bash
   npm view @ai.all/ds versions
   ```

4. Commit the release and push `main`. Wait until CI passes.

## Publish

**Pushing the tag publishes the package to npm and cannot be undone.** Push it only with the maintainer's approval. What the tag starts: [Publish](https://github.com/ai-all-ai/aiall/blob/main/docs/RELEASE.md#publish) in the AI.ALL release guide.

```bash
git tag -a vX.Y.Z -m "DS X.Y.Z"
git push origin vX.Y.Z
```

## After the release

```bash
npm view @ai.all/ds@X.Y.Z version dist.tarball
```

Install the published package in an empty project and run `npx ds --version`.

## Compatibility check

- Build a small Astro and a small Nuxt project with the packed tarball, then run `npx ds verify --strict --hashes`.
- Record the environments and results in [verification results](TEST-RESULTS.md).
- DS7 depends on DS. The release order of the packages is in the [AI.ALL ecosystem guide](https://github.com/ai-all-ai/aiall/blob/main/docs/ECOSYSTEM.md).
