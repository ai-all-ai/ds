import { doctor } from './doctor.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_CONFIG,
  loadConfig,
  validateConfig,
  resolveOutputDirectory,
  resolvePlannedOutputDirectory,
} from './config.mjs';
import { buildAstro } from './adapters/astro.mjs';
import { buildNuxt } from './adapters/nuxt.mjs';
import { buildVueSsg } from './adapters/vue-ssg.mjs';
import { buildStaticHtml } from './adapters/static-html.mjs';
import {
  STATIC_MODES,
  assertCommandOutput,
  modeNotice,
  starterConfig,
  resolveCommandOutput,
} from './modes.mjs';
import { checkStaticCompatibility } from './compat.mjs';
import { runGenerator } from './build.mjs';
import { optimizeOutput } from './optimize.mjs';
import { analyzeOutput, formatReport } from './report.mjs';
import { verify } from './api.mjs';
import { createPreviewServer } from './preview.mjs';
import { manglingRequested, mangleOutput } from './mangle/run.mjs';
import { normalizeBasePath } from './base-path.mjs';

let projectRoot = process.cwd();
const packageJson = JSON.parse(
  await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'),
);

function help() {
  return `DS ${packageJson.version}

Usage:
  ds init [--mode <mode>] [--dry-run]
  ds doctor [--cwd <project>] [--json]
  ds build [--cwd <project>] [--config <file>] [--dry-run]
  ds generate [--cwd <project>] [--config <file>] [--dry-run]
  ds optimize [--cwd <project>] [--dir <output>] [--config <file>]
  ds analyze [--cwd <project>] [--dir <output>] [--config <file>] [--json]
  ds verify [--cwd <project>] [--dir <output>] [--config <file>] [--base <path>] [--hashes] [--strict] [--json]
  ds clean [--cwd <project>] [--dir <output>] [--config <file>] [--dry-run]
  ds preview [--cwd <project>] [--dir <output>] [--config <file>] [--base <path>] [--port <number>]

Commands:
  init       Create ds.config.json (optionally for one mode) without overwriting existing files
  doctor     Inspect the project runtime and configured generator
  build      Run the configured generator or framework adapter, then optimize output
  generate   Same as build, for the static modes only
  optimize   Optimize an existing static output directory
  analyze    Report raw, gzip and Brotli sizes for the output
  verify     Check local links and assets, and file hashes with --hashes
  clean      Remove the configured output directory
  preview    Serve the output on localhost with clean URLs, 404.html and precompressed files

Critical CSS and HTML minification are opt-in. See README.md for configuration.`;
}

function parseOptions(args) {
  const options = {
    config: 'ds.config.json',
    cwd: null,
    dir: null,
    json: false,
    dryRun: false,
    strict: false,
    hashes: false,
    port: null,
    base: null,
    mode: null,
    positional: [],
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (
      argument === '--config' ||
      argument === '--dir' ||
      argument === '--cwd' ||
      argument === '--port' ||
      argument === '--base' ||
      argument === '--mode'
    ) {
      const value = args[index + 1];
      if (!value || value.startsWith('--'))
        throw new Error(`${argument} requires a value.`);
      if (argument === '--base') options.base = value;
      else if (argument === '--mode') options.mode = value;
      else if (argument === '--port') {
        const port = Number(value);
        if (!Number.isInteger(port) || port < 0 || port > 65535)
          throw new Error('--port must be an integer from 0 to 65535.');
        options.port = port;
      } else {
        options[
          argument === '--config'
            ? 'config'
            : argument === '--dir'
              ? 'dir'
              : 'cwd'
        ] = value;
      }
      index += 1;
    } else if (argument === '--json') options.json = true;
    else if (argument === '--dry-run') options.dryRun = true;
    else if (argument === '--strict') options.strict = true;
    else if (argument === '--hashes') options.hashes = true;
    else if (argument.startsWith('-'))
      throw new Error(`Unknown option: ${argument}`);
    else options.positional.push(argument);
  }
  return options;
}

// Used when an explicit --dir is given: ds.config.json is optional there, so
// the defaults apply when no file exists.
async function loadConfigOrDefaults(configFile) {
  try {
    return await loadProjectConfig(configFile);
  } catch (error) {
    if (!/^Configuration not found/.test(error.message)) throw error;
    return validateConfig(structuredClone(DEFAULT_CONFIG));
  }
}

async function loadProjectConfig(configFile) {
  return loadConfig(projectRoot, configFile);
}

async function getOutputDirectory(config, options) {
  return resolveOutputDirectory(
    projectRoot,
    options.dir ?? config.generator.outputDir,
  );
}

async function writeConfig(mode) {
  const configPath = path.join(projectRoot, 'ds.config.json');
  try {
    await fs.access(configPath);
    console.log('Kept existing ds.config.json.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await fs.writeFile(
      configPath,
      `${JSON.stringify(starterConfig(mode, DEFAULT_CONFIG), null, 2)}\n`,
      { flag: 'wx' },
    );
    console.log('Created ds.config.json.');
  }

  const packagePath = path.join(projectRoot, 'package.json');
  try {
    const pkg = JSON.parse(await fs.readFile(packagePath, 'utf8'));
    pkg.scripts ??= {};
    if (pkg.scripts.generate && !pkg.scripts['generate:optimized']) {
      pkg.scripts['generate:optimized'] = 'ds build';
      await fs.writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
      console.log('Added package script generate:optimized.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function main(args) {
  const command = args[0];
  if (!command || command === '--help' || command === '-h') {
    console.log(help());
    return;
  }
  if (command === '--version' || command === '-v') {
    console.log(packageJson.version);
    return;
  }
  if (command === 'init') {
    const options = parseOptions(args.slice(1));
    if (
      options.positional.length ||
      options.dir ||
      options.config !== 'ds.config.json' ||
      options.json ||
      options.strict
    )
      throw new Error(
        'Usage: ds init [--cwd <project>] [--mode <mode>] [--dry-run]',
      );
    if (options.cwd) projectRoot = path.resolve(options.cwd);
    if (options.dryRun) {
      console.log(
        JSON.stringify(
          {
            config: 'ds.config.json',
            action: 'create-if-absent',
            mode: options.mode ?? 'custom',
          },
          null,
          2,
        ),
      );
      return;
    }
    starterConfig(options.mode, DEFAULT_CONFIG);
    await writeConfig(options.mode);
    return;
  }

  const options = parseOptions(args.slice(1));
  if (options.cwd) projectRoot = path.resolve(options.cwd);
  if (command === 'doctor') {
    if (
      options.positional.length ||
      options.dir ||
      options.config !== 'ds.config.json' ||
      options.dryRun ||
      options.strict
    )
      throw new Error('Usage: ds doctor [--cwd <project>] [--json]');
    const report = await doctor(projectRoot);
    console.log(
      options.json
        ? JSON.stringify(report, null, 2)
        : Object.entries(report)
            .map(([key, value]) => `${key}: ${value ?? 'not installed'}`)
            .join('\n'),
    );
    return;
  }
  if (command === 'clean') {
    if (options.positional.length || options.json || options.strict) {
      throw new Error(
        'Usage: ds clean [--cwd <project>] [--dir <output>] [--config <file>] [--dry-run]',
      );
    }
    const config = await loadProjectConfig(options.config);
    const outputDir = await resolvePlannedOutputDirectory(
      projectRoot,
      options.dir ?? config.generator.outputDir,
    );
    const relative = path.relative(await fs.realpath(projectRoot), outputDir);
    const protectedDirectories = new Set([
      '.git',
      'node_modules',
      'src',
      'pages',
      'components',
      'server',
      'public',
    ]);
    if (
      relative
        .split(path.sep)
        .some((segment) => protectedDirectories.has(segment))
    ) {
      throw new Error(
        `Refusing to clean a protected project directory: ${relative}`,
      );
    }
    if (options.dryRun) {
      console.log(
        JSON.stringify(
          { action: 'remove-output', outputDir: relative },
          null,
          2,
        ),
      );
      return;
    }
    await fs.rm(outputDir, { recursive: true, force: true });
    console.log(`Removed output directory: ${relative}`);
    return;
  }
  if (command === 'build' || command === 'generate') {
    if (
      options.positional.length ||
      options.dir ||
      options.json ||
      options.strict
    ) {
      throw new Error('Usage: ds build [--config <file>] [--dry-run]');
    }
    const config = await loadProjectConfig(options.config);
    if (command === 'generate' && !STATIC_MODES.includes(config.mode))
      throw new Error(
        'generate requires mode astro-ssg, nuxt-ssg, vue-ssg or static-html. Modes vue-spa, nuxt-build and custom use build.',
      );
    if (config.mode === 'nuxt-build' && manglingRequested(config.mangle)) {
      throw new Error(
        'CSS class mangling needs HTML pages. nuxt-build output has none.',
      );
    }
    if (options.dryRun) {
      const outputDir = await resolvePlannedOutputDirectory(
        projectRoot,
        config.generator.outputDir,
      );
      console.log(
        JSON.stringify(
          {
            mode: config.mode ?? 'custom',
            command: config.generator.command,
            ...(config.staticHtml ? { staticHtml: config.staticHtml } : {}),
            outputDir: path.relative(projectRoot, outputDir),
            optimization: config.optimization,
            mangle: config.mangle,
          },
          null,
          2,
        ),
      );
      return;
    }
    if (config.mode === 'astro-ssg' || config.mode === 'nuxt-ssg') {
      const findings = await checkStaticCompatibility(projectRoot, config.mode);
      for (const finding of findings) {
        console.error(`${finding.level}: ${finding.message}`);
      }
      if (findings.some((finding) => finding.level === 'error')) {
        throw new Error(
          'The project cannot produce static HTML for this mode. Fix the errors above.',
        );
      }
    }
    let result;
    if (config.mode === 'astro-ssg') {
      const target = await resolvePlannedOutputDirectory(
        projectRoot,
        config.generator.outputDir,
      );
      result = await buildAstro(
        projectRoot,
        target,
        config.optimization,
        config.mangle,
      );
    } else if (config.mode === 'nuxt-ssg') {
      result = await buildNuxt(
        projectRoot,
        config.generator.outputDir,
        config.optimization,
        config.mangle,
      );
    } else if (config.mode === 'vue-ssg') {
      result = await buildVueSsg(
        projectRoot,
        config.generator.outputDir,
        config.optimization,
        config.vueSsg,
        config.mangle,
      );
    } else if (config.mode === 'static-html') {
      result = await buildStaticHtml(
        projectRoot,
        config.generator.outputDir,
        config.optimization,
        config.staticHtml,
        config.mangle,
      );
    } else {
      console.log(`Running: ${config.generator.command.join(' ')}`);
      await runGenerator(config.generator.command, projectRoot);
      if (config.mode && config.mode !== 'custom') {
        await assertCommandOutput(
          config.mode,
          await resolveCommandOutput(
            config.mode,
            config.generator.outputDir,
            () => getOutputDirectory(config, options),
          ),
        );
      }
    }
    const notice = modeNotice(config.mode);
    if (notice) console.log(notice);
    const outputDir = await getOutputDirectory(config, options);
    let commandMangle;
    if (!result) commandMangle = await mangleOutput(outputDir, config.mangle);
    result ??= await optimizeOutput(outputDir, config.optimization, {
      projectRoot,
    });
    if (commandMangle) result.mangle = commandMangle;
    console.log(
      `Optimized ${result.htmlFiles} HTML files; changed ${result.changedHtmlFiles}; generated or refreshed ${result.addedOrUpdatedSidecars} compression sidecars.`,
    );
    if (result.cache?.enabled) {
      console.log(
        `Cache: ${result.cache.hits} hits, ${result.cache.misses} misses.`,
      );
    }
    if (result.islandManifest) {
      const islands = result.islandManifest.flatMap((page) => page.islands);
      console.log(
        `Astro: ${result.islandManifest.length} pages; ${islands.length} explicit islands (${[...new Set(islands.map((island) => island.strategy))].join(', ') || 'none'}).`,
      );
    }
    if (result.mangle) {
      console.log(
        `CSS class mangle (${result.mangle.mode}): ${Object.keys(result.mangle.renamed).length} renamed; ${Object.keys(result.mangle.protected).length} protected; ${result.mangle.savedBytes} HTML bytes saved.`,
      );
    }
    console.log(
      formatReport(result.report, path.relative(projectRoot, outputDir)),
    );
    return;
  }
  if (command === 'preview') {
    if (
      options.positional.length ||
      options.dryRun ||
      options.json ||
      options.strict
    ) {
      throw new Error(
        'Usage: ds preview [--dir <output>] [--config <file>] [--base <path>] [--port <number>]',
      );
    }
    const outputDir = options.dir
      ? path.resolve(projectRoot, options.dir)
      : await getOutputDirectory(
          await loadProjectConfig(options.config),
          options,
        );
    await fs.access(outputDir).catch(() => {
      throw new Error(
        `No output at ${path.relative(projectRoot, outputDir)}. Run ds build first.`,
      );
    });
    const port = options.port ?? 4173;
    const basePath = normalizeBasePath(options.base);
    const server = createPreviewServer(outputDir, { basePath });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    const address = server.address();
    console.log(
      `Serving ${path.relative(projectRoot, outputDir)} at http://127.0.0.1:${address.port}${basePath}/ (Ctrl+C to stop)`,
    );
    await new Promise((resolve) => {
      const stop = () => server.close(resolve);
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
    return;
  }
  if (command === 'optimize' || command === 'analyze' || command === 'verify') {
    if (options.dryRun)
      throw new Error('--dry-run is supported by ds build only.');
    if (options.positional.length > 1) {
      throw new Error(
        `Usage: ds ${command} [--dir <output>] [--config <file>]${command === 'analyze' ? ' [--json]' : ''}`,
      );
    }
    if (options.positional.length && options.dir) {
      throw new Error(
        'Pass the output directory either as a positional argument or with --dir, not both.',
      );
    }
    if (command === 'optimize' && (options.json || options.strict)) {
      throw new Error(
        'The --json and --strict options are supported by ds analyze/verify only.',
      );
    }
    if (command === 'analyze' && options.strict) {
      throw new Error('The --strict option is supported by ds verify only.');
    }
    const explicitDir = options.dir ?? options.positional[0];
    const outputDir = explicitDir
      ? path.resolve(projectRoot, explicitDir)
      : await getOutputDirectory(await loadProjectConfig(options.config), {
          ...options,
          dir: null,
        });

    if (command === 'optimize') {
      const config = explicitDir
        ? await loadConfigOrDefaults(options.config)
        : await loadProjectConfig(options.config);
      const result = await optimizeOutput(outputDir, config.optimization, {
        projectRoot,
      });
      console.log(
        `Optimized ${result.htmlFiles} HTML files; changed ${result.changedHtmlFiles}; generated or refreshed ${result.addedOrUpdatedSidecars} compression sidecars.`,
      );
      if (result.cache?.enabled) {
        console.log(
          `Cache: ${result.cache.hits} hits, ${result.cache.misses} misses.`,
        );
      }
      console.log(
        formatReport(result.report, path.relative(projectRoot, outputDir)),
      );
    } else if (command === 'analyze') {
      const report = await analyzeOutput(outputDir);
      console.log(
        options.json
          ? JSON.stringify(report, null, 2)
          : formatReport(report, path.relative(projectRoot, outputDir)),
      );
    } else {
      const report = await verify(outputDir, {
        strict: options.strict,
        basePath: options.base,
        hashes: options.hashes,
      });
      if (!options.json) {
        for (const { file, value, reason } of report.errors)
          console.log(`${file}: ${reason}${value ? `: ${value}` : ''}`);
      }
      if (report.hashes && !options.json) {
        const { hashes } = report;
        if (hashes.manifestMissing)
          console.log(
            'No ds-manifest.json. Run ds optimize or ds build first.',
          );
        for (const [label, list] of [
          ['changed', hashes.changed],
          ['missing', hashes.missing],
          ['unlisted', hashes.unlisted],
        ])
          for (const file of list) console.log(`${label}: ${file}`);
      }
      console.log(
        options.json
          ? JSON.stringify(report, null, 2)
          : `Verified ${report.files} files. ${report.errors.length + (report.hashes ? report.hashes.changed.length + report.hashes.missing.length + report.hashes.unlisted.length + (report.hashes.manifestMissing ? 1 : 0) : 0)} issue(s).`,
      );
      if (!report.valid) process.exitCode = 1;
    }
    return;
  }

  throw new Error(`Unknown command "${command}".\n\n${help()}`);
}
