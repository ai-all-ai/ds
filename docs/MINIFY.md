# Minification and short names

Status: the standalone CSS and JS minifier (`optimization.assets`) is implemented. Level 2 (local names in ES modules) is implemented behind `optimization.assets.shortenModuleNames`, off by default. Level 3 (class names outside Astro) is designed but not built.

## 1. What already exists

| Layer | Who does it | What it does | Measured here |
| --- | --- | --- | --- |
| Astro / Vite build | Astro and Vite minifiers | Minifies JS and CSS, inlines CSS into HTML | Output JS is minified (1 to 15 lines per file); 48 KB UI CSS is already one line in its source, so DS gains nothing on it |
| DS HTML minifier | `html-minifier-terser` | Collapses whitespace, keeps tags | Off by default |
| DS critical CSS | Beasties | Inlines CSS used above the fold, prunes the rest on listed routes | Only effective when CSS is large; fixture CSS is ~100 B |
| DS class mangler | `src/mangle/classes.mjs` | Renames private classes to short names across pages and styles, protects dynamic and scripted ones | Works for all modes that write HTML; external CSS only with `mangle.externalCss` |
| DS asset minifier | `src/optimize.mjs` `minifyAssets` via esbuild | Minifies standalone `.css`, `.js` and `.mjs` files; never grows a file; skips files with a source map reference; JS identifiers kept | Unit tests in `test/assets.test.mjs` |

## 2. Tools compared (what they can and cannot do)

- **terser** (JS): the classic option. `mangle` renames locals; `toplevel` renames module-scope names. Slower than esbuild, similar result. Good when a site has many legacy scripts.
- **esbuild** (JS and CSS): `minifyIdentifiers` renames locals to one-letter names. Measured on a 5-line module: 241 bytes with whitespace and syntax only, 133 bytes with identifiers too (-45%). Fast. Does not rename properties or globals, so it is safe for `window.x` APIs.
- **lightningcss** (CSS): fast minifier, merges rules, rewrites colors and shorthands. Does not rename classes.
- **csso / cssnano** (CSS): structural merge and unused-rule removal. Cannot rename classes safely without a usage map.
- **postcss-rename / css-loader modules** (CSS class renaming): renames classes in CSS but not in JS or HTML strings. Needs the same usage map as our mangler.

Conclusion: JS locals are a solved problem (esbuild or terser). Class renaming across HTML, CSS and JS strings is where the risk is, and the existing DS mangler is the right place for it.

## 3. Our approach to 1-2 character names (level 3)

Goal: class names and local identifiers of 1-2 characters, while keeping the site working.

Algorithm:
1. Build a usage map: every class in HTML attributes, CSS selectors, and JS string literals and `classList` calls in the output. Anything that appears in a dynamic expression (template strings, concatenation, `:class` bindings that build names) is marked dynamic and frozen.
2. Count frequency across all pages (weight by gzip size, not raw count).
3. Assign names in frequency order with a base-54 alphabet (first letter from `a-zA-Z_`, following from `a-zA-Z0-9`). Frequent classes get the shortest names. Names that exist in the protected list, or that a page's own non-mangled CSS uses, are skipped.
4. Rewrite HTML attributes, CSS selectors and JS string literals with the same mapping, in one pass, so every page and chunk shares one table.
5. JS local identifiers: esbuild `minifyIdentifiers` on each file. Module exports, globals (`window.*`), and names used by inline `onclick` handlers are kept.

Risks and how they are handled:
- Dynamic class names built in JS (`'btn-' + size`) break after renaming. Mitigation: the usage map flags them; the build fails in `strict` mode or lists them in the report.
- Third-party CSS or scripts that expect real class names. Mitigation: `mangle.preserve` and `privatePrefixes` already exist.
- Collisions with names a library generates at runtime. Mitigation: the protected list plus a runtime check in the verify step.

## 4. Verification gate (required before any level 2 or 3 release)

1. Render every route with and without shortening in headless Chrome.
2. Compare DOM snapshots after JS runs: element count, text content, and the computed style of each element (not class names).
3. Run the Playwright checks already used for islands: clicks, no page errors, no hydration mismatch.
4. Report savings in bytes per route (raw, gzip, brotli) and the number of protected or dynamic names.

## 5. What is not done yet

- Level 2 is built for ES modules only (`assets.shortenModuleNames`, default off). Classic scripts are not renamed, because their top-level names are global. The browser gate above has not been run for it.
- Level 3 is built for private-prefix classes: it renames them across HTML, inline styles and, with `mangle.externalCss`, external CSS, in every mode that writes HTML. Classes used by client JavaScript are protected. Renaming classes without a private prefix, or classes that JavaScript builds at runtime, is not implemented. Checked in Chrome on one small static site (computed styles, hover and a media query equal before and after); no large site has been compared.
- Measurable benefit depends on input: unminified inputs gain the most. Astro output that is already minified gains little.
