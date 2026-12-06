create or replace function public.reevizit_admin_financial_reconciliation()
returns jsonb language sql stable set search_path=''
as $function$
with
payment_totals as (
 select invoice_id,currency,sum(amount_applied)::numeric(18,2) applied
 from public.reevizit_payments group by invoice_id,currency
),
refund_totals as (
 select invoice_id,currency,sum(amount)::numeric(18,2) refunded
 from public.reevizit_refunds where status='succeeded' group by invoice_id,currency
),
receipt_totals as (
 select invoice_id,currency,sum(amount)::numeric(18,2) receipted,count(*)::integer receipt_count
 from public.reevizit_receipts group by invoice_id,currency
),
invoice_checks as (
 select i.id,i.invoice_number,i.currency,i.total,i.amount_paid,
  coalesce(p.applied,0)::numeric(18,2) payment_applied,
  coalesce(r.refunded,0)::numeric(18,2) refunds_succeeded,
  (coalesce(p.applied,0)-coalesce(r.refunded,0))::numeric(18,2) expected_amount_paid,
  coalesce(rc.receipted,0)::numeric(18,2) receipt_total,coalesce(rc.receipt_count,0) receipt_count
 from public.reevizit_invoices i
 left join payment_totals p on p.invoice_id=i.id and p.currency=i.currency
 left join refund_totals r on r.invoice_id=i.id and r.currency=i.currency
 left join receipt_totals rc on rc.invoice_id=i.id and rc.currency=i.currency
),
consultation_payment_totals as (
 select consultation_id,sum(amount_applied) filter(where status='confirmed')::numeric(18,2) applied_payments
 from public.reevizit_payments where consultation_id is not null group by consultation_id
),
consultation_receipt_totals as (
 select consultation_id,sum(amount)::numeric(18,2) issued_receipts
 from public.reevizit_receipts where consultation_id is not null group by consultation_id
),
consultation_checks as (
 select c.id,c.reference,c.commitment_fee_ngn,c.payment_status,c.credit_status,
  coalesce(p.applied_payments,0)::numeric(18,2) applied_payments,
  coalesce(r.issued_receipts,0)::numeric(18,2) issued_receipts
 from public.reevizit_consultations c
 left join consultation_payment_totals p on p.consultation_id=c.id
 left join consultation_receipt_totals r on r.consultation_id=c.id
),
discrepancies as (
 select 'invoice_balance_mismatch'::text type,id entity_id,invoice_number reference,currency,
  amount_paid recorded_amount,expected_amount_paid expected_amount,
  'Invoice amount_paid does not equal applied payments less successful refunds.'::text detail
 from invoice_checks where abs(amount_paid-expected_amount_paid)>0.01
 union all
 select 'receipt_total_mismatch',id,invoice_number,currency,receipt_total,payment_applied,
  'Receipt totals do not equal the original applied payment amounts.'
 from invoice_checks where abs(receipt_total-payment_applied)>0.01
 union all
 select 'invoice_overpaid',id,invoice_number,currency,amount_paid,total,
  'Recorded invoice payments exceed the invoice total.'
 from invoice_checks where amount_paid-total>0.01
 union all
 select 'consultation_receipt_mismatch',id,reference,'NGN',issued_receipts,applied_payments,
  'Consultation commitment receipts do not match verified applied payments.'
 from consultation_checks where abs(issued_receipts-applied_payments)>0.01
 union all
 select 'paid_consultation_missing_receipt',id,reference,'NGN',applied_payments,commitment_fee_ngn,
  'A consultation marked paid has no matching official receipt.'
 from consultation_checks where payment_status='paid' and (issued_receipts<=0 or abs(issued_receipts-applied_payments)>0.01)
),
refund_overages as (
 select p.id payment_id,p.provider_reference,p.currency,p.amount_applied,
  coalesce(sum(r.amount) filter(where r.status='succeeded'),0)::numeric(18,2) refunded
 from public.reevizit_payments p left join public.reevizit_refunds r on r.payment_id=p.id
 group by p.id,p.provider_reference,p.currency,p.amount_applied
 having coalesce(sum(r.amount) filter(where r.status='succeeded'),0)-p.amount_applied>0.01
),
unresolved as (select count(*)::integer count from public.reevizit_payment_exceptions where status='open'),
pending_refunds as (select count(*)::integer count from public.reevizit_refunds where status in ('requested','processing')),
review_events as (select count(*)::integer count from public.reevizit_payment_events where processing_status not in ('processed','ignored')),
totals as (
 select
  (select count(*)::integer from public.reevizit_invoices) invoices,
  (select count(*)::integer from public.reevizit_payments) payments,
  (select count(*)::integer from public.reevizit_refunds) refunds,
  (select count(*)::integer from public.reevizit_receipts) receipts,
  (select count(*)::integer from public.reevizit_payment_events) events,
  (select count(*)::integer from public.reevizit_expenses) expenses,
  (select count(*)::integer from public.reevizit_consultations) consultations
),
all_discrepancies as (
 select coalesce(jsonb_agg(to_jsonb(d) order by d.type,d.reference),'[]'::jsonb) items from discrepancies d
),
refund_discrepancies as (
 select coalesce(jsonb_agg(jsonb_build_object('type','refund_exceeds_applied_payment','entity_id',payment_id,
  'reference',provider_reference,'currency',currency,'recorded_amount',refunded,'expected_amount',amount_applied,
  'detail','Successful refunds exceed the amount applied from this payment.') order by provider_reference),'[]'::jsonb) items
 from refund_overages
),
combined as (select (select items from all_discrepancies)||(select items from refund_discrepancies) items)
select jsonb_build_object(
 'generated_at',now(),
 'status',case when (totals.invoices+totals.payments+totals.refunds+totals.receipts+totals.events+totals.expenses+totals.consultations)=0 then 'no_activity'
  when jsonb_array_length(combined.items)>0 or unresolved.count>0 or pending_refunds.count>0 or review_events.count>0 then 'needs_review'
  else 'reconciled' end,
 'summary',jsonb_build_object('invoices',totals.invoices,'payments',totals.payments,'refunds',totals.refunds,
  'receipts',totals.receipts,'consultations',totals.consultations,'webhook_events',totals.events,'expenses',totals.expenses,
  'discrepancies',jsonb_array_length(combined.items),'open_payment_exceptions',unresolved.count,
  'pending_refunds',pending_refunds.count,'webhook_events_needing_review',review_events.count),
 'discrepancies',combined.items
)
from totals,unresolved,pending_refunds,review_events,combined;
$function$;
