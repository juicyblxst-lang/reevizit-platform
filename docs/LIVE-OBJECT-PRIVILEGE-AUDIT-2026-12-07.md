# Reevizit live database object and privilege audit — 2026-12-07

## Scope and method

Read-only catalog inspection of Supabase project `dddrsrplpvkncndpvxsn`. No DDL, data writes, migration application, role changes, or settings changes were performed.

This is a partial object-level audit, not a complete equivalence proof against the schema fixture. It covers live Reevizit routine metadata/definitions, table and routine ACL summaries, sequence ACLs, indexes, triggers, extensions, and RLS state.

## Confirmed live Reevizit state

- 29 Reevizit tables; all 29 have RLS enabled and none has FORCE ROW LEVEL SECURITY.
- 44 Reevizit routines.
- All 44 routines are owned by `postgres`, are SECURITY INVOKER (not SECURITY DEFINER), and have an explicit empty search_path setting.
- All 44 routines have EXECUTE granted to `service_role` and `postgres`; no current Reevizit routine EXECUTE grants to `anon`, `authenticated`, or PUBLIC were found.
- No direct table ACL grants to `anon`, `authenticated`, or PUBLIC were found on the 29 Reevizit tables.
- The 29 Reevizit tables grant table privileges to `service_role` and `postgres`.
- 11 non-internal Reevizit triggers were found. They protect audit/activity/payment/event/receipt immutability and snapshot FX rates on quote/invoice status changes.
- 5 installed extensions were observed: pg_stat_statements 1.11, pgcrypto 1.3, plpgsql 1.0, supabase_vault 0.3.1, uuid-ossp 1.1.
- Three Reevizit sequences exist: `reevizit_expense_ref_seq`, `reevizit_inquiry_ref_seq`, and `reevizit_receipt_ref_seq`.

## Security finding: sequence grants

All three existing Reevizit sequences currently grant SELECT, UPDATE, and USAGE to both `anon` and `authenticated`, as well as `service_role` and `postgres`.

This is inconsistent with the table/routine access pattern found in the same audit: Reevizit tables are not directly granted to anon/authenticated, and Reevizit routines are executable by service_role/postgres only.

The sequence grants appear unnecessary for the current server-mediated application path, but the public inquiry submission and receipt/reference generation paths must be checked in the deployed API before revocation. Direct sequence access can expose sequence values and permit sequence advancement; it should not be left open without a documented requirement.

**Do not revoke in production yet.** First verify every call path and run API/integration tests with anon/authenticated sequence privileges absent. Then prepare a narrow forward migration that revokes only the three named Reevizit sequences from anon/authenticated and verifies service_role access remains. Do not change sequences belonging to other applications.

## Security finding: default privileges

The live database has default ACL entries for the `postgres` owner in the `public` schema that grant broad table privileges to anon/authenticated, EXECUTE on future functions to anon/authenticated, and SELECT/UPDATE/USAGE on future sequences to anon/authenticated.

Existing Reevizit objects have narrower explicit ACLs, but these defaults mean newly created objects owned by postgres in public may inherit broader access unless each migration explicitly revokes it.

**Shared-project warning:** `public` is shared by Reevizit, Known, and AgentForge. A schema-wide `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public ...` change could alter the behavior of future objects belonging to the other applications. Do not apply a blanket default-privilege change as a Reevizit-only repair.

Preferred next step: make each new Reevizit migration explicitly revoke anon/authenticated/PUBLIC access from each newly created Reevizit object and grant only the roles required by its API path. Longer-term, consider app-specific schemas or a separately reviewed ownership strategy; do not restructure the shared project as part of this migration repair.

## Security interpretation

The absence of RLS policies on RLS-enabled Reevizit tables means ordinary roles subject to RLS have no row access through those tables unless a privileged server-side path is used. The observed grants and function metadata are consistent with a service-role-mediated backend. This still requires verification that:
- the service-role key exists only server-side and is never returned to clients;
- every API handler authorizes admin actions before invoking service-role operations;
- no alternate client-side Supabase path assumes direct anon/authenticated table or routine access;
- service-role database access is limited to the backend runtime.

No claim is made here that the whole application is security-certified.

## Remaining object-level work

Still required for full comparison:
- compare every live index definition against fixture definitions by name and normalized SQL;
- compare every constraint definition and column type/default/nullability against the fixture, including generated/identity attributes;
- compare every routine definition, overload, owner, SECURITY mode, search_path, and ACL against the fixture and application call sites;
- compare every trigger and its referenced function definition;
- inspect schema-level USAGE/CREATE privileges, role membership and inherited privileges;
- inspect storage buckets/policies used by Reevizit, cron jobs, and any scheduled function invocation;
- compare sequences' ownership, parameters, grants and current values against the fixture;
- validate with the exact deployed backend role and isolated integration tests.

## Status

Read-only audit findings recorded. No live changes made. The live production migration ledger remains at `20261206180944`. December 7 branch migrations remain unapplied in production.
