import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-04 flags subscriptions ending before they start', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('SUB-04'), {
    sbqq__subscription__c: [
      { id: 'PASS', sbqq__startdate__c: '2024-01-01', sbqq__enddate__c: '2024-12-31' },
      { id: 'FAIL', sbqq__startdate__c: '2024-06-01', sbqq__enddate__c: '2024-05-31' },
      { id: 'NODATES', sbqq__startdate__c: null, sbqq__enddate__c: '2024-05-31' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 2, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
});
