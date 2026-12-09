begin;

-- Correct the environment label on journal entries that pre-date the
-- environment-aware journal trigger. This changes provenance metadata only:
-- journal amounts, lines, posting status, source IDs and immutable audit content
-- are not altered. The two existing Paystack journals are sandbox transactions.

lock table public.reevizit_journal_entries in access exclusive mode;

drop trigger if exists reevizit_environment_immutable on public.reevizit_journal_entries;
drop trigger if exists reevizit_journal_entries_immutable on public.reevizit_journal_entries;

update public.reevizit_journal_entries j
set environment=p.environment
from public.reevizit_payments p
where j.source_type='payment'
  and j.source_id=p.id
  and j.environment is distinct from p.environment;

create trigger reevizit_environment_immutable
before update of environment on public.reevizit_journal_entries
for each row execute function public.reevizit_guard_financial_environment_immutable();

create trigger reevizit_journal_entries_immutable
before delete or update on public.reevizit_journal_entries
for each row execute function public.reevizit_reject_posted_journal_mutation();

do $$
begin
  if exists(
    select 1 from public.reevizit_journal_entries j
    join public.reevizit_payments p on j.source_type='payment' and j.source_id=p.id
    where j.environment is distinct from p.environment
  ) then
    raise exception 'Journal/payment environment mismatch remains after sandbox classification';
  end if;
end
$$;

commit;
