import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('OPP-01 flags Closed Won opportunities with no line items', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('OPP-01'), {
    opportunity: [
      { id: 'PASS', name: 'Won with lines', iswon: true, hasopportunitylineitem: true },
      { id: 'FAIL', name: 'Won empty', iswon: true, hasopportunitylineitem: false },
      { id: 'OPEN', name: 'Not won', iswon: false, hasopportunitylineitem: false },
      {
        id: 'OLD',
        name: 'Out of window',
        iswon: true,
        hasopportunitylineitem: false,
        _in_window: false,
      },
    ],
  });
  expect(result).toMatchObject({ status: 'failed', population: 2, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
});
