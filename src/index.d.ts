export type DeployProfile =
  | 'netlify'
  | 'cloudflare-pages'
  | 'github-pages'
  | 'vercel'
  | 'nginx'
  | 'apache';
export type BuildMode =
  | 'astro-ssg'
  | 'nuxt-ssg'
  | 'vue-ssg'
  | 'static-html'
  | 'vue-spa'
  | 'nuxt-build'
  | 'custom';
export interface MangleConfig {
  mode: 'safe' | 'advanced' | 'aggressive' | 'audit';
  classes: boolean;
  privatePrefixes: string[];
  preserve: string[];
  dynamic: 'preserve-and-report';
  externalCss: boolean;
  scriptedPages: 'protect' | 'analyze';
}

export interface DSConfig {
  $schema?: string;
  schemaVersion: 1;
  mode?: BuildMode;
  vueSsg?: { entry: string; crawl?: { enabled: boolean; maxPages: number } };
  staticHtml?: { sourceDir: string };
  generator: { command: string[]; outputDir: string };
  optimization: {
    html: { minify: boolean };
    criticalCss: {
      enabled: boolean;
      routes: string[];
      allowRules: string[];
      preload: 'body' | false;
    };
    compression: { gzip: boolean; brotli: boolean };
    assets?: {
      minifyCss: boolean;
      minifyJs: boolean;
      shortenModuleNames: boolean;
    };
    budgets?: { javascriptGzipKb: number | null; cssGzipKb: number | null };
    deploy?: { profile: DeployProfile | null; immutablePaths: string[] };
    cache?: { enabled: boolean; dir: string };
    manifest?: boolean;
  };
  mangle: MangleConfig;
}

export interface AssetSize {
  files: number;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number;
}

export interface AnalyzeReport {
  fileCount: number;
  totalRawBytes: number;
  compressible: AssetSize;
  groups: Record<string, AssetSize>;
}

export interface BuildResult {
  htmlFiles: number;
  changedHtmlFiles: number;
  criticalCssFiles: number;
  gzipFiles: number;
  brotliFiles: number;
  addedOrUpdatedSidecars: number;
  initialFileCount: number;
  /** Standalone CSS and JS minification totals. */
  assets?: {
    css: { files: number; savedBytes: number };
    js: { files: number; savedBytes: number };
  };
  /** Number of files listed in ds-manifest.json. */
  manifestFiles?: number;
  /** Hosting files written for optimization.deploy.profile. */
  deployFiles?: string[];
  /** Hits and misses of the optional optimization cache. */
  cache?: { enabled: boolean; hits: number; misses: number };
  report: AnalyzeReport;
  islandManifest?: Array<{
    path: string;
    islands: Array<{
      component: string | null;
      renderer: string | null;
      strategy: string | null;
      options: Record<string, unknown>;
    }>;
  }>;
  mangle?: {
    mode: MangleConfig['mode'];
    enabled: boolean;
    renamed: Record<string, string>;
    protected: Record<string, string>;
    dynamicClassAccess: boolean;
    dynamicPages: Array<{ path: string; privateClasses: string[] }>;
    htmlFiles: string[];
    beforeBytes: number;
    afterBytes: number;
    savedBytes: number;
  };
}

export interface DoctorReport {
  node: string;
  platform: string;
  project: string;
  packageManager: string;
  framework: string;
  astro: string | null;
  '@astrojs/vue': string | null;
  vue: string | null;
  vite: string | null;
  nuxt: string | null;
  warnings: string[];
}

export class DSBuildError extends Error {
  code: 'DS_BUILD_FAILED';
  cause?: unknown;
}

export const DEFAULT_CONFIG: DSConfig;
export function defineConfig(config: Partial<DSConfig>): DSConfig;
export function validateConfig(config: unknown): DSConfig;
export function loadConfig(
  projectRoot: string,
  configFile?: string,
): Promise<DSConfig>;
export function resolveConfig(
  projectRoot: string,
  configFile?: string,
): Promise<DSConfig>;
export function resolveOutputDirectory(
  projectRoot: string,
  outputDir: string,
): Promise<string>;
export function resolvePlannedOutputDirectory(
  projectRoot: string,
  outputDir: string,
): Promise<string>;
export function doctor(projectRoot?: string): Promise<DoctorReport>;
export function build(
  projectRoot: string,
  config?: DSConfig | string,
): Promise<BuildResult | undefined>;
export function generate(
  projectRoot: string,
  config?: DSConfig | string,
): Promise<BuildResult | undefined>;
export function analyze(outputDir: string): Promise<AnalyzeReport>;
export function analyzeOutput(outputDir: string): Promise<AnalyzeReport>;
export interface ManifestEntry {
  sha256: string;
  bytes: number;
}
export interface ManifestCheck {
  valid: boolean;
  manifestMissing: boolean;
  changed: string[];
  missing: string[];
  unlisted: string[];
}
export interface VerifyOptions {
  strict?: boolean;
  /** Subpath the output is served from, for example "/docs". */
  basePath?: string;
  /** Compare every file with ds-manifest.json. */
  hashes?: boolean;
}
export function verify(
  outputDir: string,
  options?: VerifyOptions,
): Promise<{
  valid: boolean;
  files: number;
  errors: Array<{ file: string; value?: string; reason: string }>;
  hashes?: ManifestCheck;
}>;
export function normalizeBasePath(value?: string | null): string;
export const MANIFEST_NAME: 'ds-manifest.json';
export const MANIFEST_SCHEMA_VERSION: 1;
export function createCache(
  settings: { enabled: boolean; dir?: string } | undefined,
  context?: { projectRoot?: string },
): {
  stats: { enabled: boolean; hits: number; misses: number };
  get(key: string): Promise<Buffer | null>;
  set(key: string, value: Buffer | string): Promise<void>;
};
export const DEPLOY_PROFILES: readonly DeployProfile[];
export function writeDeployFiles(
  outputDir: string,
  deploy: { profile: DeployProfile | null; immutablePaths?: string[] },
): Promise<string[]>;
export function writeManifest(outputDir: string): Promise<{ files: number }>;
export function checkManifest(outputDir: string): Promise<ManifestCheck>;
export function resolveRequest(
  root: string,
  urlPath: string,
): Promise<string | null>;
export function createPreviewServer(
  outputDir: string,
  options?: { basePath?: string },
): import('node:http').Server;
export function optimizeOutput(
  outputDir: string,
  optimization: DSConfig['optimization'],
): Promise<BuildResult>;
export function runGenerator(command: string[], cwd: string): Promise<void>;
export function buildAstro(
  projectRoot: string,
  outputDir: string,
  optimization: DSConfig['optimization'],
  mangle?: MangleConfig,
): Promise<BuildResult | undefined>;
export function buildNuxt(
  projectRoot: string,
  outputDir: string,
  optimization: DSConfig['optimization'],
  mangle?: MangleConfig,
): Promise<BuildResult>;
export function formatReport(report: AnalyzeReport, root?: string): string;
export function buildStaticHtml(
  projectRoot: string,
  outputDir: string,
  optimization: DSConfig['optimization'],
  staticHtml: { sourceDir: string },
  mangle?: MangleConfig,
): Promise<BuildResult & { sourceFiles: number }>;
export function buildVueSsg(
  projectRoot: string,
  outputDir: string,
  optimization: DSConfig['optimization'],
  vueSsg: { entry: string; crawl?: { enabled: boolean; maxPages: number } },
  mangle?: MangleConfig,
): Promise<
  BuildResult & {
    routes: string[];
    crawl: {
      enabled: boolean;
      discovered: string[];
      skipped: Array<{ route: string; reason: string }>;
    };
  }
>;
export function applyProductionDefaults(
  nuxt: {
    options: {
      dev: boolean;
      vite?: Record<string, unknown>;
      nitro?: Record<string, unknown>;
    };
  },
  options: {
    minify?: boolean;
    compression?: { gzip: boolean; brotli: boolean };
  },
): void;
