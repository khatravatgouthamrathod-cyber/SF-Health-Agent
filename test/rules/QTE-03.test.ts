import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('QTE-03 flags amendment quotes not linked to an existing contract on the quote or its opportunity', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('QTE-03'), {
    contract: [{ id: 'C1' }],
    opportunity: [
      { id: 'O-LINKED', sbqq__amendedcontract__c: 'C1' },
      { id: 'O-NONE', sbqq__amendedcontract__c: null },
    ],
    sbqq__quote__c: [
      { id: 'PASS1', sbqq__type__c: 'Amendment', sbqq__mastercontract__c: 'C1' },
      { id: 'PASS2', sbqq__type__c: 'Amendment', sbqq__opportunity2__c: 'O-LINKED' },
      { id: 'FAIL1', sbqq__type__c: 'Amendment', sbqq__opportunity2__c: 'O-NONE' },
      { id: 'FAIL2', sbqq__type__c: 'Amendment', sbqq__mastercontract__c: 'C9' },
      { id: 'NEW', sbqq__type__c: 'Quote', sbqq__mastercontract__c: null },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 4, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
  expect(details.map((d) => d.problem)).toEqual([
    'no contract linked',
    'linked contract not found',
  ]);
});
