import { promisify } from 'node:util';
import zlib from 'node:zlib';

const { constants } = zlib;
const gzip = promisify(zlib.gzip);
const brotliCompress = promisify(zlib.brotliCompress);

// Node compresses on the libuv thread pool, which has 4 threads by default.
export const COMPRESSION_CONCURRENCY = 4;

/** The sidecar formats: name in the config, file extension, level and codec. */
export const FORMATS = [
  {
    name: 'gzip',
    extension: '.gz',
    level: constants.Z_BEST_COMPRESSION,
    compress: (contents) =>
      gzip(contents, { level: constants.Z_BEST_COMPRESSION }),
    decompress: promisify(zlib.gunzip),
  },
  {
    name: 'brotli',
    extension: '.br',
    level: constants.BROTLI_MAX_QUALITY,
    compress: (contents) =>
      brotliCompress(contents, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
        },
      }),
    decompress: promisify(zlib.brotliDecompress),
  },
];

export function isSidecar(file) {
  return FORMATS.some(({ extension }) => file.endsWith(extension));
}
