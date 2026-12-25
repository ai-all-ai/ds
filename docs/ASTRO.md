# Astro with Vue islands

This guide sets up an Astro site with DS and explains what happens to its islands. It is for Astro projects, with or without Vue components.

Install Astro and its Vue integration in the consumer project. DS resolves the
project's Astro installation and runs its native static build API.

```bash
npm install --save-dev astro @astrojs/vue @ai.all/ds
npm install vue
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
export default defineConfig({ integrations: [vue()], output: 'static' });
```

```json
{
  "mode": "astro-ssg",
  "generator": { "outputDir": "dist" },
  "optimization": { "html": { "minify": true } }
}
```

Run `npx ds generate`. Astro owns pages, CSS compilation, hashed bundles and island
hydration. DS applies its configured HTML processing and compression afterward.
The API build result contains a per-page island manifest (component, renderer,
strategy and options); the CLI summarizes it without adding tooling metadata to
the public directory.
The adapter builds and optimizes in a temporary directory, checks for HTML,
then replaces the configured output. A failed build keeps the previous output.

A Vue component without a client directive renders to HTML and scoped CSS.
Choose `client:load`, `client:idle`, `client:visible`, `client:media="(min-width: 800px)"`
or `client:only="vue"` at each component usage when it needs client execution.
DS preserves these explicit choices. SSR-compatible components can be reused
without rewriting them. Components accessing browser globals during setup need
SSR-safe guards or explicit client-only rendering. Content essential without
JavaScript belongs in server-rendered markup.

The adapter currently requires a project-owned Astro configuration with the Vue
integration registered. It does not infer which components need hydration or
crawl routes. `ds verify` checks local HTML route and asset references; deeper
SEO, accessibility, browser console and broken external-link checks remain the
responsibility of the project's DS7 quality gates.
