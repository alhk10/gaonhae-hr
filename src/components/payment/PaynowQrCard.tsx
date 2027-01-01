import React, { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { Copy, Download, Loader2, QrCode, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { reservePaymentReference } from '@/services/paynowService';
import { buildPaynowPayload, countdownLabel, PAYNOW_QR_MINUTES } from '@/utils/paynowQr';

export interface PaynowCheckout {
  /** Exact amount to pay now. */
  amount: number;
  branchId: string | null | undefined;
  /** The checkout's own reference; the payment ID is reserved against it. */
  clientRef: string;
  /** Re-reads the amount due before a new QR is made. */
  onRefresh?: (() => unknown) | undefined;
}

interface Props extends PaynowCheckout {
  /** Shown when this branch has no PayNow UEN, or the ID cannot be reserved. */
  fallback: React.ReactNode;
}

const newExpiry = () => Date.now() + PAYNOW_QR_MINUTES * 60_000;

/** PayNow QR for one payment: amount and payment ID filled in, valid for 10 minutes. */
const PaynowQrCard: React.FC<Props> = ({ amount, branchId, clientRef, onRefresh, fallback }) => {
  const cents = Math.round(amount * 100);
  const { data: ref, isPending, isError } = useQuery({
    queryKey: ['paynow-reference', clientRef, branchId],
    queryFn: () => reservePaymentReference(clientRef, branchId as string),
    enabled: !!branchId && cents > 0,
    staleTime: Infinity,
    retry: 2,
  });

  const [expiresAt, setExpiresAt] = useState(newExpiry);
  const [now, setNow] = useState(() => Date.now());
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const expired = now >= expiresAt;

  const restart = useCallback(() => { setNow(Date.now()); setExpiresAt(newExpiry()); }, []);
  // A different amount or payment ID is a new QR, so it gets its own 10 minutes.
  useEffect(() => { restart(); }, [cents, ref?.reference, ref?.uen, restart]);

  // The clock decides, not the number of ticks, so time spent in the banking app counts.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, []);

  useEffect(() => {
    if (!ref || cents <= 0) return undefined;
    let live = true;
    (async () => {
      const payload = buildPaynowPayload({ uen: ref.uen, name: ref.name, amount: cents / 100, reference: ref.reference, expiresAt: new Date(expiresAt) });
      const url = await QRCode.toDataURL(payload, { width: 600, margin: 2, errorCorrectionLevel: 'M' });
      if (live) { setImage(url); setFailed(false); }
    })().catch((e) => { console.error('PayNow QR failed', e); if (live) setFailed(true); });
    return () => { live = false; };
  }, [ref, cents, expiresAt]);

  if (!branchId || cents <= 0 || isError || failed || (!isPending && !ref)) return <>{fallback}{cents > 0 && <p className="text-xs text-destructive text-center">This fallback QR cannot lock payment details. Enter exactly S${(cents / 100).toFixed(2)}{ref ? ` and reference ${ref.reference}` : ''}.</p>}</>;

  const refresh = async () => {
    setRefreshing(true);
    try { await onRefresh?.(); restart(); }
    catch { toast.error('Could not check the amount due. Please try again.'); }
    finally { setRefreshing(false); }
  };

  const download = () => {
    if (!image || !ref || Date.now() >= expiresAt) return;
    const link = document.createElement('a');
    link.href = image;
    link.download = `PayNow-${ref.reference}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('QR code downloaded');
  };

  const copy = async (label: string, value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(`${label} copied`); }
    catch { toast.error(`Could not copy. ${label}: ${value}`); }
  };

  const rows: Array<[label: string, shown: string, copied: string]> = ref ? [
    ['UEN', ref.uen, ref.uen],
    ['Amount', `S$${(cents / 100).toFixed(2)}`, (cents / 100).toFixed(2)],
    ['Payment ID', ref.reference, ref.reference],
  ] : [];

  return (
    <Card className="bg-purple-50 border-purple-200">
      <CardContent className="p-4 flex flex-col items-center gap-3">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-purple-600" />
          <p className="font-medium text-purple-900">Scan to Pay via PayNow</p>
        </div>
        <div className="relative w-full max-w-[250px] aspect-square border rounded bg-white overflow-hidden flex items-center justify-center">
          {image && ref ? (
            <img src={image} alt={`PayNow QR for ${ref.reference}`} className={`w-full h-full object-contain ${expired ? 'opacity-5' : ''}`} />
          ) : <Loader2 className="h-6 w-6 animate-spin text-purple-600" aria-label="Preparing QR code" />}
          {expired && ref && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/90 p-4 text-center">
              <p className="text-lg font-bold text-destructive">QR expired</p>
              <Button type="button" onClick={refresh} disabled={refreshing}>
                <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />Get new QR
              </Button>
            </div>
          )}
        </div>
        {image && ref && !expired && (
          <p className="text-base font-bold text-destructive tabular-nums" role="timer" aria-live="off">
            QR expires in {countdownLabel(expiresAt - now)}
          </p>
        )}
        <p className="sr-only" role="status">{expired && ref ? 'The PayNow QR has expired. Get a new QR to pay.' : ''}</p>
        {expired && ref && <p className="text-xs text-purple-900 text-center">Already paid? Upload your screenshot below. You do not need a new QR.</p>}
        {ref && (
          <dl className="w-full max-w-[280px] text-xs sm:text-sm text-purple-900 space-y-1">
            {rows.map(([label, shown, copied]) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <dt className="text-purple-700 shrink-0">{label}</dt>
                <dd className="flex items-center gap-1 min-w-0">
                  <span className="font-medium tabular-nums whitespace-nowrap">{shown}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-7 sm:w-8 shrink-0 text-purple-700" disabled={expired}
                    aria-label={`Copy ${label}`} onClick={() => void copy(label, copied)}><Copy className="h-3.5 w-3.5" /></Button>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {ref && <p className="text-xs text-purple-900 text-center">Amount is fixed. Pay exactly S${(cents / 100).toFixed(2)}. Do not change the payment ID.</p>}
        <Button type="button" variant="outline" size="sm" onClick={download} disabled={!image || expired}>
          <Download className="h-4 w-4 mr-2" />Download QR
        </Button>
        <p className="text-xs text-purple-700 text-center">Paying on this phone? Download the QR, then open it in your banking app. Keep the payment ID as the reference.</p>
      </CardContent>
    </Card>
  );
};

export default PaynowQrCard;
