-- Read-only regression checks; every result must be true.
WITH rows AS (
  SELECT * FROM public.get_public_grading_list(NULL, '2026-12-20', '2026-12-20')
)
SELECT 'paid registrations have invoice amounts' AS rule,
  NOT EXISTS (SELECT 1 FROM rows WHERE invoice_id IS NOT NULL AND amount IS NULL) AS passed
UNION ALL
SELECT 'single grading line includes GST (85 + 7.65)',
  (SELECT count(*) = 1 AND min(amount) = 92.65 FROM rows WHERE invoice_number = 'INV-202611-0194')
UNION ALL
SELECT 'combined Foundation invoice is allocated, not repeated',
  (SELECT count(*) = 3 AND min(amount) = 49.05 AND sum(amount) = 147.15 FROM rows WHERE invoice_number = 'INV-202612-0043')
UNION ALL
SELECT 'refunded grading entry is excluded',
  NOT EXISTS (SELECT 1 FROM rows WHERE invoice_number = 'INV-202612-0024');