# Configuration

`ds init` writes `ds.config.json` in the project root. Every key is validated before any file is written; an unknown key, a wrong type or a missing value stops the command with a non-zero exit. Keys left out take the defaults below. The JSON Schema is [`ds.config.schema.json`](../ds.config.schema.json).

```json
{
  "$schema": "https://raw.githubusercontent.com/ai-all-ai/ds/main/ds.config.schema.json",
  "schemaVersion": 1,
  "generator": {
    "command": ["npm", "run", "generate"],
    "outputDir": ".output/public"
  },
  "optimization": {
    "html": { "minify": false },
    "criticalCss": { "enabled": false, "routes": [], "allowRules": [], "preload": "body" },
    "compression": { "gzip": true, "brotli": true }
  }
}
```

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `schemaVersion` | `1` | `1` | Config format version. Required. |
| `generator.command` | string array | `["npm", "run", "generate"]` | Executable and arguments that `ds build` runs. Never passed through a shell. |
| `generator.outputDir` | string | `.output/public` | Generated site, relative to the project root. Must resolve inside the project, also through symbolic links. |
| `optimization.html.minify` | boolean | `false` | Minify generated HTML (see below). |
| `optimization.criticalCss.enabled` | boolean | `false` | Inline document-matched CSS with Beasties. Needs at least one route. |
| `optimization.criticalCss.routes` | string array | `[]` | Exact `.html` paths relative to `outputDir`, for example `index.html`, `es/index.html`. No `..`, no absolute paths; every path must exist in the output. |
| `optimization.criticalCss.allowRules` | string array | `[]` | Selectors to keep although they are absent from the prerendered markup (states added by JavaScript). |
| `optimization.criticalCss.preload` | `"body"` or `false` | `"body"` | How the remaining stylesheets load. `false` keeps the original render-blocking links. |
| `optimization.compression.gzip` | boolean | `true` | Write `.gz` next to every compressible file. |
| `optimization.compression.brotli` | boolean | `true` | Write `.br` next to every compressible file. |

Compressible files: `.html`, `.htm`, `.css`, `.js`, `.mjs`, `.cjs`, `.json`, `.map`, `.svg`, `.txt`, `.wasm`, `.webmanifest`, `.xml`. Gzip uses level 9, Brotli quality 11. When a compressor is switched off, existing sidecars of an HTML file that DS changed are still refreshed, so no stale `.gz` or `.br` is left behind.

## What HTML minification changes

It is conservative on purpose: whitespace is collapsed but one space is kept where the browser would render one (`conservativeCollapse`), comments are kept (frameworks use them as hydration markers), optional tags are kept, and inline `<style>` and `<script>` are not touched, because the framework has already minified them. Check hydration and rendered text after switching it on.

## Common errors

| Message | Fix |
| --- | --- |
| `Configuration not found … Run "ds init" first.` | Run `npx ds init`, or pass `--config <file>`. |
| `The output directory must be a child of the project directory.` | Point `generator.outputDir` (or `--dir`) at a folder inside the project, not the project root. |
| `Output path is not a directory` / `ENOENT` | Run the generator first, or check `outputDir`. |
| `Critical CSS route does not exist in the output: …` | Fix the path in `criticalCss.routes`; it is relative to `outputDir` and ends in `.html`. |
| `List at least one path in optimization.criticalCss.routes …` | Add a route or set `criticalCss.enabled` to `false`. |
| `Generator failed with exit code N.` | The framework build failed; its own output above the message says why. |
| `Unknown … option: …` | Remove or correct the key; DS rejects unknown keys so typos do not pass silently. |
