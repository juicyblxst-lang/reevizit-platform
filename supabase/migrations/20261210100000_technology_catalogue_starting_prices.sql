-- Owner-approved Technology catalogue starting prices (10 December 2026).
-- Keep the existing upper estimates as internal consultation guidance; the public
-- catalogue UI displays only the minimum whenever the note starts with "Starting from".
-- No payment, quote, invoice, or journal history is modified.
begin;

update public.reevizit_catalogue_services
set indicative_price_min = 1500,
    indicative_price_max = 15000,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $1,500. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'ai-customer-support-agent'
  and division = 'technology';

update public.reevizit_catalogue_services
set indicative_price_min = 10000,
    indicative_price_max = 30000,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $10,000. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'payment-wallet-platform'
  and division = 'technology';

update public.reevizit_catalogue_services
set indicative_price_min = 1499,
    indicative_price_max = 12000,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $1,499. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'crypto-trading-bot-analytics-dashboard'
  and division = 'technology';

do $$
begin
  if (select count(*) from public.reevizit_catalogue_services
      where division = 'technology'
        and slug in ('ai-customer-support-agent','payment-wallet-platform','crypto-trading-bot-analytics-dashboard')) <> 3 then
    raise exception 'Expected all three published Technology catalogue services to exist; no partial price release.';
  end if;
end $$;

commit;
