# Graph Report - ds  (2026-12-27)

## Corpus Check
- 84 files · ~38,895 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 744 nodes · 1429 edges · 58 communities (46 shown, 12 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `934618d4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- config.mjs
- api.mjs
- enabled
- steps
- optimize.mjs
- astro.mjs
- steps
- Changelog
- astro-islands/package.json
- Beginner guide
- README.md
- preview.mjs
- index.d.ts
- Contributing to DS
- package.json
- dependencies
- ALL.md
- budgets
- properties
- generator
- properties
- compression
- properties
- items
- Reference: commands and modes
- properties
- deploy
- sourceDir
- scripts
- Delivery
- DS and the AI.ALL ecosystem
- html
- ds.config.schema.json
- nuxt-options.test.mjs
- Security policy
- DS agent rules
- STATIC-SITES.md
- immutablePaths
- Architecture
- Critical CSS
- Minification and short names
- manifest
- scriptedPages
- exports
- peerDependenciesMeta
- publishConfig
- repository
- .prettierrc.json
- bin
- bugs
- cross-spawn
- engines
- DEFAULT_CONFIG
- DEPLOY_PROFILES
- MANIFEST_NAME
- MANIFEST_SCHEMA_VERSION

## God Nodes (most connected - your core abstractions)
1. `optimizeOutput()` - 31 edges
2. `build()` - 24 edges
3. `main()` - 24 edges
4. `validateConfig()` - 23 edges
5. `listFiles()` - 21 edges
6. `buildVueSsg()` - 15 edges
7. `verify()` - 15 edges
8. `DEFAULT_CONFIG` - 15 edges
9. `resolvePlannedOutputDirectory()` - 15 edges
10. `buildAstro()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Node API` --references--> `buildNuxt()`  [INFERRED]
  docs/INTEGRATION.md → src/adapters/nuxt.mjs
- `Node API` --references--> `buildStaticHtml()`  [INFERRED]
  docs/INTEGRATION.md → src/adapters/static-html.mjs
- `Node API` --references--> `loadConfig()`  [INFERRED]
  docs/INTEGRATION.md → src/config.mjs
- `Version 1.1.1` --references--> `loadConfig()`  [INFERRED]
  docs/TEST-RESULTS.md → src/config.mjs
- `Checks of 2026-12-09` --references--> `createPreviewServer()`  [INFERRED]
  docs/TEST-RESULTS.md → src/preview.mjs

## Import Cycles
- None detected.

## Communities (58 total, 12 thin omitted)

### Community 0 - "config.mjs"
Cohesion: 0.06
Nodes (34): assertKeys(), assertRecord(), assertStringArray(), DEFAULT_CONFIG, isRecord(), SOURCE_FOLDERS, validateConfig(), apacheFile() (+26 more)

### Community 1 - "api.mjs"
Cohesion: 0.07
Nodes (57): Modules, Checks of 2026-12-09, Verification results, Version 1.1.0, Version 1.1.1, Version 1.1.2, buildNuxt(), findPackageRoot() (+49 more)

### Community 2 - "enabled"
Cohesion: 0.05
Nodes (43): items, type, additionalProperties, properties, type, additionalProperties, properties, type (+35 more)

### Community 3 - "steps"
Cohesion: 0.06
Nodes (41): concurrency, cancel-in-progress, group, GH_TOKEN, TAG, TOKEN, if, needs (+33 more)

### Community 4 - "optimize.mjs"
Cohesion: 0.12
Nodes (30): buildStaticHtml(), cacheKey(), createCache(), DEFAULT_CACHE_DIR, resolveCacheDirectory(), brotliCompress, COMPRESSION_CONCURRENCY, FORMATS (+22 more)

### Community 5 - "astro.mjs"
Cohesion: 0.11
Nodes (32): In a Nuxt site, In an Astro site, Integration and Node API, Node API, Nuxt module options, Technology catalog, Versions, htmlparser2 (+24 more)

### Community 6 - "steps"
Cohesion: 0.06
Nodes (37): concurrency, cancel-in-progress, group, node, os, jobs, macos, test (+29 more)

### Community 7 - "Changelog"
Cohesion: 0.07
Nodes (27): [0.1.0-beta.0] - 2026-12-03, [0.1.0-beta.1] - 2026-12-03, [0.2.0-beta.0] - 2026-12-09, [1.0.0] - 2026-12-09, [1.0.1] - 2026-12-10, [1.1.0] - 2026-12-24, [1.1.1] - 2026-12-25, [1.1.2] - 2026-12-25 (+19 more)

### Community 8 - "astro-islands/package.json"
Cohesion: 0.12
Nodes (15): devDependencies, astro@5.18.2, @astrojs/vue@5.1.4, vue@3.5.47, name, private, scripts, build (+7 more)

### Community 9 - "Beginner guide"
Cohesion: 0.11
Nodes (19): Astro with safe defaults, Beginner guide, Check the result, Choose the mode, Choose what to switch on, CI gate, Five-minute first build, Glossary (+11 more)

### Community 10 - "README.md"
Cohesion: 0.13
Nodes (13): Astro with Vue islands, AI.ALL ecosystem, Commands, Contributing and security, Documentation map, Graph navigation, Install, License (+5 more)

### Community 11 - "preview.mjs"
Cohesion: 0.27
Nodes (11): createPreviewServer(), handle(), notFound(), ENCODINGS, isFile(), pickEncodedFile(), resolveRequest(), send() (+3 more)

### Community 12 - "index.d.ts"
Cohesion: 0.13
Nodes (12): AnalyzeReport, AssetSize, BuildMode, BuildResult, DeployProfile, DoctorReport, DSBuildError, DSConfig (+4 more)

### Community 13 - "Contributing to DS"
Cohesion: 0.14
Nodes (12): Before you start, Code style, Commits and pull requests, Contributing to DS, Development, Release, Rules, After the release (+4 more)

### Community 14 - "package.json"
Cohesion: 0.15
Nodes (13): author, description, files, homepage, keywords, license, name, peerDependencies (+5 more)

### Community 15 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, acorn@^8.19.2, beasties@^0.5.7, esbuild@^0.28.2, html-minifier-terser@^7.2.0, htmlparser2@^12.0.0, postcss@^8.5.35, postcss-selector-parser@^7.2.1 (+6 more)

### Community 17 - "budgets"
Cohesion: 0.17
Nodes (12): additionalProperties, properties, type, default, exclusiveMinimum, type, default, exclusiveMinimum (+4 more)

### Community 18 - "properties"
Cohesion: 0.18
Nodes (11): properties, default, type, default, type, minifyCss, minifyJs, shortenModuleNames (+3 more)

### Community 19 - "generator"
Cohesion: 0.18
Nodes (11): minItems, type, additionalProperties, properties, required, type, minLength, type (+3 more)

### Community 20 - "properties"
Cohesion: 0.20
Nodes (10): additionalProperties, type, enum, properties, mangle, mode, $schema, schemaVersion (+2 more)

### Community 21 - "compression"
Cohesion: 0.22
Nodes (9): type, additionalProperties, properties, required, type, type, brotli, compression (+1 more)

### Community 22 - "properties"
Cohesion: 0.22
Nodes (9): type, const, default, description, type, properties, classes, dynamic (+1 more)

### Community 23 - "items"
Cohesion: 0.28
Nodes (9): items, minLength, type, items, type, items, type, preserve (+1 more)

### Community 24 - "Reference: commands and modes"
Cohesion: 0.25
Nodes (8): Commands, Configuration, Limits, Modes, Node API, Output, Output manifest, Reference: commands and modes

### Community 25 - "properties"
Cohesion: 0.25
Nodes (8): additionalProperties, type, additionalProperties, properties, required, type, assets, optimization

### Community 26 - "deploy"
Cohesion: 0.25
Nodes (8): additionalProperties, properties, type, default, description, enum, deploy, profile

### Community 27 - "sourceDir"
Cohesion: 0.25
Nodes (8): sourceDir, staticHtml, default, description, type, additionalProperties, properties, type

### Community 28 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, format, format:check, graphify:check, graphify:update, prepublishOnly, test, verify

### Community 29 - "Delivery"
Cohesion: 0.29
Nodes (7): Caddy, CDN and object storage, Check, Delivery, DS7 templates, Hosting files generated by DS, nginx

### Community 30 - "DS and the AI.ALL ecosystem"
Cohesion: 0.29
Nodes (6): Dependencies, DS and the AI.ALL ecosystem, DS ownership, Integration notes, Products, Versions

### Community 31 - "html"
Cohesion: 0.29
Nodes (7): additionalProperties, properties, required, type, type, html, minify

### Community 32 - "ds.config.schema.json"
Cohesion: 0.33
Nodes (5): additionalProperties, required, $schema, title, type

### Community 33 - "nuxt-options.test.mjs"
Cohesion: 0.87
Nodes (3): dsNuxtModule(), applyProductionDefaults(), resolveModuleOptions()

### Community 34 - "Security policy"
Cohesion: 0.33
Nodes (5): In scope, Out of scope, Reporting a vulnerability, Security policy, Supported versions

### Community 35 - "DS agent rules"
Cohesion: 0.40
Nodes (5): Astro adapter, DS agent rules, Engineering rules, Entry points, Product boundary

### Community 36 - "STATIC-SITES.md"
Cohesion: 0.40
Nodes (4): Build stages, Keep rendering with the framework, Project-specific checks, Static generation and optimization

### Community 37 - "immutablePaths"
Cohesion: 0.40
Nodes (5): default, description, items, type, immutablePaths

### Community 38 - "Architecture"
Cohesion: 0.50
Nodes (4): Architecture, Configuration and paths, Data flow, Scope

### Community 39 - "Critical CSS"
Cohesion: 0.50
Nodes (4): Critical CSS, Supported mode, Verification before enabling, Viewport-accurate extraction

### Community 40 - "Minification and short names"
Cohesion: 0.50
Nodes (4): Check before you publish, Class names, CSS and JavaScript files, Minification and short names

### Community 41 - "manifest"
Cohesion: 0.50
Nodes (4): default, description, type, manifest

### Community 42 - "scriptedPages"
Cohesion: 0.50
Nodes (4): scriptedPages, default, description, enum

### Community 43 - "exports"
Cohesion: 0.67
Nodes (3): exports, ./nuxt, ./package.json

### Community 44 - "peerDependenciesMeta"
Cohesion: 0.67
Nodes (3): optional, peerDependenciesMeta, nuxt

### Community 45 - "publishConfig"
Cohesion: 0.67
Nodes (3): publishConfig, access, registry

### Community 46 - "repository"
Cohesion: 0.67
Nodes (3): repository, type, url

## Knowledge Gaps
- **4 isolated node(s):** `DEFAULT_CONFIG`, `MANIFEST_NAME`, `MANIFEST_SCHEMA_VERSION`, `DEPLOY_PROFILES`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 359 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `properties` connect `properties` to `ds.config.schema.json`, `enabled`, `generator`, `properties`, `sourceDir`?**
  _High betweenness centrality (0.287) - this node is a cross-community bridge._
- **What connects `DEFAULT_CONFIG`, `MANIFEST_NAME`, `MANIFEST_SCHEMA_VERSION` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `config.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.057729138166894664 - nodes in this community are weakly interconnected._
- **Why does `Integration and Node API` connect `astro.mjs` to `ALL.md`?**
  _High betweenness centrality (0.178) - this node is a cross-community bridge._
- **Should `api.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.06925418569254185 - nodes in this community are weakly interconnected._
- **Why does `Node API` connect `astro.mjs` to `api.mjs`, `optimize.mjs`?**
  _High betweenness centrality (0.173) - this node is a cross-community bridge._
- **Should `enabled` be split into smaller, more focused modules?**
  _Cohesion score 0.046511627906976744 - nodes in this community are weakly interconnected._