import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-03 flags a missing start date, or a missing end date unless the contract is evergreen', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('SUB-03'), {
    contract: [
      { id: 'C1', sbqq__evergreen__c: false },
      { id: 'CE', sbqq__evergreen__c: true },
    ],
    sbqq__subscription__c: [
      {
        id: 'PASS',
        sbqq__contract__c: 'C1',
        sbqq__startdate__c: '2024-01-01',
        sbqq__enddate__c: '2024-12-31',
      },
      { id: 'EVERGREEN', sbqq__contract__c: 'CE', sbqq__startdate__c: '2024-01-01' },
      { id: 'FAIL1', sbqq__contract__c: 'C1', sbqq__enddate__c: '2024-12-31' },
      { id: 'FAIL2', sbqq__contract__c: 'C1', sbqq__startdate__c: '2024-01-01' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 4, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
