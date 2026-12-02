import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('AST-02 flags original assets whose net quantity with revisions is below zero', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('AST-02'), {
    asset: [
      { id: 'PASS', quantity: 3 },
      { id: 'PASS-REV', quantity: -1, sbqq__revisedasset__c: 'PASS' },
      { id: 'FAIL', quantity: 1 },
      { id: 'FAIL-REV', quantity: -2, sbqq__revisedasset__c: 'FAIL' },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 2, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
});
