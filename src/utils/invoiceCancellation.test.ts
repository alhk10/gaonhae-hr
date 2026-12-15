import { strict as assert } from 'node:assert';
import { invoiceCancellationRefundDecision } from './invoiceCancellation';

assert.deepEqual(invoiceCancellationRefundDecision(false, 130.80, true), {
  releaseHeldCredit: false,
  creditAmount: 0,
  totalRefunded: 0,
  amountRetained: 130.80,
});

assert.deepEqual(invoiceCancellationRefundDecision(true, 130.80, true), {
  releaseHeldCredit: true,
  creditAmount: 130.80,
  totalRefunded: 130.80,
  amountRetained: 0,
});

assert.deepEqual(invoiceCancellationRefundDecision(true, 49.05, false), {
  releaseHeldCredit: true,
  creditAmount: 0,
  totalRefunded: 49.05,
  amountRetained: 0,
});

console.log('invoiceCancellation tests passed');
