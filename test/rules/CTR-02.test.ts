import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('CTR-02 flags end before start, and a missing end date unless evergreen', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('CTR-02'), {
    contract: [
      { id: 'PASS', startdate: '2024-01-01', enddate: '2024-12-31' },
      { id: 'EVERGREEN', startdate: '2024-01-01', enddate: null, sbqq__evergreen__c: true },
      { id: 'FAIL1', startdate: '2024-06-01', enddate: '2024-01-01' },
      { id: 'FAIL2', startdate: '2024-01-01', enddate: null, sbqq__evergreen__c: false },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 4, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
