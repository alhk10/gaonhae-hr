import { strict as assert } from 'node:assert';
import { guardsCollectionStartStep } from './guardsCollectionFlow';
import { GAONHAE_COMPONENT_IDS } from '@/services/guardsPurchaseService';

const adidasItems = [{ key: 'adidas_set', label: 'Adidas Set', qty: 1 }];
const chestGuardId = '3c293381-8020-4124-bef5-9808eaf157f3';
const headgearId = 'a403769f-946a-48f2-b0ab-6dc945c4b853';

const step = (saleStatus: string, items: any[], selections: any = {}) =>
  guardsCollectionStartStep({ saleStatus, items, gender: null, selections });

// Unpaid or unverified orders remain blocked, whether variants are complete or not.
assert.equal(step('pending_verification', adidasItems), 'blocked');
assert.equal(step('pending_verification', [{ key: 'inv:line-1', label: 'Hoodie', size: '150' }]), 'blocked');
assert.equal(step('cancelled', [{ key: 'inv:line-1', label: 'Hoodie', size: '150' }]), 'blocked');

// A verified invoice line needs its size before collection.
assert.equal(step('verified', [{ key: 'inv:line-1', label: 'Gaonhae Hoodie', qty: 1 }]), 'variants');
assert.equal(step('verified', [{ key: 'inv:line-1', label: 'Gaonhae Hoodie', size: '150', qty: 1 }]), 'collect');

// The screenshot case: an existing chest-guard choice is not enough; headgear size and colour are required.
assert.equal(step('verified', adidasItems, {
  [chestGuardId]: { size: 'Size 1' },
}), 'variants');
assert.equal(step('verified', adidasItems, {
  [chestGuardId]: { size: 'Size 1' },
  [headgearId]: { size: 'M' },
}), 'variants');
assert.equal(step('verified', adidasItems, {
  [chestGuardId]: { size: 'Size 1' },
  [headgearId]: { size: 'M', color: 'Blue' },
}), 'collect');

// Groin guards also require their gender choice.
const gaonhaeItems = [{ key: 'gaonhae_set', label: 'Gaonhae Set', qty: 1 }];
const completeWithoutGender = {
  [GAONHAE_COMPONENT_IDS.arm]: { size: 'M' },
  [GAONHAE_COMPONENT_IDS.shin]: { size: 'M' },
  gaonhae_groin: { size: 'M' },
};
assert.equal(step('verified', gaonhaeItems, completeWithoutGender), 'variants');
assert.equal(step('verified', gaonhaeItems, {
  ...completeWithoutGender,
  gaonhae_groin: { size: 'M', gender: 'female' },
}), 'collect');

console.log('guardsCollectionFlow tests passed');
