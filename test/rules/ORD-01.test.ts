import { expect, it } from 'vitest';
import { basicRule, runOnFixture } from './harness.js';

it('ORD-01 flags activated orders with no order products', async () => {
  const { result, failingIds } = await runOnFixture(await basicRule('ORD-01'), {
    order: [
      { id: 'PASS', ordernumber: '00001', status: 'Activated' },
      { id: 'FAIL', ordernumber: '00002', status: 'Activated' },
      { id: 'DRAFT', ordernumber: '00003', status: 'Draft' },
    ],
    orderitem: [{ id: 'OI1', orderid: 'PASS' }],
  });
  expect(result).toMatchObject({ status: 'failed', population: 2, failed: 1 });
  expect(failingIds).toEqual(['FAIL']);
});
