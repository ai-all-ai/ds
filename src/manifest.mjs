import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { listFiles, relativePosix } from './files.mjs';

export const MANIFEST_NAME = 'ds-manifest.json';
export const MANIFEST_SCHEMA_VERSION = 1;

async function sha256(file) {
  const hash = createHash('sha256');
  hash.update(await fs.readFile(file));
  return hash.digest('hex');
}

async function hashOutput(root) {
  const files = {};
  for (const file of await listFiles(root)) {
    const relative = relativePosix(root, file);
    if (relative === MANIFEST_NAME) continue;
    files[relative] = {
      sha256: await sha256(file),
      bytes: (await fs.stat(file)).size,
    };
  }
  return files;
}

/**
 * Writes ds-manifest.json: sha256 and size of every file in the output, except the manifest itself.
 * Keys are sorted so the file is stable between runs with identical output.
 */
export async function writeManifest(outputDir) {
  const root = path.resolve(outputDir);
  const files = await hashOutput(root);
  const sorted = Object.fromEntries(
    Object.keys(files)
      .sort()
      .map((key) => [key, files[key]]),
  );
  const manifest = { schemaVersion: MANIFEST_SCHEMA_VERSION, files: sorted };
  await fs.writeFile(
    path.join(root, MANIFEST_NAME),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return { files: Object.keys(sorted).length };
}

/**
 * Compares the output with ds-manifest.json.
 * changed: content differs from the manifest. missing: listed but absent.
 * unlisted: present but not in the manifest.
 */
export async function checkManifest(outputDir) {
  const root = path.resolve(outputDir);
  let manifest;
  try {
    manifest = JSON.parse(
      await fs.readFile(path.join(root, MANIFEST_NAME), 'utf8'),
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {
        valid: false,
        manifestMissing: true,
        changed: [],
        missing: [],
        unlisted: [],
      };
    }
    throw error;
  }
  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported ds-manifest.json schemaVersion ${manifest.schemaVersion}.`,
    );
  }
  const actual = await hashOutput(root);
  const changed = [];
  const missing = [];
  for (const [file, entry] of Object.entries(manifest.files)) {
    if (!actual[file]) missing.push(file);
    else if (actual[file].sha256 !== entry.sha256) changed.push(file);
  }
  const unlisted = Object.keys(actual).filter((file) => !manifest.files[file]);
  return {
    valid:
      changed.length === 0 && missing.length === 0 && unlisted.length === 0,
    manifestMissing: false,
    changed,
    missing,
    unlisted,
  };
}
