import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_CONFIG,
  loadConfig,
  resolveOutputDirectory,
} from './config.mjs';
import { runGenerator } from './build.mjs';
import { optimizeOutput } from './optimize.mjs';
import { analyzeOutput, formatReport } from './report.mjs';

const projectRoot = process.cwd();
const packageJson = JSON.parse(
  await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'),
);

function help() {
  return `DS ${packageJson.version}

Usage:
  ds init
  ds build [--config <file>]
  ds optimize [--dir <output>] [--config <file>]
  ds analyze [--dir <output>] [--config <file>] [--json]

Commands:
  init       Create ds.config.json without overwriting existing files
  build      Run the configured static generator, then optimize its output
  optimize   Optimize an existing static output directory
  analyze    Report raw, gzip and Brotli sizes for the output

Critical CSS and HTML minification are opt-in. See README.md for configuration.`;
}

function parseOptions(args) {
  const options = {
    config: 'ds.config.json',
    dir: null,
    json: false,
    positional: [],
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--config' || argument === '--dir') {
      const value = args[index + 1];
      if (!value || value.startsWith('--'))
        throw new Error(`${argument} requires a value.`);
      options[argument === '--config' ? 'config' : 'dir'] = value;
      index += 1;
    } else if (argument === '--json') options.json = true;
    else if (argument.startsWith('-'))
      throw new Error(`Unknown option: ${argument}`);
    else options.positional.push(argument);
  }
  return options;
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

async function writeConfig() {
  const configPath = path.join(projectRoot, 'ds.config.json');
  try {
    await fs.access(configPath);
    console.log('Kept existing ds.config.json.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await fs.writeFile(
      configPath,
      `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`,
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
    if (args.length > 1) throw new Error('Usage: ds init');
    await writeConfig();
    return;
  }

  const options = parseOptions(args.slice(1));
  if (command === 'build') {
    if (options.positional.length || options.dir || options.json) {
      throw new Error('Usage: ds build [--config <file>]');
    }
    const config = await loadProjectConfig(options.config);
    console.log(`Running: ${config.generator.command.join(' ')}`);
    await runGenerator(config.generator.command, projectRoot);
    const outputDir = await getOutputDirectory(config, options);
    const result = await optimizeOutput(outputDir, config.optimization);
    console.log(
      `Optimized ${result.htmlFiles} HTML files; changed ${result.changedHtmlFiles}; generated or refreshed ${result.addedOrUpdatedSidecars} compression sidecars.`,
    );
    console.log(
      formatReport(result.report, path.relative(projectRoot, outputDir)),
    );
    return;
  }
  if (command === 'optimize' || command === 'analyze') {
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
    if (command === 'optimize' && options.json) {
      throw new Error('The --json option is supported by ds analyze only.');
    }
    const config = await loadProjectConfig(options.config);
    const outputDir = await getOutputDirectory(config, {
      ...options,
      dir: options.dir ?? options.positional[0],
    });

    if (command === 'optimize') {
      const result = await optimizeOutput(outputDir, config.optimization);
      console.log(
        `Optimized ${result.htmlFiles} HTML files; changed ${result.changedHtmlFiles}; generated or refreshed ${result.addedOrUpdatedSidecars} compression sidecars.`,
      );
      console.log(
        formatReport(result.report, path.relative(projectRoot, outputDir)),
      );
    } else {
      const report = await analyzeOutput(outputDir);
      console.log(
        options.json
          ? JSON.stringify(report, null, 2)
          : formatReport(report, path.relative(projectRoot, outputDir)),
      );
    }
    return;
  }

  throw new Error(`Unknown command "${command}".\n\n${help()}`);
}
