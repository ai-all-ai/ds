import {
  applyProductionDefaults,
  resolveModuleOptions,
} from '../src/nuxt-options.mjs';

// A plain function module: no `nuxt/kit` import, so it also loads when DS is linked (npm link, file:)
// and Node cannot resolve Nuxt from the DS folder.
export default function dsNuxtModule(inlineOptions, nuxt) {
  applyProductionDefaults(
    nuxt,
    resolveModuleOptions(nuxt.options.ds, inlineOptions),
  );
}
