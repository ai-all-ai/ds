# Static generation and optimization

## Keep rendering with the framework

DS runs a configured generator, then post-processes its output. It does not render routes itself.

For Nuxt, `nuxt generate` prerenders routes into `.output/public`. Nuxt discovers pages by crawling links by default; dynamic routes that are not linked need to be listed in `nitro.prerender.routes`. The generator fails on route errors rather than handing DS an incomplete site.

For a Vue site with its own render entry, use `mode: "vue-ssg"`. The entry exports `routes` and `render(path)`; DS writes one HTML file per route. For finished HTML in a folder, use `mode: "static-html"` with `staticHtml.sourceDir`. For other generators, change `generator.command` and `generator.outputDir`. For example, an Astro project commonly uses `["npm", "run", "build"]` and `dist`. Keep route configuration in the owning framework.

```bash
npx ds init
npm run generate:optimized
```

`ds init` creates `ds.config.json` and adds `generate:optimized` only when the project already has a `generate` script. The default generator is `npm run generate`; an Astro or other project should edit the command and output directory before running `ds build`.

## Build stages

1. **Render and bundle:** Nuxt, Vite, Astro or another framework creates the static files. The optional Nuxt module explicitly enables the active Vite JavaScript and CSS minifiers unless the project has set those options itself. Keep minification before content hashes are calculated.
2. **Optional HTML processing:** DS can minify HTML, but it is off by default because whitespace and framework hydration markers must be verified against the actual application.
3. **Optional critical CSS:** DS can process selected HTML files with Beasties. Configure exact output paths; start with one page group and verify visual references at the project's target viewports.
4. **Delivery compression:** DS can write gzip and Brotli sidecars for compressible files. A web server or CDN must be configured to serve the pre-compressed variants.
5. **Measure:** `ds analyze` reports raw, gzip and Brotli sizes for HTML, CSS, JavaScript and other compressible assets. Compare the same routes and assets before and after each change.

DS minifies standalone CSS and JavaScript files while `optimization.assets` is on. Names stay the same, files that reference a source map are skipped, and no file grows. If something compares these files with their hashes (integrity attributes, framework manifests), set `optimization.assets` to `false`.

## Project-specific checks

- Confirm every intended route exists in generated output, including dynamic and localized routes.
- Test `404.html`, any SPA fallback and canonical URLs on the actual static host.
- Inspect generated HTML, stylesheets, scripts and compression headers.
- Run visual, accessibility, hydration and console checks after enabling HTML or CSS transforms.
- Record representative raw, gzip and Brotli sizes in the consuming project's metrics log.
