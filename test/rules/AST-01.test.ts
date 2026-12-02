import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('AST-01 flags assets missing a product or an account', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('AST-01'), {
    product2: [{ id: 'P1' }],
    account: [{ id: 'A1' }],
    asset: [
      { id: 'PASS', product2id: 'P1', accountid: 'A1' },
      { id: 'FAIL1', product2id: 'P9', accountid: 'A1' },
      { id: 'FAIL2', product2id: 'P1', accountid: null },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
