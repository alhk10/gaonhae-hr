import { describe, expect, it } from 'vitest';
import { earlyEligible, earlyPaymentDiscountFor } from './schoolFeePlan';
import { splitTermDiscounts } from './splitClassTerm';

describe('one-time 2027 Term 1 early payment extension', () => {
  it.each(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'])('includes %s for both discounts', date => {
    const now = new Date(`${date}T23:59:59+08:00`);
    expect(earlyPaymentDiscountFor('2027-01-02', 12, 12, now, 'Balmoral')).toBe(20);
    expect(earlyPaymentDiscountFor('2027-01-02', 12, 12, now, 'Yishun')).toBe(15);
    expect(earlyEligible(12, 12, '2027-01-02', now)).toBe(true);
  });
  it('ends exactly at Singapore midnight on 5 January', () => {
    expect(earlyPaymentDiscountFor('2027-01-02', 12, 12, new Date('2027-01-04T15:59:59Z'))).toBe(20);
    expect(earlyPaymentDiscountFor('2027-01-02', 12, 12, new Date('2027-01-04T16:00:00Z'))).toBe(0);
    expect(earlyEligible(12, 12, '2027-01-02', new Date('2027-01-04T16:00:00Z'))).toBe(false);
  });
  it('does not extend other terms or shorten a later term start', () => {
    expect(earlyPaymentDiscountFor('2026-12-31', 12, 12, new Date('2027-01-03T12:00:00+08:00'))).toBe(0);
    expect(earlyPaymentDiscountFor('2027-04-03', 12, 12, new Date('2027-04-04T12:00:00+08:00'))).toBe(0);
    expect(earlyPaymentDiscountFor('2027-01-05', 12, 12, new Date('2027-01-05T12:00:00+08:00'))).toBe(10);
  });
  it('requires a full supported term', () => {
    const now = new Date('2027-01-04T12:00:00+08:00');
    expect(earlyPaymentDiscountFor('2027-01-02', 4, 12, now)).toBe(0);
    expect(earlyPaymentDiscountFor('2027-01-02', 11, 12, now)).toBe(0);
    expect(earlyPaymentDiscountFor('2027-01-02', 8, 8, now)).toBe(0);
    expect(earlyPaymentDiscountFor('2027-01-02', 10, 10, now)).toBe(20);
  });
  it('allocates the full-term discount once across two staff class lines', () => {
    const lines = [{ id: 'weekday', weeks: 10 }, { id: 'weekend', weeks: 2 }];
    const result = splitTermDiscounts(lines, { termWeeks: 12, termStartDate: '2027-01-02', now: new Date('2027-01-04T12:00:00+08:00'), siblingAmount: 20, branch: 'Balmoral' });
    expect(result['weekday']).toEqual({ early: 20, sibling: 20 });
    expect(result['weekend']).toEqual({ early: 0, sibling: 0 });
  });
});