# Minification and short names

This guide explains how DS makes CSS, JavaScript, HTML and class names smaller, and what it never renames. It is for projects that switch these options on.

Everything on this page is off by default. A site built by Astro or Nuxt is usually minified already, so check `npx ds analyze` first.

| What becomes smaller | Option | State |
| --- | --- | --- |
| Whitespace and syntax of `.css`, `.js` and `.mjs` files | `optimization.assets.minifyCss`, `minifyJs` | Covered by unit tests |
| Local names in ES modules | `optimization.assets.shortenModuleNames` | Covered by unit tests; not compared in a browser |
| Whitespace in HTML | `optimization.html.minify` | See [what HTML minification changes](CONFIG.md#what-html-minification-changes) |
| CSS class names with a private prefix | `mangle` | Experimental; compared in Chrome on one small site |

## CSS and JavaScript files

DS uses esbuild. A file changes only when the result is smaller. Files that reference a source map and files named `*.min.css` or `*.min.js` are skipped, and file names stay the same.

Names in JavaScript stay unless `shortenModuleNames` is on. Then local names become one or two characters in ES modules only: exports, imports and `window.*` properties keep their names. Classic scripts are never renamed, because their top-level names are global.

Leave these options off when something compares the files with their hashes, such as `integrity` attributes or a framework manifest.

## Class names

1. Only classes that start with one of `mangle.privatePrefixes` are candidates.
2. DS reads the generated HTML, the CSS and the JavaScript. A class keeps its name when it matches `mangle.preserve`, when a script refers to it, when code builds class names at runtime, or when the page is hydrated.
3. The remaining classes get short names, the most frequent first. All pages share one table, and a short name never equals an existing class.
4. HTML and inline styles are rewritten together. External stylesheets are included with `mangle.externalCss`.

Set `mangle.mode` to `audit` to get the planned names without changing files, to `advanced` or `aggressive` to rename. `safe` renames nothing. Keyframes, custom properties and IDs are never renamed.

## Check before you publish

1. Build the site with and without the option, and open every kind of page in a browser.
2. Compare text, layout and the computed style of the renamed elements.
3. Click through the interactive parts and look for errors in the console.
4. Compare the sizes with `npx ds analyze`.
