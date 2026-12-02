import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('SUB-05 flags negative-quantity subscriptions not linked to what they reduce', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('SUB-05'), {
    sbqq__subscription__c: [
      { id: 'ROOT', sbqq__quantity__c: 10 },
      { id: 'PASS', sbqq__quantity__c: -2, sbqq__revisedsubscription__c: 'ROOT' },
      { id: 'FAIL1', sbqq__quantity__c: -1, sbqq__revisedsubscription__c: null },
      { id: 'FAIL2', sbqq__quantity__c: -1, sbqq__revisedsubscription__c: 'MISSING' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 3, failed: 2 });
  expect(failingIds).toEqual(['FAIL1', 'FAIL2']);
});
