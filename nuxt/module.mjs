import { defineNuxtModule } from 'nuxt/kit';
import { applyProductionDefaults } from '../src/nuxt-options.mjs';

export default defineNuxtModule({
  meta: {
    name: '@ai.all/ds',
    configKey: 'ds',
    compatibility: { nuxt: '^4.0.0' },
  },
  defaults: {
    minify: true,
    compression: { gzip: true, brotli: true },
  },
  setup(options, nuxt) {
    applyProductionDefaults(nuxt, options);
  },
});
