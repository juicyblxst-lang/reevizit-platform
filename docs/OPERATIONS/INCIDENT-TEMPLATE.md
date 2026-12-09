# Reevizit incident record template

Copy this template into the matching environment's `INCIDENTS` log for every incident. Keep the original error text and evidence; add the resolution rather than rewriting history.

## Incident identity
- Incident ID:
- Environment: TEST / LIVE
- First observed (Africa/Lagos):
- First observed (UTC):
- Severity / customer impact:
- Status: Open / Investigating / Fix in TEST / Ready to promote / Fixed in LIVE / Closed

## Symptom
- Exact error text / HTTP status:
- User-visible behavior:
- Affected route / workflow:
- Provider transaction/event reference (redacted as needed):
- Request/correlation ID:
- Screenshot/log/evidence link:

## Reproduction
- Preconditions:
- Exact reproduction steps:
- Reproduced in TEST?:
- Reproduced in LIVE?:
- Expected result:
- Actual result:

## Environment comparison
- TEST commit / deployment:
- LIVE commit / deployment:
- TEST migration/schema version:
- LIVE migration/schema version:
- Relevant variable names and safe configuration differences:
- Provider mode/domain:
- Database environment tag:
- Other environmental differences:

## Root cause
- Confirmed root cause:
- Evidence establishing the cause:
- Affected files/functions/routes/tables/constraints:
- Related historical incident or test:

## Correction
- Source-controlled change:
- Commit / PR:
- Migration version (if applicable):
- What was replaced or changed:
- Why the correction addresses the root cause:
- Rollback/recovery plan:

## Verification
- TEST checks run and exact results:
- Regression test added:
- LIVE deployment ID / commit:
- LIVE smoke-test result:
- Duplicate/retry/idempotency result if payment-related:
- Financial reconciliation result if accounting-related:

## Closure
- Customer/data/financial impact resolved:
- Follow-up work:
- Closed by / timestamp:
- Links to matching TEST and LIVE records:
