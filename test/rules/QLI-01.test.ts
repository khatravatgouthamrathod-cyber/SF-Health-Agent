import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('QLI-01 flags quote lines with no product or a product that does not exist', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('QLI-01'), {
    product2: [{ id: 'P1' }],
    sbqq__quote__c: [{ id: 'Q1', sbqq__account__c: 'A1' }],
    sbqq__quoteline__c: [
      { id: 'PASS', sbqq__quote__c: 'Q1', sbqq__product__c: 'P1' },
      { id: 'FAIL1', sbqq__quote__c: 'Q1', sbqq__product__c: null },
      { id: 'FAIL2', sbqq__quote__c: 'Q1', sbqq__product__c: 'P9' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
