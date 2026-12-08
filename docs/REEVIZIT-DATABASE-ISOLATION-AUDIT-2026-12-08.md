# Reevizit database isolation audit — 8 December 2026

## Executive result

Current evidence indicates Reevizit does not need a third Supabase project to be operationally separated from the current Known and AgentForge V2 deployments. Do not create paid infrastructure or move application data on the basis of legacy table names alone.

## Supabase projects

The connected Supabase account currently has two active projects, both on the Free plan:

| Project | Ref | Region | Observed state |
|---|---|---|---|
| Existing shared project | `dddrsrplpvkncndpvxsn` | eu-west-1 | Reevizit schema and legacy application objects |
| Known | `riulymlqybcsqipvigqy` | eu-west-2 | Dedicated Known schema |

The Known project contains its expected public tables (businesses, customers, orders, conversations, messages, memberships, Shopify/Gmail integrations and related records), all with RLS enabled. The current read-only table listing reported zero rows for those public tables.

The Reevizit project also contains empty copies of several Known-named public tables. Their presence is not evidence that the current Known service is using the Reevizit database. The Known Render service has Supabase configuration keys, but the available Render connector exposes key names only, not the actual SUPABASE_URL value; exact service-to-project routing therefore remains unverified from this audit.

## AgentForge V2

The current `juicyblxst-lang/AGENTFORGE-V2` repository documents `DATABASE_URL` as the production Render Postgres connection and uses that connection in `apps/api/app/db.py`. The current Render service `agentforge-v2-api` has a `DATABASE_URL` environment key.

The application code creates and uses its own `executions` table through that database connection. It does not reference the legacy Supabase table `public.agentforge_executions` in the inspected runtime database module.

The Reevizit Supabase project currently reports:
- `agentforge_executions`: zero rows
- `agentforge_worker_leases`: one row

The worker-lease row is preserved. Do not drop either table until AgentForge's owner confirms the legacy Supabase objects are no longer required.

## Free-plan constraint

Supabase currently permits two active Free projects per user across Free organizations. Both available project slots are in use. A third active Supabase project would require reallocation/pausing of an existing project or a paid plan. No such change is necessary based on the current runtime evidence, and none was made.

## Decision for Reevizit

1. Keep Reevizit on its existing Supabase project for now.
2. Treat empty Known tables and AgentForge tables in that project as legacy objects, not active dependencies.
3. Preserve the single AgentForge worker-lease row.
4. Do not migrate, drop, rename or change grants on those legacy objects as part of the Reevizit accounting rollout.
5. Before any cleanup, verify the actual Known service SUPABASE_URL and confirm AgentForge has no remaining Supabase consumer.
6. Continue Reevizit schema work only within the Reevizit-owned objects and reviewed shared project settings.

This provides operational separation without a paid upgrade or risky cross-project data movement. It is not a claim that the old legacy objects have been physically removed from the Reevizit Supabase database.


## Important correction — older AgentForge service

A second, older Render service named `AgentForge` is still present and active. It runs repository `juicyblxst-lang/AgentForge` and has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment keys. Its inspected source explicitly reads/writes `agentforge_executions`; its provider worker calls `claim_agentforge_worker_lease`. Therefore the earlier AgentForge V2 finding does **not** prove that every AgentForge deployment is independent of Supabase.

The Render connector deliberately returns environment-variable names only, so the actual `SUPABASE_URL` value for this older service cannot be read in this audit. The Reevizit Supabase project contains the matching legacy AgentForge objects and one worker-lease row, but this alone does not prove the older service points to this exact project.

**Current isolation status:**
- Known has a separate Supabase project; exact Known service URL-to-project mapping still needs dashboard confirmation.
- AgentForge V2 uses its Render `DATABASE_URL` Postgres store.
- The older AgentForge service still uses Supabase persistence; its project target is unverified and may be the Reevizit project.

Do not claim complete AgentForge isolation until the old service's `SUPABASE_URL` project reference is checked. If it points to the Reevizit project, a no-new-project option is to move the AgentForge persistence objects and required lease state into the existing Known project, then repoint the older AgentForge service. That would intentionally place Known and the older AgentForge service in one Supabase project while keeping Reevizit separate. This requires a backup of both projects, review of the exact schema/RPC, and an owner-approved Render secret update. No migration or environment change has been made.
