import { helloCartTotals, membershipPrice, membershipPriceFlag, membershipPaymentAction, staffInvoiceTotals, sgMembershipIncluded } from './membership';
const ends = ['2027-03-25', '2027-06-25', '2027-09-24', '2027-12-17'];
const eq = (n: string, a: unknown, b: unknown) => { if (a !== b) throw new Error(`${n}: expected ${b}, got ${a}`); };
eq('basic before 2027 is $40', membershipPrice('basic', ends, '2026-12-20'), 40);
eq('basic joining in Term 2 is $30', membershipPrice('basic', ends, '2027-04-10'), 30);
eq('basic joining in Term 4 is $10', membershipPrice('basic', ends, '2027-10-01'), 10);
eq('silver late joiner full price', membershipPrice('silver', ends, '2027-04-10'), 100);
eq('gold full price', membershipPrice('gold', ends, '2027-07-10'), 150);
eq('platinum full price', membershipPrice('platinum', ends, '2026-12-20'), 200);
// Membership prices include GST even when class fees have GST added on top (INV-202612-0380 was charged 741.20).
const cart = helloCartTotals([{ amount: 640 }, { amount: 40, gstIncluded: true }], 0.09, false);
eq('basic in a prepaid cart costs $40 in total', cart.total, 737.6);
eq('gst added on top excludes the membership', cart.gstShown, 57.6);
eq('all gst in the total', cart.gst, 60.9);
eq('silver costs $100 in total', helloCartTotals([{ amount: 100, gstIncluded: true }], 0.09, false).total, 100);
eq('gold costs $150 in total', helloCartTotals([{ amount: 150, gstIncluded: true }], 0.09, false).total, 150);
eq('platinum costs $200 in total', helloCartTotals([{ amount: 200, gstIncluded: true }], 0.09, false).total, 200);
eq('gst-included cart is unchanged', helloCartTotals([{ amount: 465 }, { amount: 40, gstIncluded: true }], 0.09, true).total, 505);
eq('43.60 for basic is flagged', membershipPriceFlag(43.6, 40), 'over');
eq('40 for basic is fine', membershipPriceFlag(40, 40), null);
eq('Morley keeps the amount staff entered', membershipPriceFlag(10, null), null);
eq('zero is waived', membershipPriceFlag(0, null), 'waived');
console.log('membership tests passed');

const basic = { membership_tier: 'basic', membership_year: 2027 };
for (const price of [40, 100, 150, 200]) {
  eq(`staff membership ${price} alone`, staffInvoiceTotals([{ amount: price, productMetadata: basic }], .09, false, 'Singapore').total, price);
  eq(`staff membership ${price} with class`, staffInvoiceTotals([{ amount: 100 }, { amount: price, productMetadata: basic }], .09, false, 'Singapore').total, 109 + price);
}
eq('staff Silver with $160 class', staffInvoiceTotals([{ amount: 160 }, { amount: 100, productMetadata: basic }], .09, false, 'Singapore').total, 274.4);
eq('staff prorated Basic', staffInvoiceTotals([{ amount: 30, productMetadata: basic }], .09, false, 'Singapore').total, 30);
eq('class discount does not discount membership', staffInvoiceTotals([{ amount: 100 }, { amount: -20 }, { amount: 40, productMetadata: basic }], .09, false, 'Singapore').total, 127.2);
eq('nonmembership override preserved', staffInvoiceTotals([{ amount: 100 }, { amount: 40, productMetadata: basic }], .09, true, 'Singapore').total, 140);
eq('Morley not treated as SG membership', sgMembershipIncluded(basic, 'Australia'), false);
eq('ordinary product still exclusive', staffInvoiceTotals([{ amount: 40 }], .09, false, 'Singapore').total, 43.6);
eq('wrong membership year not forced', sgMembershipIncluded({ ...basic, membership_year: 2026 }, 'Singapore'), false);
console.log('staff membership GST tests passed');

const membershipOptions = [{ tier: 'basic' as const, price: 40, product_id: 'membership-basic' }];
eq('no membership state hides the button', membershipPaymentAction().kind, 'hidden');
eq('paid membership hides the button', membershipPaymentAction({ eligible: false, needs_payment: true, paid: true, options: membershipOptions }).kind, 'hidden');
eq('exempt student hides the button', membershipPaymentAction({ eligible: false, needs_payment: true, exempt: true, options: membershipOptions }).kind, 'hidden');
eq('prompt eligibility alone does not show the button', membershipPaymentAction({ eligible: true, needs_payment: false, options: membershipOptions }).kind, 'hidden');
eq('new membership offers tier choices', membershipPaymentAction({ eligible: true, needs_payment: true, options: membershipOptions }).kind, 'choose');
eq('unpaid membership reopens its invoice', JSON.stringify(membershipPaymentAction({ eligible: false, needs_payment: true, open_invoice_id: 'invoice-1' })), JSON.stringify({ kind: 'open', invoiceId: 'invoice-1' }));
eq('missing tiers do not open an empty choice', membershipPaymentAction({ eligible: true, needs_payment: true, options: [] }).kind, 'hidden');
console.log('membership payment action tests passed');
