# Shared Supabase logical backup and restore verification runbook

Target: Supabase project `dddrsrplpvkncndpvxsn` (PostgreSQL 17.6, eu-west-1).
Scope: the **entire shared database**, including Reevizit, Known, AgentForge, Auth, and all application data that is accessible to the database role. Do not treat the Reevizit schema fixture as a backup.

## Important limitation

The connected Supabase tools available to this execution can inspect and modify database objects, but they do not expose a database export/download or restore operation, and no database password/connection secret is available to the agent. Therefore this runbook cannot be executed from the current connected session. Do not paste the database password or connection string into chat.

The owner or authorized database operator must run the export from a trusted machine using the Supabase Dashboard's database connection details, then provide the resulting encrypted backup artifact for verification. No paid Supabase plan, branch, or backup add-on is required for a client-side logical export.

## 1. Create a full logical export

Use PostgreSQL client tools version 17 (matching the project major version). In the Supabase Dashboard, open the target project's Connect panel and copy the direct database connection string. Prefer the direct connection for a single pg_dump session; if network constraints require the session pooler, use its documented connection string. Keep the password in a local environment variable or password manager, never in shell history or chat.

Example shell session:

```bash
read -s SUPABASE_DB_URL
export SUPABASE_DB_URL
pg_dump --version
pg_dump --format=custom --no-owner --no-acl --verbose \
  --dbname="$SUPABASE_DB_URL" \
  --file="reevizit-shared-db-2026-12-08.dump"
unset SUPABASE_DB_URL
```

The connection string must use TLS (Supabase's supplied connection string normally includes the required SSL settings). If necessary, append `sslmode=require` using the local connection-string tooling, not by sharing the credential.

A successful command exit is necessary but not sufficient. Record the exact dump file size, timestamp, PostgreSQL client version and SHA-256 hash.

```bash
ls -lh reevizit-shared-db-2026-12-08.dump
shasum -a 256 reevizit-shared-db-2026-12-08.dump
pg_restore --list reevizit-shared-db-2026-12-08.dump > reevizit-shared-db-2026-12-08.contents.txt
```

Keep both files encrypted at rest and restrict access. Do not commit the dump to GitHub or place it in a public bucket.

## 2. Verify the dump is readable

`pg_restore --list` must exit successfully and show expected schemas, tables, sequences, functions and data entries. Confirm it contains Reevizit tables and also the shared-app schemas/objects required for a full-project recovery.

This is only a structural/readability check. It does not prove the backup can be restored.

## 3. Restore into isolated PostgreSQL 17

Use a separate local PostgreSQL 17 instance or a disposable isolated database that is not the production Supabase project. Do not create a Supabase branch or paid resource.

Create a clean database and restore:

```bash
createdb reevizit_restore_check
pg_restore --exit-on-error --no-owner --no-acl \
  --dbname=reevizit_restore_check \
  reevizit-shared-db-2026-12-08.dump
```

Supabase-managed platform roles/extensions may require pre-creation or omission in a local restore environment. If restore errors occur, preserve the full logs and distinguish expected platform-owned dependencies from missing application schema/data. Do not label the backup verified while any application table/data restore errors remain unresolved.

## 4. Verify restored application data

On the restored database, compare at minimum:
- Schema and table inventories for Reevizit, Known and AgentForge.
- Exact row counts for all 29 Reevizit tables captured in the pre-migration manifest.
- All 14 legacy Paystack confirmed payments and 14 associated events/receipts remain present.
- Critical unique constraints, foreign keys, indexes, triggers and routines.
- Auth user/profile relationships and storage metadata where those are part of the export scope.

Run read-only count queries on the restored database and compare against the recorded pre-migration counts. The 14 existing Paystack transactions remain classified by owner confirmation as sandbox/test history; do not rewrite or backfill them.

## 5. Verification evidence required before migration

Record:
- Dump file name, byte size, SHA-256 hash and creation timestamp.
- PostgreSQL client/server versions.
- Successful `pg_restore --list` output.
- Successful isolated restore exit status and logs.
- Reevizit row-count comparison and shared-app inventory comparison.
- Restore-check database name and timestamp.

Only after the owner/operator supplies this evidence and the restore checks pass may the 33-migration forward-only batch be applied to live Supabase. Apply migrations one at a time, verify the ledger/object state after each, and stop on the first error.

## Recovery boundary

This is a logical backup. It is suitable for recovering the exported database objects/data, but it does not back up Supabase project configuration, secrets, Edge Function deployment artifacts, Auth provider configuration, DNS, Render/Vercel settings, or external Paystack state. Those require separate configuration/source-control records and provider-side reconciliation.

## Completion record — 9 December 2026

The owner completed the backup and isolated restore verification:
- PostgreSQL 17 custom-format logical dump created from the shared Supabase PostgreSQL 17.6 database.
- Archive inspection reported 935 TOC entries.
- Local isolated restore completed successfully into PostgreSQL 17. Supabase Vault/platform-specific entries were excluded from the local restore list and the local authenticated role was created to satisfy the restore environment.
- Restored database inventory: 94 tables across auth, public, realtime, storage and supabase_migrations.
- Restored payment counts: 14 payments, 14 payment events and 14 receipts, matching the pre-migration live audit.
- Original dump preserved.

This verifies the application database restore. Supabase Vault secret recovery, project configuration, external provider settings and Edge Function configuration were not tested. Keep the original dump encrypted and retained. The backup gate for forward application-schema migrations is satisfied; it does not by itself authorize production Paystack activation.
