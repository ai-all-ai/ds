# Critical CSS

This guide explains how DS inlines the CSS of chosen pages, and how to check the result. It is for sites with a large stylesheet.

Critical CSS can reduce render-blocking work, but extracting too little causes unstyled content and extracting too much increases HTML size. DS therefore leaves it off by default and requires exact generated HTML paths.

## Supported mode

DS uses Beasties to match CSS selectors against the full generated HTML document. This is a static, document-used CSS set; it does **not** render a browser viewport or know which content is above the fold. Beasties can limit matching to elements marked `data-beasties-container`, but that is still an explicit document boundary, not a viewport measurement.

The source stylesheet is preserved (`pruneSource: false`) so its content hash and framework references remain valid. This means matched rules can be present in both the inline critical block and the full external stylesheet; total transferred bytes may increase even when first paint improves. Remaining stylesheets use the `body` preload strategy by default, which avoids injecting inline event handlers or scripts. Set `preload` to `false` to keep stylesheet links in their original render-blocking behavior.

```json
{
  "optimization": {
    "criticalCss": {
      "enabled": true,
      "routes": ["index.html", "es/index.html"],
      "allowRules": [".dialog[data-open]", ".menu.-expanded"],
      "preload": "body"
    }
  }
}
```

`routes` are exact paths relative to the generated output directory. Empty routes, missing files and paths outside the output are errors. `allowRules` retains selectors that are applied later by JavaScript but are absent from prerendered markup.

## Viewport-accurate extraction

For CSS that must be measured at actual mobile and desktop viewport sizes, use a browser-rendered extractor such as `critical` with Playwright and configure multiple dimensions. That strategy has a browser installation/runtime cost and is not built into DS. Do not treat Beasties document matching as equivalent.

## Verification before enabling

1. Enable one route or one page group in a branch.
2. Compare the page before and after at the target phone, tablet and desktop widths; include open menus, dialogs and other runtime states.
3. Check keyboard, no-JavaScript and strict Content Security Policy behavior.
4. Measure render-blocking requests and real-device First Contentful Paint.
5. Keep the change only if the page remains correct and the measured result improves.
