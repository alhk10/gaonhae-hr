import { loose } from "@/lib/legacyTypes";
import { describe, it } from 'node:test';
import { deepStrictEqual, throws } from 'node:assert/strict';
import { invoiceDetailChanges } from './invoiceDetailsEdit';

describe('restricted invoice edits', () => {
  const old = [{ id: 'line', size_variant: '130', metadata: { color_variant: 'White', term_id: 'old-term', selected_class_slots: ['old-slot'] } }];
  it('sends only size and colour, not price or quantity', () => {
    const edited = [{ ...old[0], size_variant: '140', color_variant: 'Black', quantity: 9, unit_price: 123 }];
    deepStrictEqual(invoiceDetailChanges(old, loose(edited), {}), [{ item_id: 'line', size: '140', color: 'Black' }]);
  });
  it('sends changed term and cleared slots', () => {
    deepStrictEqual(invoiceDetailChanges(old, [loose({ ...old[0], metadata: { ...old[0]!.metadata, term_id: 'new-term' } })], { line: [] }), [{ item_id: 'line', term_id: 'new-term', class_slots: [] }]);
  });
  it('sends changed grading slot', () => {
    deepStrictEqual(invoiceDetailChanges([{ id: 'g', metadata: { grading_slot_id: 'first' } }], [{ id: 'g', metadata: { grading_slot_id: 'second' } }], {}), [{ item_id: 'g', grading_slot_id: 'second' }]);
  });
  it('does not write unchanged lines', () => {
    deepStrictEqual(invoiceDetailChanges(old, old, { line: ['old-slot'] }), []);
  });
  it('cannot add a line', () => {
    throws(() => invoiceDetailChanges(old, [{ id: 'other' }], {}), /Cannot add/);
  });
});