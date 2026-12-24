import test from 'node:test';
import assert from 'node:assert/strict';
import { isNuxtOutput } from '../src/adapters/nuxt.mjs';

test('nuxt-ssg accepts .output/public in every spelling, also on Windows', () => {
  for (const dir of [
    '.output/public',
    './.output/public',
    '.output/public/',
    '.output\\public',
  ])
    assert.equal(isNuxtOutput(dir), true, dir);
  for (const dir of ['dist', '.output', '.output/public/sub'])
    assert.equal(isNuxtOutput(dir), false, dir);
});
