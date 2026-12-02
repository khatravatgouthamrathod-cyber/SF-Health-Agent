import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('QLI-02 flags bundle components whose parent line is missing or on another quote', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('QLI-02'), {
    sbqq__quoteline__c: [
      { id: 'PARENT', sbqq__quote__c: 'Q1', sbqq__requiredby__c: null },
      { id: 'PASS', sbqq__quote__c: 'Q1', sbqq__requiredby__c: 'PARENT' },
      { id: 'FAIL1', sbqq__quote__c: 'Q1', sbqq__requiredby__c: 'MISSING' },
      { id: 'FAIL2', sbqq__quote__c: 'Q2', sbqq__requiredby__c: 'PARENT' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
  expect(details.map((d) => d.problem)).toEqual([
    'parent line not found',
    'parent line on another quote',
  ]);
});
