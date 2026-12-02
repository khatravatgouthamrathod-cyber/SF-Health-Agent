import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('QTE-02 flags every primary quote on an opportunity with more than one', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('QTE-02'), {
    sbqq__quote__c: [
      { id: 'PASS', sbqq__opportunity2__c: 'O2', sbqq__primary__c: true },
      { id: 'FAIL1', sbqq__opportunity2__c: 'O1', sbqq__primary__c: true },
      { id: 'FAIL2', sbqq__opportunity2__c: 'O1', sbqq__primary__c: true },
      { id: 'SECONDARY', sbqq__opportunity2__c: 'O2', sbqq__primary__c: false },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
  expect(details[0]).toMatchObject({ opportunityId: 'O1', primaryQuotes: 2 });
});
