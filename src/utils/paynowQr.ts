/**
 * Builds the text inside a PayNow QR (EMV merchant-presented format used by SGQR).
 * Each field is a 2-digit ID, a 2-digit length and the value; the last field is a checksum.
 */
export interface PaynowQrInput {
  uen: string;
  /** Registered account name shown to the payer, cut to 25 characters. */
  name?: string | null | undefined;
  /** Amount fixed in the banking app by default. Leave out for an open-amount QR. */
  amount?: number | null | undefined;
  /** Explicit compatibility option for open/editable QR codes; payment QR codes default to locked. */
  editable?: boolean;
  /** Payment ID shown as the reference, up to 25 characters. */
  reference?: string | null | undefined;
  /** When the QR stops being valid, written in Singapore time. */
  expiresAt?: Date | null | undefined;
}

/** On-screen QR codes last this long. */
export const PAYNOW_QR_MINUTES = 10;

const field = (id: string, value: string): string => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE, as four uppercase hex digits. */
export const crc16 = (text: string): string => {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i += 1) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

/** YYYYMMDDHHMMSS in Singapore time (UTC+8 all year). */
export const singaporeStamp = (d: Date): string =>
  new Date(d.getTime() + 8 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14);

const plain = (s: string): string => s.replace(/[^\x20-\x7e]/g, '').trim();

export const buildPaynowPayload = ({ uen, name, amount, reference, expiresAt, editable = false }: PaynowQrInput): string => {
  const id = uen.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z0-9]{9,16}$/.test(id)) throw new Error('PayNow UEN is not valid');
  const hasAmount = amount != null;
  if (hasAmount && !(Number.isFinite(amount) && amount > 0 && amount < 1_000_000)) throw new Error('PayNow amount is not valid');
  const ref = plain(reference || '');
  if (ref.length > 25) throw new Error('PayNow reference is too long');

  const account = field('00', 'SG.PAYNOW')
    + field('01', '2') // 2 = UEN
    + field('02', id)
    + field('03', !hasAmount || editable ? '1' : '0') // 0 fixes the supplied amount
    + (expiresAt ? field('04', singaporeStamp(expiresAt)) : '');

  const body = field('00', '01')
    + field('01', hasAmount ? '12' : '11')
    + field('26', account)
    + field('52', '0000')
    + field('53', '702')
    + (hasAmount ? field('54', amount.toFixed(2)) : '')
    + field('58', 'SG')
    + field('59', plain(name || '').slice(0, 25).trim() || 'NA')
    + field('60', 'SINGAPORE')
    + (ref ? field('62', field('01', ref)) : '')
    + '6304';
  return body + crc16(body);
};

/** Time left as MM:SS, never below 00:00. */
export const countdownLabel = (msLeft: number): string => {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
