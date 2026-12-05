CREATE OR REPLACE FUNCTION public.reevizit_admin_financial_reconciliation()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
WITH
payment_totals AS (
  SELECT invoice_id, currency, sum(amount_applied)::numeric(18,2) AS applied
  FROM public.reevizit_payments GROUP BY invoice_id, currency
),
refund_totals AS (
  SELECT invoice_id, currency, sum(amount)::numeric(18,2) AS refunded
  FROM public.reevizit_refunds WHERE status = 'succeeded' GROUP BY invoice_id, currency
),
receipt_totals AS (
  SELECT invoice_id, currency, sum(amount)::numeric(18,2) AS receipted, count(*)::integer AS receipt_count
  FROM public.reevizit_receipts GROUP BY invoice_id, currency
),
invoice_checks AS (
  SELECT i.id, i.invoice_number, i.currency, i.total, i.amount_paid,
    coalesce(p.applied, 0)::numeric(18,2) AS payment_applied,
    coalesce(r.refunded, 0)::numeric(18,2) AS refunds_succeeded,
    (coalesce(p.applied, 0) - coalesce(r.refunded, 0))::numeric(18,2) AS expected_amount_paid,
    coalesce(rc.receipted, 0)::numeric(18,2) AS receipt_total,
    coalesce(rc.receipt_count, 0) AS receipt_count
  FROM public.reevizit_invoices i
  LEFT JOIN payment_totals p ON p.invoice_id = i.id AND p.currency = i.currency
  LEFT JOIN refund_totals r ON r.invoice_id = i.id AND r.currency = i.currency
  LEFT JOIN receipt_totals rc ON rc.invoice_id = i.id AND rc.currency = i.currency
),
discrepancies AS (
  SELECT 'invoice_balance_mismatch'::text AS type, id AS entity_id, invoice_number AS reference,
    currency, amount_paid AS recorded_amount, expected_amount_paid AS expected_amount,
    'Invoice amount_paid does not equal applied payments less successful refunds.'::text AS detail
  FROM invoice_checks WHERE abs(amount_paid - expected_amount_paid) > 0.01
  UNION ALL
  SELECT 'receipt_total_mismatch', id, invoice_number, currency, receipt_total, payment_applied,
    'Receipt totals do not equal the original applied payment amounts.'
  FROM invoice_checks WHERE abs(receipt_total - payment_applied) > 0.01
  UNION ALL
  SELECT 'invoice_overpaid', id, invoice_number, currency, amount_paid, total,
    'Recorded invoice payments exceed the invoice total.'
  FROM invoice_checks WHERE amount_paid - total > 0.01
),
refund_overages AS (
  SELECT p.id AS payment_id, p.provider_reference, p.currency, p.amount_applied,
    coalesce(sum(r.amount) FILTER (WHERE r.status = 'succeeded'), 0)::numeric(18,2) AS refunded
  FROM public.reevizit_payments p LEFT JOIN public.reevizit_refunds r ON r.payment_id = p.id
  GROUP BY p.id, p.provider_reference, p.currency, p.amount_applied
  HAVING coalesce(sum(r.amount) FILTER (WHERE r.status = 'succeeded'), 0) - p.amount_applied > 0.01
),
unresolved AS (SELECT count(*)::integer AS count FROM public.reevizit_payment_exceptions WHERE status = 'open'),
pending_refunds AS (SELECT count(*)::integer AS count FROM public.reevizit_refunds WHERE status IN ('requested', 'processing')),
review_events AS (SELECT count(*)::integer AS count FROM public.reevizit_payment_events WHERE processing_status NOT IN ('processed', 'ignored')),
totals AS (
  SELECT (SELECT count(*)::integer FROM public.reevizit_invoices) AS invoices,
    (SELECT count(*)::integer FROM public.reevizit_payments) AS payments,
    (SELECT count(*)::integer FROM public.reevizit_refunds) AS refunds,
    (SELECT count(*)::integer FROM public.reevizit_receipts) AS receipts,
    (SELECT count(*)::integer FROM public.reevizit_payment_events) AS events,
    (SELECT count(*)::integer FROM public.reevizit_expenses) AS expenses
),
all_discrepancies AS (
  SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.type, d.reference), '[]'::jsonb) AS items FROM discrepancies d
),
refund_discrepancies AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object('type','refund_exceeds_applied_payment','entity_id',payment_id,
    'reference',provider_reference,'currency',currency,'recorded_amount',refunded,'expected_amount',amount_applied,
    'detail','Successful refunds exceed the amount applied from this payment.') ORDER BY provider_reference), '[]'::jsonb) AS items
  FROM refund_overages
),
combined AS (SELECT (SELECT items FROM all_discrepancies) || (SELECT items FROM refund_discrepancies) AS items)
SELECT jsonb_build_object(
  'generated_at', now(),
  'status', CASE
    WHEN totals.invoices + totals.payments + totals.refunds + totals.receipts + totals.events + totals.expenses = 0 THEN 'no_activity'
    WHEN jsonb_array_length(combined.items) > 0 OR unresolved.count > 0 OR pending_refunds.count > 0 OR review_events.count > 0 THEN 'needs_review'
    ELSE 'reconciled' END,
  'summary', jsonb_build_object('invoices',totals.invoices,'payments',totals.payments,'refunds',totals.refunds,
    'receipts',totals.receipts,'webhook_events',totals.events,'expenses',totals.expenses,
    'discrepancies',jsonb_array_length(combined.items),'open_payment_exceptions',unresolved.count,
    'pending_refunds',pending_refunds.count,'webhook_events_needing_review',review_events.count),
  'discrepancies', combined.items)
FROM totals, unresolved, pending_refunds, review_events, combined;
$function$;

REVOKE ALL ON FUNCTION public.reevizit_admin_financial_reconciliation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reevizit_admin_financial_reconciliation() TO service_role;
