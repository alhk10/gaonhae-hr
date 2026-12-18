/**
 * Shared competition registration form.
 * Used by the standalone /comps page (no prefill) and embedded in the /hello
 * chat (prefilled with the recognized student's details, branch locked).
 */
import { competitionCoachingQuote, competitionCoachingChoices } from '@/utils/competitionCoaching';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Download, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from 'sonner';
import { getBeltLevelsForCountry } from '@/constants/beltLevels';
import PaymentInfoDisplay from '@/components/payment/PaymentInfoDisplay';
import ProofOfPaymentUpload from '@/components/payment/ProofOfPaymentUpload';
import { getHelloStudentPhoto, getHelloStudentCertificate, saveHelloStudentPhoto, saveHelloStudentCertificate } from '@/services/helloStudentPhotoService';
import { newClientRef } from '@/utils/publicPaymentValidation';
import SignaturePad from '@/components/common/SignaturePad';
import {
  getPublicBranches,
  getPublicPaymentOptions,
} from '@/services/gradingPaymentSubmissionService';
import { isPastDeadline } from '@/utils/competitionDeadline';
import {
  getPublicCompetitionEvents,
  submitCompetitionPayment,
  applyHelloCreditToCompetition,
  getPublicCompetitionExtraLinePresets,
  TSHIRT_SIZES,
  type CompetitionEvent,
} from '@/services/competitionPaymentSubmissionService';
import { isBlockedEmail, BLOCKED_EMAIL_MESSAGE } from '@/utils/blockedEmails';
import { usePaymentProofScan, recordProofScan } from '@/hooks/usePaymentProofScan';
import PaymentProofScanNotice from '@/components/public/PaymentProofScanNotice';
import DuplicateSubmissionPrompt from '@/components/public/DuplicateSubmissionPrompt';
import {
  checkPublicSubmissionDuplicate,
  updatePublicSubmission,
  submitSubmissionEditRequest,
  type DuplicateSubmissionHit,
} from '@/services/publicDuplicateSubmissionService';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const POOM_BELTS = new Set(['1st Poom', '2nd Poom', '3rd Poom', '4th Poom']);
const DAN_BELTS = new Set(['1st Dan', '2nd Dan', '3rd Dan', '4th Dan', '5th Dan']);
const FOUNDATION_ALL = new Set(['Foundation', 'Foundation 1', 'Foundation 2', 'Foundation 3']);

const calcAge = (dob: Date, ref: Date = new Date()): number => {
  let age = ref.getFullYear() - dob.getFullYear();
  const m = ref.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < dob.getDate())) age--;
  return age;
};

const filterBeltsByAge = (belts: string[], age: number | null): string[] => {
  if (age === null) return belts;
  return belts.filter((b) => {
    if (FOUNDATION_ALL.has(b)) return age <= 5;
    if (POOM_BELTS.has(b)) return age < 15;
    if (DAN_BELTS.has(b)) return age >= 15;
    return true;
  });
};

const isPoomOrDan = (belt: string) => POOM_BELTS.has(belt) || DAN_BELTS.has(belt);

const DobPicker: React.FC<{ value: Date | undefined; onChange: (d: Date | undefined) => void }> = ({ value, onChange }) => {
  const currentYear = new Date().getFullYear();
  const [day, setDay] = useState<string>(value ? String(value.getDate()) : '');
  const [month, setMonth] = useState<string>(value ? String(value.getMonth()) : '');
  const [year, setYear] = useState<string>(value ? String(value.getFullYear()) : '');

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = currentYear; y >= 1950; y--) arr.push(y);
    return arr;
  }, [currentYear]);

  const daysInMonth = useMemo(() => {
    const m = month === '' ? 0 : parseInt(month);
    const y = year === '' ? 2000 : parseInt(year);
    return new Date(y, m + 1, 0).getDate();
  }, [month, year]);

  const commit = (d: string, m: string, y: string) => {
    if (d && m !== '' && y) {
      const dayNum = Math.min(parseInt(d), new Date(parseInt(y), parseInt(m) + 1, 0).getDate());
      onChange(new Date(parseInt(y), parseInt(m), dayNum));
    } else {
      onChange(undefined);
    }
  };

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-3 gap-2">
        <Select value={day} onValueChange={(v) => { setDay(v); commit(v, month, year); }}>
          <SelectTrigger><SelectValue placeholder="Day" /></SelectTrigger>
          <SelectContent>
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => (
              <SelectItem key={d} value={String(d)}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={month} onValueChange={(v) => { setMonth(v); commit(day, v, year); }}>
          <SelectTrigger><SelectValue placeholder="Month" /></SelectTrigger>
          <SelectContent>
            {MONTHS.map((name, i) => (
              <SelectItem key={i} value={String(i)}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={year} onValueChange={(v) => { setYear(v); commit(day, month, v); }}>
          <SelectTrigger><SelectValue placeholder="Year" /></SelectTrigger>
          <SelectContent>
            {years.map(y => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {value && (
        <p className="text-[11px] text-muted-foreground">
          You selected: {String(value.getDate()).padStart(2, '0')}/{String(value.getMonth() + 1).padStart(2, '0')}/{value.getFullYear()}
        </p>
      )}
    </div>
  );
};

const gstRateForCountry = (country?: string | null): number => {
  const c = (country || '').toLowerCase();
  if (c === 'singapore' || c === 'sg') return 0.09;
  if (c === 'australia' || c === 'au') return 0.10;
  return 0;
};

export interface CompetitionPrefill {
  firstName?: string;
  lastName?: string;
  email?: string;
  branchId?: string;
  /** yyyy-MM-dd */
  dob?: string | null;
  belt?: string | null;
  gender?: string | null;
}

interface CompetitionRegistrationFormProps {
  prefill?: CompetitionPrefill;
  /** Lock the branch selector to the prefilled branch. */
  lockBranch?: boolean;
  /** Embedded inside another flow (e.g. /hello chat): no page shell. */
  embedded?: boolean;
  /** When provided, called with the reference number instead of showing the built-in success screen. */
  onSuccess?: (referenceNumber: string) => void;
  /** /hello only: recognised student's credit, applied before payment. */
  creditContext?: { sessionId: string; studentId: string; availableCredit: number } | null;
  savedPhoto?: { sessionId: string; studentId: string; previewUrl: string } | null;
  savedCertificate?: { sessionId: string; studentId: string; previewUrl: string } | null;
}

const parseDob = (iso?: string | null): Date | undefined => {
  if (!iso) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  return new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
};

const CompetitionRegistrationForm: React.FC<CompetitionRegistrationFormProps> = ({
  prefill,
  lockBranch = false,
  embedded = false,
  onSuccess,
  creditContext = null,
  savedPhoto = null,
  savedCertificate = null,
}) => {
  const [eventId, setEventId] = useState<string>('');
  const [firstName, setFirstName] = useState(prefill?.firstName || '');
  const [lastName, setLastName] = useState(prefill?.lastName || '');
  const [email, setEmail] = useState(prefill?.email || '');
  const [branchId, setBranchId] = useState<string>(prefill?.branchId || '');
  const [dob, setDob] = useState<Date | undefined>(() => parseDob(prefill?.dob));
  const [currentBelt, setCurrentBelt] = useState<string>(prefill?.belt || '');
  const [gender, setGender] = useState<string>(prefill?.gender || '');
  const [selectedExtras, setSelectedExtras] = useState<number[]>([]);
  const [tshirtSize, setTshirtSize] = useState<string>('');
  const [extraWeights, setExtraWeights] = useState<Record<number, string>>({});
  const [coachingSelected, setCoachingSelected] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<'paynow' | 'bank_transfer'>('paynow');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const proofScan = usePaymentProofScan();
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [saveCertificate, setSaveCertificate] = useState(true);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [indemnityClauseAccepted, setIndemnityClauseAccepted] = useState(false);
  const [indemnityFormFile, setIndemnityFormFile] = useState<File | null>(null);
  const [passportFile, setPassportFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [savePhoto, setSavePhoto] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ ref: string } | null>(null);
  // One client ref per loaded form so retries stay idempotent server-side.
  const clientRef = useRef(newClientRef());

  const { data: branches = [] } = useQuery({
    queryKey: ['public-branches'],
    queryFn: getPublicBranches,
    staleTime: 5 * 60 * 1000,
  });

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['public-competition-events'],
    queryFn: getPublicCompetitionEvents,
    staleTime: 60 * 1000,
  });

  const { data: extraPresets = [] } = useQuery({
    queryKey: ['public-competition-extra-line-presets'],
    queryFn: getPublicCompetitionExtraLinePresets,
    staleTime: 5 * 60 * 1000,
  });

  const weightRequiredLabels = useMemo(
    () => new Set(extraPresets.filter(p => p.requires_weight).map(p => p.name)),
    [extraPresets],
  );

  const activeEvents = useMemo(() => events.filter(e => e.is_active && !isPastDeadline(e.registration_deadline)), [events]);
  const selectedEvent: CompetitionEvent | undefined = useMemo(
    () => activeEvents.find(e => e.id === eventId),
    [activeEvents, eventId],
  );

  // Auto-select if only one event
  useEffect(() => {
    if (!eventId && activeEvents.length === 1) setEventId(activeEvents[0].id);
  }, [activeEvents, eventId]);

  // When selected event changes, reset extras: required ones pre-selected; coaching reflects required flag
  useEffect(() => {
    if (!selectedEvent) return;
    const requiredIdx = selectedEvent.extra_lines
      .map((l, i) => (l.required ? i : -1))
      .filter(i => i >= 0);
    setSelectedExtras(requiredIdx);
    setExtraWeights({});
    setCoachingSelected(selectedEvent.coaching_required !== false);
  }, [selectedEvent?.id]);

  const extraRequiresWeight = (idx: number): boolean => {
    if (!selectedEvent) return false;
    const label = selectedEvent.extra_lines[idx]?.label || '';
    return weightRequiredLabels.has(label);
  };

  const missingWeights = useMemo(() => {
    return selectedExtras.some(idx => {
      if (!extraRequiresWeight(idx)) return false;
      const v = parseFloat(extraWeights[idx] || '');
      return !Number.isFinite(v) || v <= 0;
    });
  }, [selectedExtras, extraWeights, selectedEvent, weightRequiredLabels]);

  const selectedBranch = useMemo(
    () => branches.find(b => b.id === branchId),
    [branches, branchId],
  );

  const age = useMemo(() => (dob ? calcAge(dob) : null), [dob]);
  const beltOptions = useMemo(
    () => filterBeltsByAge(getBeltLevelsForCountry(selectedBranch?.country), age),
    [selectedBranch?.country, age],
  );

  const certificateRequired = currentBelt && isPoomOrDan(currentBelt);
  const signatureRequired = !!(selectedEvent?.indemnity_clause && selectedEvent.indemnity_clause.trim().length > 0);

  const { data: options } = useQuery({
    queryKey: ['public-payment-options', branchId, currentBelt],
    queryFn: () => getPublicPaymentOptions(branchId, currentBelt || 'Foundation 1'),
    enabled: !!branchId,
  });

  const toggleExtra = (idx: number, checked: boolean) => {
    setSelectedExtras(prev =>
      checked ? Array.from(new Set([...prev, idx])) : prev.filter(x => x !== idx),
    );
  };

  const gstRate = gstRateForCountry(selectedBranch?.country);
  const gstInclusive = selectedEvent?.gst_inclusive === true;
  const categoryCoaching = selectedEvent?.coaching_pricing_mode === 'highest_category';
  const feeQuote = selectedEvent ? competitionCoachingQuote(selectedEvent, selectedExtras, coachingSelected, gstRate) : null;
  const coachingAmount = feeQuote?.coachingBase || 0;
  const coachingIncluded = feeQuote?.coachingIncluded === true;
  const netSubtotal = feeQuote?.subtotal || 0;
  const gstAmount = feeQuote?.gstAmount || 0;
  const totalAmount = feeQuote?.totalAmount || 0;
  const withGst = (v: number) => gstInclusive ? Number(v.toFixed(2)) : Number((v * (1 + gstRate)).toFixed(2));
  const credit = creditContext ? Math.max(0, Number(creditContext.availableCredit) || 0) : 0;
  const creditToUse = Math.max(0, Math.min(credit, totalAmount));
  const creditRemaining = Math.max(0, credit - creditToUse);
  const amountDue = Math.max(0, Number((totalAmount - creditToUse).toFixed(2)));
  const fullyCoveredByCredit = creditToUse > 0 && amountDue < 0.01;

  const canSubmit =
    !!selectedEvent &&
    !!firstName.trim() &&
    !!lastName.trim() &&
    !!email.trim() && !isBlockedEmail(email) &&
    !!branchId &&
    !!dob &&
    !!currentBelt &&
    !!gender &&
    (fullyCoveredByCredit || !!proofFile) &&
    (!certificateRequired || !!certificateFile || !!savedCertificate) &&
    (!signatureRequired || (!!signatureDataUrl && indemnityClauseAccepted)) &&
    (!selectedEvent.require_indemnity_form || !!indemnityFormFile) &&
    (!selectedEvent.require_passport || !!passportFile) &&
    (!selectedEvent.require_photo || !!photoFile || !!savedPhoto) &&
    (!categoryCoaching || feeQuote?.hasCategory === true) &&
    !missingWeights &&
    !submitting;

  const [dupHit, setDupHit] = useState<DuplicateSubmissionHit | null>(null);
  const [dupBusy, setDupBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedEvent || !dob) return;
    if (selectedEvent.require_one_option && selectedExtras.length === 0) {
      toast.error('Please select at least one option.');
      return;
    }
    if (selectedEvent.tshirt_size_enabled && !tshirtSize) {
      toast.error('Please select a T-shirt size.');
      return;
    }
    const hit = await checkPublicSubmissionDuplicate({
      source: 'competition',
      branchId: branchId,
      email: email.trim(),
      firstName: firstName,
      lastName: lastName,
      amount: Number((totalAmount).toFixed(2)),
    });
    if (hit) { setDupHit(hit); return; }
    await doSubmit();
  };

  const handleUpdateExisting = async () => {
    if (!dupHit) return;
    setDupBusy(true);
    try {
      await updatePublicSubmission({
        source: 'competition',
        recordId: dupHit.record_id,
        branchId,
        amount: Number((totalAmount).toFixed(2)),
        proofFile,
        email: email.trim(),
      });
      toast.success('Your earlier submission was updated');
      setDupHit(null);
      finishSuccess(dupHit.reference_number || '');
    } catch (err: any) {
      toast.error(err?.message || 'Could not update your earlier submission');
    } finally {
      setDupBusy(false);
    }
  };

  const handleRequestCorrection = async () => {
    if (!dupHit) return;
    setDupBusy(true);
    try {
      await submitSubmissionEditRequest({
        source: 'competition',
        recordId: dupHit.record_id,
        studentName: `${firstName} ${lastName}`.trim(),
        referenceNumber: dupHit.reference_number,
        amount: dupHit.amount,
        proposedChanges: { amount: Number((totalAmount).toFixed(2)), email: email.trim() },
        reason: 'Parent re-submitted the form with different details',
      });
      toast.success('Correction request sent to our staff');
      setDupHit(null);
    } catch (err: any) {
      toast.error(err?.message || 'Could not send the correction request');
    } finally {
      setDupBusy(false);
    }
  };

  const finishSuccess = (ref: string) => {
    if (onSuccess) {
      onSuccess(ref);
    } else {
      setSuccess({ ref });
    }
  };

  const doSubmit = async () => {
    if (!canSubmit || !selectedEvent || !dob || (!proofFile && !fullyCoveredByCredit)) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const isoDob = `${dob.getFullYear()}-${String(dob.getMonth() + 1).padStart(2, '0')}-${String(dob.getDate()).padStart(2, '0')}`;
      const extras = selectedExtras
        .map(idx => ({ line: selectedEvent.extra_lines[idx], idx }))
        .filter(({ line }) => !!line)
        .map(({ line, idx }) => {
          const w = parseFloat(extraWeights[idx] || '');
          return {
            key: line.key,
            label: line.label,
            amount: withGst(Number(line.amount || 0)),
            kind: ((line as any).kind === 'other' ? 'other' : 'category') as 'category' | 'other',
            ...(extraRequiresWeight(idx) && Number.isFinite(w) ? { weight_kg: w } : {}),
          };
        });

      let participantPhoto = selectedEvent.require_photo ? photoFile : null;
      if (selectedEvent.require_photo && !participantPhoto && savedPhoto) {
        const freshUrl = await getHelloStudentPhoto(savedPhoto.sessionId, savedPhoto.studentId);
        if (!freshUrl) throw new Error('Saved photo unavailable. Please upload a new participant photo.');
        const response = await fetch(freshUrl);
        if (!response.ok) throw new Error('Saved photo unavailable. Please upload a new participant photo.');
        const blob = await response.blob();
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || !blob.size || blob.size > 5 * 1024 * 1024) throw new Error('Saved photo invalid. Please upload a new participant photo.');
        participantPhoto = new File([blob], 'participant-photo.jpg', { type: blob.type });
      }
      let submissionCertificate = certificateRequired ? certificateFile : null;
      if (certificateRequired && !submissionCertificate && savedCertificate) {
        const freshUrl = await getHelloStudentCertificate(savedCertificate.sessionId, savedCertificate.studentId);
        if (!freshUrl) throw new Error('Saved certificate unavailable. Please upload a new certificate.');
        const response = await fetch(freshUrl);
        if (!response.ok) throw new Error('Saved certificate unavailable. Please upload a new certificate.');
        const blob = await response.blob();
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || !blob.size || blob.size > 5 * 1024 * 1024) throw new Error('Saved certificate invalid. Please upload a new certificate.');
        submissionCertificate = new File([blob], 'poom-dan-certificate.jpg', { type: blob.type });
      }
      const result = await submitCompetitionPayment({
        first_name: firstName,
        last_name: lastName,
        email,
        branch_id: branchId,
        date_of_birth: isoDob,
        current_belt: currentBelt,
        amount: totalAmount,
        amount_net: netSubtotal,
        gst_amount: gstAmount,
        payment_method: paymentMethod,
        proof_file: fullyCoveredByCredit ? null : proofFile,
        certificate_file: submissionCertificate,
        coaching_label: selectedEvent.coaching_label || selectedEvent.name,
        coaching_amount: categoryCoaching ? feeQuote!.coachingGross : (coachingIncluded ? withGst(coachingAmount) : 0),
        extra_lines: extras,
        tshirt_size: selectedEvent.tshirt_size_enabled ? tshirtSize : null,
        event_id: selectedEvent.id,
        event_name: selectedEvent.name,
        gender,
        signature_data_url: signatureRequired ? signatureDataUrl : null,
        indemnity_form_file: selectedEvent.require_indemnity_form ? indemnityFormFile : null,
        passport_file: selectedEvent.require_passport ? passportFile : null,
        photo_file: participantPhoto,
        weight_kg: null,
        client_ref: clientRef.current,
      });
      if (creditContext && creditToUse > 0) {
        await applyHelloCreditToCompetition(creditContext.sessionId, creditContext.studentId, result.id);
      }
      if (proofFile && !fullyCoveredByCredit) {
        await recordProofScan('competition', result.id, await proofScan.waitForResult());
      }
      // The submission keeps its own attachment even when the student's saved copy changes later.
      const failedSaves: string[] = [];
      if (savedPhoto && photoFile && savePhoto) {
        try { await saveHelloStudentPhoto(savedPhoto.sessionId, savedPhoto.studentId, photoFile); }
        catch { failedSaves.push('photo'); }
      }
      if (creditContext && !savedPhoto && photoFile && savePhoto) {
        try { await saveHelloStudentPhoto(creditContext.sessionId, creditContext.studentId, photoFile); }
        catch { failedSaves.push('photo'); }
      }
      const studentContext = creditContext || savedCertificate || savedPhoto;
      if (studentContext && certificateFile && saveCertificate) {
        try { await saveHelloStudentCertificate(studentContext.sessionId, studentContext.studentId, certificateFile); }
        catch { failedSaves.push('certificate'); }
      }
      if (failedSaves.length) toast.error(`Registration submitted, but ${failedSaves.join(' and ')} could not be saved for future use. Please retry from Personal Information.`);
      finishSuccess(result.reference_number);
    } catch (err: any) {
      console.error(err);
      const msg = err?.message || 'Failed to submit payment';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className={embedded ? 'py-2' : 'min-h-screen bg-muted/30 py-8 px-4'}>
        <div className="max-w-md mx-auto">
          <Card>
            <CardContent className="p-8 text-center space-y-4">
              <CheckCircle2 className="h-16 w-16 text-green-600 mx-auto" />
              <h1 className="text-2xl font-semibold">Registration Submitted</h1>
              <p className="text-muted-foreground">Your reference number is</p>
              <p className="text-2xl font-mono font-bold tracking-wider">{success.ref}</p>
              <Alert>
                <AlertDescription className="text-left text-sm">
                  Your competition registration has been recorded and payment will be
                  verified by our staff. Please keep your reference number for your records.
                </AlertDescription>
              </Alert>
              <Button
                variant="outline"
                onClick={() => {
                  setSuccess(null);
                  setFirstName(''); setLastName(''); setEmail('');
                  setBranchId(''); setDob(undefined); setCurrentBelt(''); setGender('');
                  setSelectedExtras([]); setProofFile(null); proofScan.reset(); setCertificateFile(null);
                  setSignatureDataUrl(null); setIndemnityClauseAccepted(false);
                  setIndemnityFormFile(null); setPassportFile(null); setPhotoFile(null);
                }}
                className="w-full"
              >
                Submit Another Registration
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const bankInfo = options?.bank_transfer_info;
  const qrUrl = options?.paynow_qr_url;

  const formBody = (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Registration Details</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="event">Event *</Label>
            <Select value={eventId} onValueChange={setEventId} disabled={eventsLoading}>
              <SelectTrigger id="event">
                <SelectValue placeholder={eventsLoading ? 'Loading…' : 'Select event'} />
              </SelectTrigger>
              <SelectContent>
                {activeEvents.map(ev => (
                  <SelectItem key={ev.id} value={ev.id}>{ev.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!eventsLoading && activeEvents.length === 0 && (
              <p className="text-xs text-muted-foreground">No active competition events. Please contact the academy.</p>
            )}
          </div>

          {selectedEvent && (
            <>
              {(selectedEvent.require_indemnity_form ||
                selectedEvent.require_passport ||
                selectedEvent.require_photo) && (
                <Alert className="border-primary/40 bg-primary/5">
                  <FileText className="h-4 w-4" />
                  <AlertDescription className="space-y-2">
                    <div className="text-sm font-semibold text-foreground">
                      Before you submit — documents required
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-xs text-foreground/90">
                      {selectedEvent.require_indemnity_form && (
                        <li>
                          {selectedEvent.indemnity_template_url
                            ? 'Download the Indemnity Form, print it, fill it in, sign it, and reupload below.'
                            : 'Complete and sign the indemnity form, then upload a clear photo or PDF below.'}
                        </li>
                      )}
                      {selectedEvent.require_passport && (
                        <li>Prepare a clear photo or scan of the participant&apos;s passport / NRIC.</li>
                      )}
                      {selectedEvent.require_photo && (
                        <li>Prepare a recent participant photo (head and shoulders).</li>
                      )}
                    </ol>
                    {selectedEvent.require_indemnity_form &&
                      selectedEvent.indemnity_template_url && (
                        <Button
                          type="button"
                          size="sm"
                          variant="default"
                          className="mt-1"
                          asChild
                        >
                          <a
                            href={selectedEvent.indemnity_template_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={
                              selectedEvent.indemnity_template_name ||
                              'Indemnity-Form.pdf'
                            }
                          >
                            <Download className="h-3.5 w-3.5 mr-1.5" />
                            Download Indemnity Form (PDF)
                          </a>
                        </Button>
                      )}
                    <p className="text-[11px] text-muted-foreground pt-1">
                      Accepted formats: PDF, JPG, PNG (max 5 MB each).
                    </p>
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                <div className="space-y-2">
                  <Label htmlFor="first_name">First Name *</Label>
                  <Input
                    id="first_name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value.toUpperCase())}
                    placeholder="First name"
                    maxLength={60}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Last Name *</Label>
                  <Input
                    id="last_name"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value.toUpperCase())}
                    placeholder="Last name"
                    maxLength={60}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  maxLength={255}
                />
                {isBlockedEmail(email) && (
                  <p className="text-xs text-destructive">{BLOCKED_EMAIL_MESSAGE}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="branch">Branch *</Label>
                <Select value={branchId} onValueChange={setBranchId} disabled={lockBranch}>
                  <SelectTrigger id="branch">
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Date of Birth *</Label>
                <DobPicker value={dob} onChange={setDob} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="gender">Gender *</Label>
                <Select value={gender} onValueChange={setGender}>
                  <SelectTrigger id="gender">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="belt">Current Belt *</Label>
                <Select
                  value={currentBelt}
                  onValueChange={setCurrentBelt}
                  disabled={!branchId || !dob}
                >
                  <SelectTrigger id="belt">
                    <SelectValue placeholder={!dob ? 'Select date of birth first' : 'Select current belt'} />
                  </SelectTrigger>
                  <SelectContent>
                    {beltOptions.map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedEvent.require_photo && (
                <div className="space-y-2">
                  {savedPhoto && !photoFile && <div className="flex items-center gap-3 rounded-md border p-2">
                    <img src={savedPhoto.previewUrl} alt="Saved participant photo" className="h-16 w-12 shrink-0 rounded object-cover" />
                    <span className="text-sm text-muted-foreground">Saved photo will be used</span>
                  </div>}
                  <ProofOfPaymentUpload
                    value={photoFile}
                    onChange={(file) => { setPhotoFile(file); if (file) setSavePhoto(true); }}
                    required={!savedPhoto}
                    acceptPdf={false}
                    maxSizeMB={5}
                    label={savedPhoto ? 'Replace participant photo for this registration' : 'Participant Photo'}
                  />
                  {creditContext && photoFile && <div className="flex items-center justify-between gap-3 border rounded-md p-2">
                    <Label htmlFor="save-competition-photo" className="text-sm">Save photo to personal information for future use</Label>
                    <Switch id="save-competition-photo" checked={savePhoto} onCheckedChange={setSavePhoto} />
                  </div>}
                </div>
              )}

              {certificateRequired && (
                <div className="space-y-2">
                  {savedCertificate && !certificateFile && <div className="flex items-center gap-3 rounded-md border p-2">
                    <img src={savedCertificate.previewUrl} alt="Saved Poom/Dan certificate" className="h-16 w-12 shrink-0 rounded object-cover" />
                    <span className="text-sm text-muted-foreground">Saved certificate will be used</span>
                  </div>}
                  <ProofOfPaymentUpload
                    value={certificateFile}
                    onChange={(file) => { setCertificateFile(file); if (file) setSaveCertificate(true); }}
                    required={!savedCertificate}
                    acceptPdf={false}
                    maxSizeMB={5}
                    label={savedCertificate ? 'Replace certificate for this registration' : 'Certificate Upload (Poom/Dan)'}
                  />
                  {creditContext && certificateFile && <div className="flex items-center justify-between gap-3 border rounded-md p-2">
                    <Label htmlFor="save-competition-certificate" className="text-sm">Save certificate to personal information for future use</Label>
                    <Switch id="save-competition-certificate" checked={saveCertificate} onCheckedChange={setSaveCertificate} />
                  </div>}
                  <p className="text-xs text-muted-foreground">
                    Please upload a clear photo of your Poom or Dan certificate.
                  </p>
                </div>
              )}

              {signatureRequired && (
                <div className="space-y-2">
                  <Label>Indemnity Clause *</Label>
                  <div className="border rounded-md p-3 bg-muted/30 max-h-48 overflow-y-auto whitespace-pre-wrap text-xs">
                    {selectedEvent.indemnity_clause}
                  </div>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="accept-indemnity"
                      checked={indemnityClauseAccepted}
                      onCheckedChange={(c) => setIndemnityClauseAccepted(c === true)}
                    />
                    <Label htmlFor="accept-indemnity" className="text-xs font-normal cursor-pointer">
                      I have read and agree to the indemnity clause above.
                    </Label>
                  </div>
                  <Label className="text-sm">Signature *</Label>
                  <SignaturePad value={signatureDataUrl} onChange={setSignatureDataUrl} />
                </div>
              )}

              {categoryCoaching && (
                <div className="space-y-2">
                  <Label>Coaching Fee *</Label>
                  <div className="space-y-2 rounded-md border p-3 bg-muted/40">
                    {competitionCoachingChoices(selectedEvent, selectedExtras, gstRate).map(choice => (
                      <div key={choice.amount} className="flex items-start gap-2">
                        <Checkbox id={`coaching-rate-${choice.amount}`} checked={choice.checked} disabled />
                        <Label htmlFor={`coaching-rate-${choice.amount}`} className="text-sm font-normal flex-1">
                          {selectedEvent.coaching_label || 'Coaching Fee'} — ${choice.amount.toFixed(2)}
                          <span className="block text-xs text-muted-foreground">{choice.categories.join(', ')}</span>
                        </Label>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">Automatically selected and compulsory. Only the highest coaching fee is charged.</p>
                  </div>
                </div>
              )}
              {!categoryCoaching && coachingAmount > 0 && (
                <div className="space-y-2">
                  <Label>Coaching Fee{selectedEvent.coaching_required ? ' *' : ''}</Label>
                  <div className="rounded-md border p-3 bg-muted/40">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={coachingSelected}
                        disabled={selectedEvent.coaching_required}
                        onCheckedChange={(v) =>
                          !selectedEvent.coaching_required && setCoachingSelected(v === true)
                        }
                      />
                      <Label className="text-sm font-normal flex-1">
                        {selectedEvent.coaching_label || selectedEvent.name}
                      </Label>
                      <span className="text-sm font-medium">
                        ${coachingAmount.toFixed(2)}
                      </span>
                    </div>
                    {selectedEvent.coaching_required && (
                      <p className="text-xs text-muted-foreground mt-1 ml-6">
                        {categoryCoaching ? 'Only the highest coaching fee among selected categories is charged.' : 'Required for all participants'}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedEvent.extra_lines.length > 0 && (['category', 'other'] as const).map((sectionKind) => {
                const sectionTitle = sectionKind === 'category' ? 'Categories' : 'Other';
                const items = selectedEvent.extra_lines
                  .map((line, idx) => ({ line, idx }))
                  .filter(({ line }) => ((line as any).kind || 'category') === sectionKind);
                if (items.length === 0) return null;
                return (
                  <div key={sectionKind} className="space-y-2">
                    <Label>{sectionTitle}</Label>
                    <div className="space-y-2 rounded-md border p-3">
                      {items.map(({ line, idx }) => {
                        const checked = selectedExtras.includes(idx);
                        const required = line.required === true;
                        const needsWeight = weightRequiredLabels.has(line.label);
                        const weightVal = extraWeights[idx] || '';
                        const weightInvalid = checked && needsWeight && (() => {
                          const n = parseFloat(weightVal);
                          return !Number.isFinite(n) || n <= 0;
                        })();
                        return (
                          <div key={idx} className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <Checkbox
                                id={`extra-${idx}`}
                                checked={checked}
                                disabled={required}
                                onCheckedChange={(v) => !required && toggleExtra(idx, v === true)}
                              />
                              <Label htmlFor={`extra-${idx}`} className="text-sm font-normal flex-1 cursor-pointer">
                                {line.label}
                                {categoryCoaching && sectionKind === 'category' && <span className="block text-xs text-muted-foreground">Coaching fee: ${Number(line.coaching_amount || 0).toFixed(2)} · highest fee only</span>}
                                {required && (
                                  <span className="ml-2 text-[10px] uppercase tracking-wide text-muted-foreground">Required</span>
                                )}
                              </Label>
                              <span className="text-sm">${Number(line.amount).toFixed(2)}</span>
                            </div>
                            {checked && needsWeight && (
                              <div className="ml-6 flex items-center gap-2">
                                <Label htmlFor={`extra-weight-${idx}`} className="text-xs text-muted-foreground whitespace-nowrap">
                                  Weight (kg) *
                                </Label>
                                <Input
                                  id={`extra-weight-${idx}`}
                                  type="number"
                                  inputMode="decimal"
                                  step="0.1"
                                  min="10"
                                  max="200"
                                  value={weightVal}
                                  onChange={(e) => setExtraWeights(prev => ({ ...prev, [idx]: e.target.value }))}
                                  placeholder="e.g. 62.5"
                                  className={`h-8 w-32 ${weightInvalid ? 'border-destructive' : ''}`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {categoryCoaching && <p className={`text-xs ${!feeQuote?.hasCategory ? 'text-destructive' : 'text-muted-foreground'}`}>Select at least one competition category. Only the highest coaching fee is charged.</p>}
              {selectedEvent.require_one_option && (
                <p className={`text-xs ${selectedExtras.length === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                  Please select at least one option.
                </p>
              )}

              {selectedEvent.tshirt_size_enabled && (
                <div className="space-y-1">
                  <Label className="text-sm">T-shirt size (by height) *</Label>
                  <Select value={tshirtSize} onValueChange={setTshirtSize}>
                    <SelectTrigger className="h-9"><SelectValue placeholder="Select height (cm)" /></SelectTrigger>
                    <SelectContent>
                      {TSHIRT_SIZES.map((sz) => (
                        <SelectItem key={sz} value={sz}>{sz} cm</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {totalAmount > 0 && (
                <div className="rounded-md border p-3 bg-background text-sm space-y-1">
                  {gstRate > 0 ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span>Subtotal (excl. GST)</span>
                        <span>${(totalAmount - gstAmount).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>GST ({(gstRate * 100).toFixed(0)}%)</span>
                        <span>${gstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between font-semibold border-t pt-1 mt-1">
                        <span>Total (incl. GST)</span>
                        <span>${totalAmount.toFixed(2)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between font-semibold">
                      <span>Total</span>
                      <span>${totalAmount.toFixed(2)}</span>
                    </div>
                  )}
                  {creditToUse > 0 && (
                    <>
                      <div className="flex items-center justify-between text-green-700">
                        <span>Credit applied</span>
                        <span className="tabular-nums">−${creditToUse.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between font-semibold">
                        <span>Amount to pay</span>
                        <span className="tabular-nums">${amountDue.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Credit remaining</span>
                        <span className="tabular-nums">${creditRemaining.toFixed(2)}</span>
                      </div>
                    </>
                  )}
                </div>
              )}


              {selectedEvent.require_indemnity_form && (
                <div className="space-y-1">
                  {selectedEvent.indemnity_template_url && (
                    <div className="flex justify-end">
                      <a
                        href={selectedEvent.indemnity_template_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={
                          selectedEvent.indemnity_template_name || 'Indemnity-Form.pdf'
                        }
                        className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <Download className="h-3 w-3" />
                        Download form
                      </a>
                    </div>
                  )}
                  <ProofOfPaymentUpload
                    value={indemnityFormFile}
                    onChange={setIndemnityFormFile}
                    required
                    acceptPdf
                    maxSizeMB={5}
                    label="Upload signed Indemnity Form"
                  />
                </div>
              )}

              {selectedEvent.require_passport && (
                <ProofOfPaymentUpload
                  value={passportFile}
                  onChange={setPassportFile}
                  required
                  acceptPdf
                  maxSizeMB={5}
                  label="Passport / Identification"
                />
              )}


              {fullyCoveredByCredit ? (
                <Alert>
                  <AlertDescription className="text-sm">
                    Your credit covers this in full — no payment needed.
                  </AlertDescription>
                </Alert>
              ) : (
              <>
              <div className="space-y-2">
                <Label htmlFor="payment-method">Payment Method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as 'paynow' | 'bank_transfer')}
                >
                  <SelectTrigger id="payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paynow">PayNow</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {paymentMethod === 'paynow' ? (
                <PaymentInfoDisplay paymentMethod="paynow" paynowQrUrl={qrUrl} />
              ) : bankInfo ? (
                <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm whitespace-pre-wrap">
                  {bankInfo}
                </div>
              ) : (
                <Alert>
                  <AlertDescription className="text-sm">
                    Bank transfer details are not configured for this branch.
                  </AlertDescription>
                </Alert>
              )}

              <ProofOfPaymentUpload
                value={proofFile}
                onChange={(f) => { setProofFile(f); void proofScan.scan(f, Number(amountDue || 0)); }}
                required
                acceptPdf={false}
              />
              <PaymentProofScanNotice scanning={proofScan.scanning} result={proofScan.result} expectedAmount={Number(amountDue || 0)} />
              </>
              )}

              {submitError && (
                <Alert variant="destructive">
                  <AlertDescription className="text-sm break-words">{submitError}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={!canSubmit}>
                {submitting
                  ? 'Submitting...'
                  : fullyCoveredByCredit
                    ? 'Confirm using credit'
                    : `Submit Payment${amountDue > 0 ? ` ($${amountDue.toFixed(2)})` : ''}`}
              </Button>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  );

  const duplicatePrompt = (
    <DuplicateSubmissionPrompt
      hit={dupHit}
      busy={dupBusy}
      onUpdateExisting={handleUpdateExisting}
      onSubmitAnyway={async () => { setDupHit(null); await doSubmit(); }}
      onCancel={() => setDupHit(null)}
      onRequestCorrection={handleRequestCorrection}
    />
  );

  if (embedded) {
    return (
      <div className="space-y-3">
        {formBody}
        {duplicatePrompt}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-md mx-auto space-y-4">
        <div className="text-center">
          <img
            src="/lovable-uploads/gaonhae-logo-transparent.png"
            alt="Gaonhae Taekwondo"
            className="h-[67px] w-auto mx-auto mb-3"
          />
          <h1 className="text-2xl font-semibold">Competition Registration</h1>
          <p className="text-sm text-muted-foreground">
            Registration &amp; coaching payment
          </p>
        </div>

        {formBody}
        {duplicatePrompt}

        <p className="text-xs text-muted-foreground text-center mt-6">
          Gaonhae Taekwondo LLP | www.gaonhaetaekwondo.com
        </p>
      </div>
    </div>
  );
};

export default CompetitionRegistrationForm;
