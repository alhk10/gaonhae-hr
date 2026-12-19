import { correctionChanges, isNoteOnly } from './correctionChanges';
let fail = 0;
const t = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) { fail++; console.error('FAIL', name, got, want); }
};
t('empty request is note only', isNoteOnly(correctionChanges({}, undefined)), true);
const a = correctionChanges({ amount: 45 }, { cur_amount: 49.05 });
t('amount change listed', [a.length, a[0]!.from, a[0]!.to, a[0]!.same], [1, 49.05, 45, false]);
t('amount change is not note only', isNoteOnly(a), false);
t('payment method shown', correctionChanges({ payment_method: 'bank_transfer' }, { cur_payment_method: 'paynow' })[0]!.field, 'payment_method');
t('same payment method is note only', isNoteOnly(correctionChanges({ payment_method: 'paynow' }, { cur_payment_method: 'PayNow' })), true);
if (fail) throw new Error(`${fail} failed`);
console.log('all passed');
