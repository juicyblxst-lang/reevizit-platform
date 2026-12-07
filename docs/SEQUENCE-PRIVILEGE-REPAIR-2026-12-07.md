# Reevizit reference-sequence privilege repair — 2026-12-07

## Finding verified against live Supabase

The three Reevizit reference sequences currently grant SELECT, UPDATE, and USAGE to both `anon` and `authenticated`:
- `public.reevizit_expense_ref_seq`
- `public.reevizit_inquiry_ref_seq`
- `public.reevizit_receipt_ref_seq`

This differs from the current Reevizit access pattern:
- all 29 Reevizit tables have RLS enabled and no policies;
- no direct table privileges are granted to anon/authenticated;
- the 44 existing Reevizit routines are executable by service_role/postgres only;
- inquiry submission in the API calls `reevizit_submit_inquiry` through the server-side Supabase client;
- receipt lookup/download is handled by API routes; the browser does not generate receipt sequence values;
- expense creation is handled through the admin API/RPC path.

The live `public` schema has broad default privileges for both `postgres` and `supabase_admin`. Those defaults are shared with Known and AgentForge, so this repair deliberately does not alter schema-wide default privileges.

## Branch-only repair prepared

On `feature/branding-catalogue`:
- Added `supabase/migrations/20261207125000_restrict_reevizit_reference_sequence_privileges.sql`.
- It checks that the exact three expected Reevizit sequences exist, revokes all sequence privileges from PUBLIC/anon/authenticated, and explicitly retains USAGE/SELECT/UPDATE for service_role.
- Added `supabase/tests/reference_sequence_privileges.sql` to assert the intended grants.
- Wired the regression test into the isolated PostgreSQL database workflow after migrations are applied.

This is a narrow, forward-only privilege repair. It does not touch other applications' sequences, rows, tables, or default ACLs.

## Validation status

- Static review of migration and regression test: completed.
- Application call-path review for inquiry and receipt flows: completed.
- CI wiring: completed.
- Fresh GitHub Actions run for the latest branch commit: not returned by the workflow-runs API at inspection time.
- Vercel status: failure reported as `build-rate-limit`; this is a platform build quota/rate-limit result, not evidence of a source compilation error.
- Isolated database execution of this new migration/test: pending CI run.
- Production migration: NOT applied.
- Live grants: unchanged.

## Gate before production

Do not apply this migration to the shared live project until:
1. the isolated database workflow passes, including this regression test;
2. the backend deployment and API smoke tests pass with the restricted grants;
3. a restorable backup/PITR position and controlled change window are confirmed;
4. the owner explicitly approves production application.

No migration ledger edits, live DDL, data writes, payment actions, or deployments were performed for this repair.
