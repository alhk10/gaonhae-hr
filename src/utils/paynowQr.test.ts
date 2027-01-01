import { describe, expect, it } from 'vitest';
import { buildPaynowPayload, countdownLabel, crc16, singaporeStamp } from './paynowQr';

/** Reads id/length/value fields back out of a payload. */
const parse = (s: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (let i = 0; i < s.length;) {
    const len = Number(s.slice(i + 2, i + 4));
    out[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
};

describe('PayNow QR', () => {
  it('reproduces the QR ANEXT issued for this UEN, checksum included', () => {
    expect(buildPaynowPayload({ uen: 'T18LL1687K', editable: true })).toBe(
      '00020101021126370009SG.PAYNOW010120210T18LL1687K030115204000053037025802SG5902NA6009SINGAPORE6304E311');
  });

  it('fills the amount and payment ID, and locks the amount by default', () => {
    const payload = buildPaynowPayload({ uen: 'T18LL1687K', name: 'GAONHAE TAEKWONDO LLP', amount: 580, reference: 'PAY-202701-0029', expiresAt: new Date('2027-01-01T15:10:05Z') });
    const f = parse(payload);
    const account = parse(f['26']!);
    expect(f['54']).toBe('580.00');
    expect(f['53']).toBe('702');
    expect(f['59']).toBe('GAONHAE TAEKWONDO LLP');
    expect(parse(f['62']!)['01']).toBe('PAY-202701-0029');
    expect(account).toMatchObject({ '00': 'SG.PAYNOW', '01': '2', '02': 'T18LL1687K', '03': '0', '04': '20270101231005' });
    expect(f['63']).toBe(crc16(payload.slice(0, -4)));
  });

  it('locks PDF amounts without an expiry and preserves the payment ID', () => {
    const f = parse(buildPaynowPayload({ uen: 'T18LL1687K', amount: 42.65, reference: 'PAY-202701-0031' }));
    expect(parse(f['26']!)['03']).toBe('0');
    expect(parse(f['26']!)['04']).toBeUndefined();
    expect(f['54']).toBe('42.65');
    expect(parse(f['62']!)['01']).toBe('PAY-202701-0031');
  });

  it('keeps cents exact and refuses amounts that cannot be paid', () => {
    expect(parse(buildPaynowPayload({ uen: 'T18LL1687K', amount: 625.85 }))['54']).toBe('625.85');
    expect(() => buildPaynowPayload({ uen: 'T18LL1687K', amount: 0 })).toThrow();
    expect(() => buildPaynowPayload({ uen: 'T18LL1687K', amount: Number.NaN })).toThrow();
    expect(() => buildPaynowPayload({ uen: 'BAD', amount: 5 })).toThrow();
  });

  it('writes the expiry in Singapore time across midnight', () => {
    expect(singaporeStamp(new Date('2026-12-31T16:05:00Z'))).toBe('20270101000500');
  });

  it('counts down to 00:00 and never below', () => {
    expect(countdownLabel(600_000)).toBe('10:00');
    expect(countdownLabel(599_000)).toBe('09:59');
    expect(countdownLabel(1_000)).toBe('00:01');
    expect(countdownLabel(0)).toBe('00:00');
    expect(countdownLabel(-5_000)).toBe('00:00');
  });
});
