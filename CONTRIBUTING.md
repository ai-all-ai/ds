# Contributing to DS

DS runs a static generator and optimizes its output. Changes must keep it safe for any generator and leave rendering and bundling to the framework.

## Before you start

- Open an issue first for a new command, a new config key or a change that breaks existing projects.
- Small corrections (typos, a wrong example, a clearer error) can go straight to a pull request.

## Development

Requires Node.js 20.19 or newer. Run the commands in the root folder of the repository.

```bash
npm install
npm test          # every test file
npm run verify    # formatting, tests and the package contents
```

CI runs the same checks on Linux with Node.js 20, 22 and 24 and on Windows with Node.js 22.

## Rules

- Validate every option before a file is written. Errors say what to change, and the command exits with a non-zero code.
- A step that can change rendering is off by default. File names never change.
- Run generator commands as argument arrays, never through a shell.
- A user-visible change needs a test and a line in `CHANGELOG.md` under `Unreleased`.
- Explain each topic in one document and link to it from the others.

## Code style

- Prettier formats JavaScript, JSON and YAML: `npm run format`.
- Code, comments and documentation are in English.

## Commits and pull requests

- Use Conventional Commits, for example `feat(config): …` or `fix(verify): …`, without trailers.
- Keep one topic in each pull request, and run `npm run verify` before you open it.

## Release

Maintainers follow the [release guide](docs/RELEASE.md).
