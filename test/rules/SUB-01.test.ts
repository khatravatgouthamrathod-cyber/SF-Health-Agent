import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-01 flags subscriptions with no contract or a contract that does not exist', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('SUB-01'), {
    contract: [{ id: 'C1' }],
    sbqq__subscription__c: [
      { id: 'PASS', sbqq__contract__c: 'C1' },
      { id: 'FAIL1', sbqq__contract__c: null },
      { id: 'FAIL2', sbqq__contract__c: 'C9' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
