import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { loadPack } from '../../src/rules/loader.js';

it('every basic-correctness rule has a fixture test', async () => {
  const { rules } = await loadPack(path.resolve('rules'), 'basic-correctness');
  const missing = rules
    .map((r) => r.id)
    .filter((id) => !existsSync(path.resolve('test', 'rules', `${id}.test.ts`)));
  expect(missing).toEqual([]);
});
