# Beginner guide

This guide is for someone using DS for the first time. It explains what DS does, how to get a first result in five minutes, and how to decide which options your project needs. Nothing is switched on for you except compression and the file manifest. Every other option is a choice you make per project in `ds.config.json`.

For a complete list of keys see [Configuration](CONFIG.md). For hosting details see [Delivery](DELIVERY.md).

## What DS does and does not do

DS takes the finished output of a website build (a folder of HTML, CSS and JavaScript), improves it, checks it and writes a report. It can also run your site generator for you.

DS does:

- run your generator (Astro, Nuxt, a Vue render entry, or any command) or take a folder of finished files;
- optionally make files smaller (minify CSS, JS and HTML, rename private CSS classes);
- write `.gz` and `.br` copies of files so a server can send them smaller;
- write a list of file hashes (`ds-manifest.json`) and check them later;
- optionally fail the build when JavaScript or CSS gets too large;
- optionally write hosting files for Netlify, Cloudflare Pages, GitHub Pages, Vercel, nginx or Apache;
- show the result locally with `ds preview`.

DS does not:

- change your source code, or replace Astro, Nuxt or Vite;
- run your site on a server, or deploy it;
- make a single-page app or a Nuxt server build static (`vue-spa` and `nuxt-build` are optimized, not pre-rendered).

## Five-minute first build

Run these in your project folder.

```bash
npm install --save-dev @ai.all/ds
npx ds init --mode astro-ssg     # pick your mode, see Choose the mode
npx ds build                     # run the generator, then optimize
npx ds preview                   # open the printed address in a browser
npx ds verify                    # check the output
```

`ds init` never overwrites an existing `ds.config.json`. Add `--dry-run` to see what it would write. Run `npx ds` with no arguments to list every command and flag.

After `ds build` read the report: it lists raw, gzip and Brotli sizes per file type. With the defaults, DS only writes compression copies and `ds-manifest.json`, so your files are otherwise unchanged. That is the safe starting point.

## Choose the mode

The mode tells DS how your site is built. Pick the first row that matches.

| Your project | Mode | What DS runs |
| --- | --- | --- |
| Astro site (Vue islands allowed) | `astro-ssg` | Astro through your own installation |
| Nuxt site that can be generated statically | `nuxt-ssg` | `nuxt generate`, output in `.output/public` |
| Vue site without Astro or Nuxt, with a render entry file | `vue-ssg` | Your entry (`routes`, `render(path)`) renders each page |
| A folder of finished HTML, CSS and JS | `static-html` | Copies the folder, optimizes it, swaps it into the output |
| Vite/Vue single-page app | `vue-spa` | Your build command, then optimizes `dist` |
| Nuxt with a server or hybrid output | `nuxt-build` | Your build command, then optimizes the output |
| Anything else | `custom` | Your command from `generator.command` |

`ds init --mode <mode>` fills in the output folder and mode settings. If a mode does not match what you have, run `npx ds doctor`: it reports the runtime, framework versions and static-site problems.

`vue-spa` and `nuxt-build` are not pre-rendered static sites, so `ds generate` refuses them. Use `ds build`.

## Choose what to switch on

Open `ds.config.json`. Every option below is a choice. Defaults are shown first. A good rule: switch one option on, run `ds build`, run `ds preview`, look at the site, then decide on the next.

### Size

| Option | Default | What it does | Turn it on when | Risk and check |
| --- | --- | --- | --- | --- |
| `optimization.compression.gzip` / `brotli` | on | Writes `.gz` and `.br` files next to each compressible file | Your server or CDN can send them (see [Delivery](DELIVERY.md)) | Safe. If the server ignores them, the files are only unused. Switch off to save disk space |
| `optimization.assets.minifyCss` | off | Minifies standalone `.css` files (esbuild) | Your generator does not already minify CSS | Low. Skipped for files with a source map. Leave off if something checks file hashes or `integrity` attributes |
| `optimization.assets.minifyJs` | off | Minifies standalone `.js` files; names are kept | Your generator does not already minify JS | Low. Same hash and integrity warning |
| `optimization.assets.shortenModuleNames` | off | Shortens local names in ES module files (needs `minifyJs`) | You ship your own `.mjs` or `import`/`export` scripts and want them smaller | Medium. Open the pages and test every script. Classic scripts are never renamed |
| `optimization.html.minify` | off | Collapses whitespace in HTML | Pages are large and you can check hydration and text | Medium. Check that interactive parts still work and text spacing looks right |
| `optimization.criticalCss.enabled` | off | Inlines the CSS rules that match each page you list | Your CSS is large and you can list the pages | Medium. Needs `routes`. See [Critical CSS](CRITICAL-CSS.md) |
| `mangle.classes` | off | Renames private CSS classes to short names | You want the smallest HTML and CSS and your classes use a private prefix | Higher. Start with `mode: "audit"` to see what would change. See [Minification](MINIFY.md) |

A site built by Astro or Nuxt is usually already minified. DS minification mostly helps for hand-written CSS and JS, or output from a generator that does not minify. Run `ds analyze` first to see what is large.

### Quality gates

| Option | Default | What it does | Turn it on when |
| --- | --- | --- | --- |
| `optimization.budgets.javascriptGzipKb` / `cssGzipKb` | `null` (no limit) | Fails the build when the total gzip size is over the number (KiB). The static modes also keep the previous output | You want CI to catch size growth |
| `optimization.manifest` | on | Writes `ds-manifest.json` | Leave on if you use `ds verify --hashes`; switch off if you do not want the extra file in the output |
| `ds verify --hashes` | command flag | Reports changed, missing and unlisted files compared with the manifest | Before uploading, or in CI |
| `ds verify --strict` | command flag | Also rejects links to `localhost` and `127.0.0.1` | In CI |
| `ds verify --base /path` | command flag | Checks output served from a subpath | Your site lives under a subpath (for example Astro `base`) |

### Hosting

| Option | Default | What it does | Turn it on when |
| --- | --- | --- | --- |
| `optimization.deploy.profile` | `null` | Writes the hosting files for one provider: `_headers` (Netlify, Cloudflare Pages), `vercel.json`, `nginx.ds.conf`, `.htaccess`, `.nojekyll` (GitHub Pages) | You host on that provider and want caching and compression headers set for you |
| `optimization.deploy.immutablePaths` | `["_astro/", "_nuxt/", "assets/"]` | Folders whose files are cached for a year | Your hashed files live in other folders |

The hosting files follow each provider's documented format. The `nginx` and `apache` files are tested on real servers; the others are not tested against the providers, so check the headers after your first deploy (for example in your browser's network panel).

### Routes and speed of rebuilds

| Option | Default | What it does | Turn it on when |
| --- | --- | --- | --- |
| `vueSsg.crawl.enabled` | off | In `vue-ssg`, follows internal links to find pages not listed in `routes` | Your page list is long or generated by links. Set `maxPages` as a safety limit (default 100) |
| `optimization.cache.enabled` | off | Reuses minification and compression results for unchanged files | You rebuild often and have many assets. It is not an incremental build: the generator still runs in full |

## Ready-made recipes

Copy the part you need into `ds.config.json`. Keys you leave out keep the defaults.

### Astro with safe defaults

```json
{
  "schemaVersion": 1,
  "mode": "astro-ssg",
  "generator": { "command": ["npm", "run", "build"], "outputDir": "dist" }
}
```

### Nuxt static on Netlify

```json
{
  "schemaVersion": 1,
  "mode": "nuxt-ssg",
  "generator": { "command": ["npm", "run", "generate"], "outputDir": ".output/public" },
  "optimization": { "deploy": { "profile": "netlify" } }
}
```

### Plain HTML to nginx

```json
{
  "schemaVersion": 1,
  "mode": "static-html",
  "generator": { "command": ["npm", "run", "generate"], "outputDir": "dist" },
  "staticHtml": { "sourceDir": "public" },
  "optimization": {
    "assets": { "minifyCss": true, "minifyJs": true },
    "deploy": { "profile": "nginx" }
  }
}
```

### Vue SSG with link crawl

```json
{
  "schemaVersion": 1,
  "mode": "vue-ssg",
  "generator": { "command": ["npm", "run", "generate"], "outputDir": "dist" },
  "vueSsg": { "entry": "ds.ssr.mjs", "crawl": { "enabled": true, "maxPages": 200 } }
}
```

### Maximum size reduction

Use this only after the safe start works and you have checked the site in a browser. Classes are renamed only with `mangle.mode` `advanced` or `aggressive`; `safe` renames nothing.

```json
{
  "schemaVersion": 1,
  "mode": "static-html",
  "generator": { "command": ["npm", "run", "generate"], "outputDir": "dist" },
  "staticHtml": { "sourceDir": "public" },
  "optimization": {
    "assets": { "minifyCss": true, "minifyJs": true, "shortenModuleNames": true },
    "html": { "minify": true }
  },
  "mangle": { "mode": "advanced", "classes": true, "privatePrefixes": ["app-"] }
}
```

### CI gate

```json
{
  "schemaVersion": 1,
  "mode": "astro-ssg",
  "generator": { "command": ["npm", "run", "build"], "outputDir": "dist" },
  "optimization": { "budgets": { "javascriptGzipKb": 150, "cssGzipKb": 40 } }
}
```

Run `npx ds build && npx ds verify --strict --hashes` in your pipeline.

## Check the result

1. `npx ds analyze` prints sizes per file type.
2. `npx ds preview` serves the output locally. Click through the pages, including interactive parts.
3. `npx ds verify` checks the output; add `--hashes` to compare with the manifest and `--strict` to reject localhost URLs.
4. If something looks wrong, switch the last option you enabled back off and build again. **`npx ds clean` deletes the output folder;** `npx ds clean --dry-run` only names it.

## Troubleshooting

| Message or symptom | What it means and what to do |
| --- | --- |
| `Configuration not found … Run "ds init" first.` | Run `npx ds init`, or pass `--config <file>`. |
| `Unknown mode "…"` | Use one of `astro-ssg`, `nuxt-ssg`, `vue-ssg`, `static-html`, `vue-spa`, `nuxt-build`, `custom`. |
| `Unknown … option: …` | A key in `ds.config.json` has a typo. DS rejects unknown keys on purpose. |
| `Refusing to replace a source folder of the project: …` | `generator.outputDir` points at a folder with your source files. Use a build folder such as `dist`. |
| `Generator failed with exit code N.` | Your site build failed. Read the framework's own output above the message. |
| `The output directory must be a child of the project directory.` | Point `generator.outputDir` at a folder inside the project. |
| `Output path is not a directory` / `ENOENT` | Run the generator first, or check `outputDir`. |
| `Critical CSS route does not exist in the output: …` | Fix the path in `criticalCss.routes`; it is relative to `outputDir` and ends in `.html`. |
| `List at least one path in optimization.criticalCss.routes …` | Add a route or set `criticalCss.enabled` to `false`. |
| Output unchanged after `ds build` | Expected with the defaults: only compression files and the manifest are added. Switch on the options you want. |
| A script or style stopped working after minify | Switch off `shortenModuleNames` first, then `minifyJs`, then check again. |
| Interactive parts broke after class renaming | Set `mangle.mode` to `audit` to see what changes, add the class to `mangle.preserve`, or switch `mangle.classes` off. |
| `.br` or `.gz` files are not used | The server must negotiate them. See [Delivery](DELIVERY.md). |
| `ds generate` rejects my mode | `vue-spa` and `nuxt-build` are not static. Use `ds build`. |

## Glossary

- **Output folder**: the folder with the finished site (`dist`, `.output/public`).
- **Static site**: every page is a ready HTML file; no server code runs per visit.
- **Minify**: remove whitespace and syntax that the browser does not need.
- **Sidecar**: a `.gz` or `.br` copy of a file next to the original.
- **Manifest**: `ds-manifest.json`, the list of files with hash and size.
- **Hydration**: JavaScript making server-rendered HTML interactive.
- **Class mangling**: renaming CSS classes (`app-card`) to short names (`a1`).
- **Budget**: a size limit the build must stay under.
- **CI**: an automatic pipeline that builds and checks your site on every change.
