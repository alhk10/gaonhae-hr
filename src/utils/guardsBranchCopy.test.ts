import assert from 'node:assert/strict';
import {
  canCopyGuardsSettings,
  copySettingsSummary,
  eligibleCopyDestinations,
  normalizeCopyBranch,
  priceCurrencyMismatches,
} from './guardsBranchCopy';

const branches = [
  { id: 'balmoral', name: 'Balmoral', country: 'Singapore' },
  { id: 'yishun', name: 'Yishun', country: 'Singapore' },
  { id: 'yishun', name: 'Yishun Duplicate', country: 'Singapore' },
  { id: 'floreat', name: 'Floreat', country: 'Australia' },
];

const dests = eligibleCopyDestinations(branches, 'balmoral');
assert.deepEqual(dests.map((d) => d.id), ['yishun', 'floreat']);
assert.equal(dests[0]?.currency, 'SGD');
assert.equal(dests[1]?.currency, 'AUD');

const src = normalizeCopyBranch(branches[0]);
assert.equal(priceCurrencyMismatches(src, dests, ['yishun'], true).length, 0);
assert.deepEqual(priceCurrencyMismatches(src, dests, ['yishun', 'floreat'], true).map((b) => b.id), ['floreat']);
assert.equal(priceCurrencyMismatches(src, dests, ['floreat'], false).length, 0);

assert.equal(copySettingsSummary(true, true), 'Availability and prices');
assert.equal(copySettingsSummary(true, false), 'Availability');
assert.equal(copySettingsSummary(false, true), 'Prices');
assert.equal(copySettingsSummary(false, false), '');

assert.deepEqual(
  canCopyGuardsSettings({ branchId: 'balmoral', loading: false, saving: false, itemCount: 5, dirtyCount: 1, eligibleTargetCount: 2 }),
  { allowed: false, reason: 'Save your changes before copying.' },
);
assert.deepEqual(
  canCopyGuardsSettings({ branchId: 'balmoral', loading: false, saving: false, itemCount: 0, dirtyCount: 0, eligibleTargetCount: 2 }),
  { allowed: false, reason: 'No products to copy.' },
);
assert.deepEqual(
  canCopyGuardsSettings({ branchId: 'balmoral', loading: false, saving: false, itemCount: 5, dirtyCount: 0, eligibleTargetCount: 0 }),
  { allowed: false, reason: 'No other branches available to copy to.' },
);
assert.deepEqual(
  canCopyGuardsSettings({ branchId: 'balmoral', loading: false, saving: false, itemCount: 5, dirtyCount: 0, eligibleTargetCount: 2 }),
  { allowed: true, reason: null },
);

console.log('guardsBranchCopy tests passed');