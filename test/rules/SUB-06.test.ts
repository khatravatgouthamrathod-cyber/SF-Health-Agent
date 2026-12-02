import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-06 flags original subscriptions whose net quantity with amendments is below zero', async () => {
  const { result, failingIds, details } = await runOnFixture(await basicRule('SUB-06'), {
    sbqq__subscription__c: [
      { id: 'PASS', sbqq__quantity__c: 5 },
      { id: 'PASS-AMEND', sbqq__quantity__c: -2, sbqq__revisedsubscription__c: 'PASS' },
      { id: 'FAIL', sbqq__quantity__c: 1 },
      { id: 'FAIL-AMEND', sbqq__quantity__c: -3, sbqq__revisedsubscription__c: 'FAIL' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 2, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
  expect(details[0]).toMatchObject({ netQuantity: -2 });
});
