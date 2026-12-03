import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProductionDefaults } from '../src/nuxt-options.mjs';

test('Nuxt production defaults enable framework minification and compression', () => {
  const nuxt = { options: { dev: false } };
  applyProductionDefaults(nuxt, {
    minify: true,
    compression: { gzip: true, brotli: true },
  });

  assert.equal(nuxt.options.vite.build.minify, true);
  assert.equal(nuxt.options.vite.build.cssMinify, true);
  assert.deepEqual(nuxt.options.nitro.compressPublicAssets, {
    gzip: true,
    brotli: true,
  });
});

test('Nuxt module preserves explicit project settings', () => {
  const nuxt = {
    options: {
      dev: false,
      vite: { build: { minify: false, cssMinify: false } },
      nitro: { compressPublicAssets: false },
    },
  };
  applyProductionDefaults(nuxt, {
    minify: true,
    compression: { gzip: true, brotli: true },
  });

  assert.equal(nuxt.options.vite.build.minify, false);
  assert.equal(nuxt.options.vite.build.cssMinify, false);
  assert.equal(nuxt.options.nitro.compressPublicAssets, false);
});

test('Nuxt module does not apply production transforms in development', () => {
  const nuxt = { options: { dev: true } };
  applyProductionDefaults(nuxt, {
    minify: true,
    compression: { gzip: true, brotli: true },
  });

  assert.deepEqual(nuxt.options, { dev: true });
});
