import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('BND-03 flags options on a bundle cycle, including a product containing itself', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('BND-03'), {
    sbqq__productoption__c: [
      { id: 'PASS', name: 'A contains B', sbqq__configuredsku__c: 'A', sbqq__optionalsku__c: 'B' },
      { id: 'FAIL1', name: 'C contains D', sbqq__configuredsku__c: 'C', sbqq__optionalsku__c: 'D' },
      { id: 'FAIL2', name: 'D contains C', sbqq__configuredsku__c: 'D', sbqq__optionalsku__c: 'C' },
      { id: 'FAIL3', name: 'E contains E', sbqq__configuredsku__c: 'E', sbqq__optionalsku__c: 'E' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 4, failed: 3 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2', 'FAIL3']);
});
