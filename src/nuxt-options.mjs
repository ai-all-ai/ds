export function applyProductionDefaults(nuxt, options) {
  if (nuxt.options.dev) return;

  if (options.minify) {
    nuxt.options.vite ??= {};
    nuxt.options.vite.build ??= {};
    if (nuxt.options.vite.build.minify === undefined) {
      nuxt.options.vite.build.minify = true;
    }
    if (nuxt.options.vite.build.cssMinify === undefined) {
      nuxt.options.vite.build.cssMinify = true;
    }
  }

  if (!options.compression) return;
  nuxt.options.nitro ??= {};
  const compression = nuxt.options.nitro.compressPublicAssets;
  if (compression === undefined) {
    nuxt.options.nitro.compressPublicAssets = {
      gzip: options.compression.gzip,
      brotli: options.compression.brotli,
    };
  } else if (compression && typeof compression === 'object') {
    compression.gzip ??= options.compression.gzip;
    compression.brotli ??= options.compression.brotli;
  }
}

// Defaults < `ds` key in nuxt.config < inline module options; `compression: false` turns compression off.
export function resolveModuleOptions(configOptions = {}, inlineOptions = {}) {
  const merged = { minify: true, ...configOptions, ...inlineOptions };
  const compression = merged.compression ?? {};
  merged.compression =
    compression === false
      ? false
      : { gzip: true, brotli: true, ...compression };
  return merged;
}
