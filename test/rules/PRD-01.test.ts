import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('PRD-01 flags every product sharing a product code (case and spaces ignored)', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('PRD-01'), {
    product2: [
      { id: 'PASS', name: 'Unique', productcode: 'A-1' },
      { id: 'FAIL1', name: 'Dup 1', productcode: 'B-1' },
      { id: 'FAIL2', name: 'Dup 2', productcode: ' b-1 ' },
      { id: 'NOCODE', name: 'No code', productcode: null },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
  expect(details[0]).toMatchObject({ productsWithCode: 2 });
});
