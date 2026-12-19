import { describe, expect, it } from 'vitest';
import {
  approvalRefundChoice,
  invoiceRefundChoiceBoolean,
  invoiceRefundChoiceIsOverride,
  invoiceRefundChoiceLabel,
  normalizeInvoiceRefundChoice,
} from './invoiceRefundChoice';

describe('invoice refund choices', () => {
  it('uses the staff wording for credit and no-refund requests', () => {
    expect(invoiceRefundChoiceLabel('credit')).toBe('Refund as student credits');
    expect(invoiceRefundChoiceLabel('none')).toBe('Cancel & no refund');
    expect(invoiceRefundChoiceLabel(null)).toBe('Not recorded');
  });

  it('keeps the legacy credit default only when no staff choice was recorded', () => {
    expect(approvalRefundChoice(null)).toBe('credit');
    expect(approvalRefundChoice('none')).toBe('none');
    expect(approvalRefundChoice('credit')).toBe('credit');
  });

  it('detects only a genuine superadmin override', () => {
    expect(invoiceRefundChoiceIsOverride('credit', 'none')).toBe(true);
    expect(invoiceRefundChoiceIsOverride('none', 'none')).toBe(false);
    expect(invoiceRefundChoiceIsOverride(null, 'none')).toBe(false);
  });

  it('maps choices to the existing database boolean without accepting unknown values', () => {
    expect(invoiceRefundChoiceBoolean('credit')).toBe(true);
    expect(invoiceRefundChoiceBoolean('none')).toBe(false);
    expect(normalizeInvoiceRefundChoice('unexpected')).toBeNull();
  });
});
