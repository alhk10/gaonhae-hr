# Hide "Upload an existing certificate" for Black Tip and below

## What changes
- In /hello → Gradings & certificates, the "Upload an existing certificate" box only shows for students whose current belt is a Poom or Dan rank (1st Poom and above).
- Students at Black Tip or any lower belt (Foundation, White … Red, Black Tip), or with no belt, no longer see it.
- Their grading records and progress cards still show as before.
- The staff upload in /access is unchanged.

## Technical details
- `src/components/conversion/HelloCertificatesDialog.tsx`: add `const canUpload = /\b(poom|dan)\b/i.test(belt || '')` and wrap the upload block in `{canUpload && (...)}`.
