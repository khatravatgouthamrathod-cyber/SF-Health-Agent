import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('QTE-01 flags primary or agreed quotes that have no lines', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('QTE-01'), {
    sbqq__quote__c: [
      { id: 'PASS', name: 'Primary with line', sbqq__primary__c: true, sbqq__lineitemcount__c: 1 },
      { id: 'FAIL1', name: 'Primary empty', sbqq__primary__c: true, sbqq__lineitemcount__c: 0 },
      { id: 'FAIL2', name: 'Accepted empty', sbqq__primary__c: false, sbqq__status__c: 'Accepted' },
      { id: 'DRAFT', name: 'Draft empty', sbqq__primary__c: false, sbqq__status__c: 'Draft' },
    ],
    sbqq__quoteline__c: [{ id: 'L1', sbqq__quote__c: 'PASS' }],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
