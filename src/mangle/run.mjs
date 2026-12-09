import { mangleClasses } from './classes.mjs';

export function manglingRequested(mangle) {
  return Boolean(
    mangle && ['advanced', 'aggressive', 'audit'].includes(mangle.mode),
  );
}

/**
 * Class mangling for generators other than Astro. Pages that load JavaScript count
 * as hydrated, so their classes stay unless mangle.scriptedPages is "analyze".
 * Returns the report, or undefined when mangling is not requested.
 */
export async function mangleOutput(directory, mangle) {
  if (!manglingRequested(mangle)) return undefined;
  return mangleClasses(directory, mangle, { hydration: 'scripts' });
}
