import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('CTR-01 flags activated contracts with neither subscriptions nor assets', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('CTR-01'), {
    contract: [
      { id: 'PASS1', status: 'Activated' },
      { id: 'PASS2', status: 'Activated' },
      { id: 'FAIL', status: 'Activated' },
      { id: 'DRAFT', status: 'Draft' },
    ],
    sbqq__subscription__c: [{ id: 'S1', sbqq__contract__c: 'PASS1' }],
    order: [{ id: 'O1', contractid: 'PASS2' }],
    orderitem: [{ id: 'OI1', orderid: 'O1' }],
    asset: [{ id: 'A1', sbqq__orderproduct__c: 'OI1' }],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
});
