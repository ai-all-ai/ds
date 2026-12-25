import fs from 'node:fs/promises';
import path from 'node:path';

export const STAGE_PREFIX = '.ds-stage-';

/**
 * Lets produce(stage) build a site in a hidden folder of the project, then swaps it into target.
 * When anything fails, the previous output stays or is put back. Returns what produce returns.
 */
export async function withStagedOutput(root, target, label, produce) {
  const temporary = await fs.mkdtemp(path.join(root, STAGE_PREFIX));
  const stage = path.join(temporary, 'site');
  const backup = path.join(temporary, 'previous');
  let moved = false;
  let keepBackup = false;
  try {
    const result = await produce(stage);
    await fs.mkdir(path.dirname(target), { recursive: true });
    try {
      await fs.rename(target, backup);
      moved = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await fs.rename(stage, target);
    return result;
  } catch (error) {
    if (moved) {
      try {
        await fs.rm(target, { recursive: true, force: true });
        await fs.rename(backup, target);
      } catch (restoreError) {
        keepBackup = true;
        throw new AggregateError(
          [error, restoreError],
          `${label} failed and the previous output could not be restored. It remains at ${backup}`,
        );
      }
    }
    throw error;
  } finally {
    await fs.rm(keepBackup ? stage : temporary, {
      recursive: true,
      force: true,
    });
  }
}
