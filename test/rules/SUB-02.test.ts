import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-02 flags subscriptions missing a product or an account', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('SUB-02'), {
    product2: [{ id: 'P1' }],
    account: [{ id: 'A1' }],
    sbqq__subscription__c: [
      { id: 'PASS', sbqq__product__c: 'P1', sbqq__account__c: 'A1' },
      { id: 'FAIL1', sbqq__product__c: null, sbqq__account__c: 'A1' },
      { id: 'FAIL2', sbqq__product__c: 'P1', sbqq__account__c: 'A9' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
  expect(details[0]).toMatchObject({ productProblem: 'missing', accountProblem: null });
  expect(details[1]).toMatchObject({ productProblem: null, accountProblem: 'not found' });
});
