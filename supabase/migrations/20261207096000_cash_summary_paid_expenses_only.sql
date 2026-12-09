create or replace function public.reevizit_admin_finance_summary(
  p_from timestamptz,
  p_to timestamptz
) returns jsonb
language sql stable set search_path = '' as $$
with currencies as (select unnest(array['NGN','USD']::text[]) currency),
invoice_payments as (
 select currency,sum(amount_applied) received from public.reevizit_payments
 where invoice_id is not null and status in ('confirmed','exception_review')
 and received_at>=p_from and received_at<p_to group by currency
),
consultation_payments as (
 select currency,sum(amount_applied) received from public.reevizit_payments
 where consultation_id is not null and status='confirmed'
 and received_at>=p_from and received_at<p_to group by currency
),
payments as (
 select currency,sum(received) received from (
  select * from invoice_payments union all select * from consultation_payments
 ) all_payments group by currency
),
refunds as (
 select currency,sum(amount) refunded from public.reevizit_refunds
 where status='succeeded' and resolved_at>=p_from and resolved_at<p_to group by currency
),
expenses as (
 select currency,
  sum(amount) filter(where payment_status='paid') paid,
  sum(amount) incurred
 from public.reevizit_expenses
 where incurred_at>=p_from::date and incurred_at<p_to::date group by currency
),
outstanding as (
 select currency,sum(greatest(total-amount_paid,0)) due from public.reevizit_invoices
 where status in ('issued','partially_paid','overdue') group by currency
)
select jsonb_build_object('from',p_from,'to',p_to,'currencies',
 jsonb_agg(jsonb_build_object('currency',c.currency,'received',coalesce(p.received,0),
 'refunded',coalesce(r.refunded,0),'expenses',coalesce(e.paid,0),
 'expenses_incurred',coalesce(e.incurred,0),
 'net_recorded_cash',coalesce(p.received,0)-coalesce(r.refunded,0)-coalesce(e.paid,0),
 'outstanding',coalesce(o.due,0)))
) from currencies c left join payments p using(currency)
left join refunds r using(currency) left join expenses e using(currency)
left join outstanding o using(currency);
$$;
