import { strict as assert } from 'node:assert';
import { guardsOrderDisplayLines } from './guardsOrderDisplay';

// Limited-edition colour comes from design; its label is not repeated in the name.
assert.deepEqual(guardsOrderDisplayLines([{
  key: 'le:shirt:White:130',
  label: 'Limited Edition - 2026 Limited Edition Christmas T-shirts (White / 130)',
  design: 'White',
  size: '130',
  qty: 2,
}], null, {}), [{
  key: 'le:shirt:White:130',
  name: '2026 Limited Edition Christmas T-shirts',
  quantity: 2,
  size: '130',
  color: 'White',
  gender: null,
  missing: [],
}]);

// Staff-invoice products use the saved line's size and colour.
assert.deepEqual(guardsOrderDisplayLines([{
  key: 'inv:line-1', label: 'Adidas White Uniform', size: '140', design: 'White', qty: 1,
}], null, {})[0], {
  key: 'inv:line-1', name: 'Adidas White Uniform', quantity: 1, size: '140', color: 'White', gender: null, missing: [],
});
assert.deepEqual(guardsOrderDisplayLines([
  { key: 'inv:line-2', label: 'Gaonhae White T-Shirt', qty: 1 },
], null, {})[0]!.missing, ['Size']);

// A mixed cart does not hide its limited-edition lines behind invoice lines.
assert.deepEqual(guardsOrderDisplayLines([
  { key: 'inv:line-3', label: 'Gaonhae Hoodie', size: 'M', qty: 1 },
  { key: 'le:shirt:Black:150', label: 'Limited Edition - Christmas Shirt (Black / 150)', design: 'Black', size: '150', qty: 1 },
], null, {}).map((line) => line.name), ['Gaonhae Hoodie', 'Christmas Shirt']);

// Individual products read staff's saved size and colour selections.
assert.deepEqual(guardsOrderDisplayLines([{
  key: 'product-1', product_id: 'product-1', label: 'Adidas Headgear', qty: 1,
  requires_size: true, requires_color: true, sizes: ['S', 'M'],
}], null, {
  'product-1': { size: 'M', color: 'Blue' },
}), [{
  key: 'product-1:product-1', name: 'Adidas Headgear', quantity: 1,
  size: 'M', color: 'Blue', gender: null, missing: [],
}]);

// Packages expand to their components and retain the package quantity.
const packageLines = guardsOrderDisplayLines([{ key: 'adidas_set', label: 'Adidas Set', qty: 2 }], null, {
  '3c293381-8020-4124-bef5-9808eaf157f3': { size: 'Size 2' },
  'a403769f-946a-48f2-b0ab-6dc945c4b853': { size: 'M', color: 'Red' },
});
assert.deepEqual(packageLines.map((line) => line.name), ['Adidas Chestguard', 'Adidas Headgear']);
assert.deepEqual(packageLines.map((line) => line.quantity), [2, 2]);
assert.equal(packageLines[0]!.size, 'Size 2');
assert.equal(packageLines[1]!.color, 'Red');
assert.deepEqual(packageLines.map((line) => line.missing), [[], []]);

// Missing package choices are explicit, including groin-guard gender.
const incomplete = guardsOrderDisplayLines([{ key: 'adidas_set', label: 'Adidas Set', qty: 1 }], null, {});
assert.deepEqual(incomplete[0]!.missing, ['Size']);
assert.deepEqual(incomplete[1]!.missing, ['Size', 'Colour']);
const groin = guardsOrderDisplayLines([{ key: 'gaonhae_set', label: 'Guard Set', qty: 1 }], null, {})
  .find((line) => line.name === 'Gaonhae Groin Guard');
assert.deepEqual(groin?.missing, ['Size', 'Gender']);

console.log('guardsOrderDisplay tests passed');
