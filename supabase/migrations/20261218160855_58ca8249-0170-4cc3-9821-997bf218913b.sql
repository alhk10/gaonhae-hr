CREATE OR REPLACE FUNCTION public._payment_shared_note(p_payment_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH target AS (
    SELECT p.id, p.invoice_id, p.amount, p.payment_method, p.proof_of_payment_url,
      p.proof_scan_amount,
      CASE
        WHEN upper(COALESCE(NULLIF(b.currency, ''), 'SGD')) = 'AUD' THEN 'A$'
        WHEN upper(COALESCE(NULLIF(b.currency, ''), 'SGD')) = 'SGD' THEN 'S$'
        ELSE upper(b.currency) || ' '
      END AS prefix
    FROM payments p
    JOIN invoices i ON i.id = p.invoice_id
    LEFT JOIN branches b ON b.id = i.branch_id
    WHERE p.id = p_payment_id
  ), shares AS (
    SELECT p.id, p.amount, i.invoice_number, i.issue_date, i.created_at
    FROM payments p
    JOIN target t ON p.proof_of_payment_url = t.proof_of_payment_url
    JOIN invoices i ON i.id = p.invoice_id
    WHERE COALESCE(p.verification_status, 'pending') <> 'rejected'
      AND p.payment_method <> 'credit'
  ), summary AS (
    SELECT COUNT(*) AS payment_count, SUM(amount) AS allocated_total FROM shares
  )
  SELECT CASE WHEN summary.payment_count < 2 THEN NULL ELSE format(
    'Shared %s %s%s: %s%s applied to this invoice; %s.',
    CASE
      WHEN target.payment_method = 'paynow' THEN 'PayNow transfer'
      WHEN target.payment_method = 'bank_transfer' THEN 'bank transfer'
      ELSE 'transfer'
    END,
    target.prefix,
    to_char(round(COALESCE(target.proof_scan_amount, summary.allocated_total), 2), 'FM999999990.00'),
    target.prefix,
    to_char(round(target.amount, 2), 'FM999999990.00'),
    COALESCE((
      SELECT string_agg(
        format('%s%s also applied to %s', target.prefix, to_char(round(s.amount, 2), 'FM999999990.00'), s.invoice_number),
        '; ' ORDER BY s.issue_date, s.created_at, s.invoice_number
      )
      FROM shares s WHERE s.id <> target.id
    ), 'no other invoice')
  ) END
  FROM target JOIN summary ON true
  WHERE target.proof_of_payment_url IS NOT NULL
    AND target.payment_method <> 'credit'
    AND COALESCE((SELECT verification_status FROM payments WHERE id = target.id), 'pending') <> 'rejected';
$function$;

REVOKE ALL ON FUNCTION public._payment_shared_note(uuid) FROM PUBLIC, anon, authenticated;