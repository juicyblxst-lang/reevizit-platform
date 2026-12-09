# Reevizit operating records: TEST and LIVE

**Effective:** 9 December 2026  
**Purpose:** Maintain one verified reference environment and one production record without allowing the two to be confused.

## The two records

The environment variable and endpoint crosswalk is maintained in [ENVIRONMENT-MAPPING.md](./ENVIRONMENT-MAPPING.md).

- [TEST](./TEST/README.md) is the engineering reference. It records what was built, what broke, where it broke, the root cause, the correction, the exact verification performed, and any known limitation.
- [LIVE](./LIVE/README.md) records the corresponding production implementation, real provider configuration (variable names and secret references only), real payment activity, deployments, incidents, and recovery evidence.

These are two records of the same product, not two separately maintained codebases. The application source remains in the canonical repository. Environment-specific behavior is controlled by explicit configuration and environment tags. TEST and LIVE must use the same business rules and compatible schema/code versions, while credentials, endpoints, provider modes, data and operational evidence remain environment-specific.

## Non-negotiable operating rules

1. Every material code, schema, configuration, payment, accounting, deployment or infrastructure change gets a dated record.
2. A claim is marked **verified** only when supported by an automated test, direct environment observation, provider evidence, or reproducible manual acceptance evidence. Owner-reported results are labelled as such until independently checked.
3. Every incident records: timestamp, environment, exact symptom/error, affected component, reproduction, root cause, files/functions/schema involved, correction, commit/migration/deployment, verification, and rollback/recovery instructions.
4. Never copy TEST data, credentials, provider references, payment events, receipts, or journals into LIVE. Never use LIVE credentials in TEST.
5. TEST is the diagnostic reference, not proof that a LIVE failure has the same cause. Compare code version, schema version, environment variables, provider configuration, routing, permissions and external-provider state before choosing a fix.
6. Fixes are made in source control, verified in TEST, then promoted to LIVE through a reviewed release. Do not hot-edit production as the normal repair path.
7. Record the exact commit and migration version deployed in each environment. A TEST fix is not considered promoted until the LIVE deployment and post-deploy checks are recorded.
8. Preserve immutable financial history. No rewriting posted journals or payment history to make reports look clean.
9. Reevizit has **no website refund functionality**. Any exceptional refund is handled manually outside the website.
10. Admin settlement-sync implementation remains a separate/deferred workstream; it is not silently pulled into this launch scope.

## Record structure

Each environment record uses the same document structure and checklists:

- `TEST/README.md` and `LIVE/README.md` — environment baseline and operating rules.
- `TEST/PROJECT-HISTORY.md` and `LIVE/PROJECT-HISTORY.md` — shared engineering history versus production-only release history.
- `TEST/GIT-COMMIT-INDEX.csv` and `LIVE/GIT-COMMIT-INDEX.csv` — TEST source commit inventory versus actual LIVE deployment references.
- `TEST/ACCEPTANCE-MATRIX.md` and `LIVE/ACCEPTANCE-MATRIX.md` — same acceptance areas, with environment-specific evidence/status.
- `TEST/DEPLOYMENT-LOG.md` and `LIVE/DEPLOYMENT-LOG.md` — separate deployment histories.
- `TEST/CATALOGUE.md` and `LIVE/CATALOGUE.md` — matching catalogue requirements and release verification.
- `TEST/INCIDENTS/README.md` and `LIVE/INCIDENTS/README.md` — environment-specific defect and incident registers.
- `INCIDENT-TEMPLATE.md` — required format for new incidents.

- Project and deployment identity
- Configuration and routing (names/references only; never secret values)
- Database schema and migration state
- Catalogue and business rules
- Payment lifecycle
- Accounting and reconciliation
- Test/acceptance evidence
- Incidents and fixes
- Known limitations and outstanding work
- Release and recovery history

## Status vocabulary

- **Verified:** evidence exists and is linked or described.
- **Owner-reported:** the owner reports completion; evidence has not been independently rechecked.
- **Implemented, not verified:** code/configuration exists but runtime proof is missing.
- **Known limitation:** understood behavior not currently supported.
- **Outstanding:** required work not completed.
- **Deferred:** intentionally excluded from the current release.

## Initial baseline and provenance

The initial baseline in these folders is compiled from the 9 December 2026 project handoff supplied in the conversation and the current feature-branch repository inspection. It is an evidence-based reconstruction, not a claim that every historic event from every earlier conversation has already been independently recovered. Older PR descriptions and reports can be stale; the latest direct environment evidence and later dated records supersede earlier snapshots. Known discrepancies are explicitly retained rather than silently reconciled.

Update both environment records whenever a shared implementation or business rule changes. Update only the relevant environment record for environment-specific events.
