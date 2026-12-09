# Paystack automatic payment settlement decision — 9 December 2026

## Owner decision

All ordinary Paystack payments must settle automatically after Reevizit verifies a successful transaction with Paystack. No owner/admin approval step is part of the normal payment path, for either consultation commitments or invoice payments.

## Required automatic lifecycle

1. Paystack reports a successful transaction through its signed webhook or Reevizit's server-side transaction verification.
2. Reevizit validates the provider environment, reference, transaction ID, amount, currency, attempt/invoice state and expiry.
3. The payment is recorded exactly once; the attempt and invoice/consultation are updated in the same database transaction.
4. The official receipt is issued automatically.
5. The payment insert accounting trigger posts the balanced double-entry journal transactionally.
6. The reconciliation report reflects the new payment and journal state without a manual approval step.

## Exception boundary

Manual review remains only for genuine exceptions: unmatched references, duplicate successful transactions, amount/currency mismatches, underpayments, overpayments, expired/cancelled invoices, reversals and provider inconsistencies. An exception must not be silently marked paid or applied to an invoice.

## Implementation

- Migration: `20261208131000_automatic_paystack_invoice_settlement.sql`.
- The migration removes the invoice-only owner-confirmation deferral from `reevizit_process_paystack_event`. The same verified event processor now handles ordinary invoice payments automatically, as it already did for consultation commitments.
- The existing payment-insert trigger remains the canonical journal writer; it posts the payment journal in the same transaction.
- The old owner-confirmation RPC remains for compatibility/recovery of historical pending verification records, but is no longer in the normal payment path.

## Live sandbox transaction recovery

The owner's successful sandbox payment `RVZPAY-3fba8acde5c340b4b23808fd06474845` was held in the old owner-confirmation queue. After the automatic processor change, the already Paystack-verified transaction was safely processed once:
- Payment: confirmed, NGN 20,800.00.
- Invoice: `INV-2026-0012`, fully paid.
- Receipt: `RCT-2026-000021`.
- Journal: `JE-2026-000003`, posted with two balanced NGN lines (debit 20,800.00; credit 20,800.00).
- Reconciliation: `reconciled`, zero discrepancies, zero open payment exceptions.

This was the owner's existing sandbox payment, not a new charge. No live-mode credentials or production payment settings were changed.

## Boundary

This change enables automatic transaction confirmation and ledger posting. Actual bank payout/Paystack settlement reconciliation still follows the provider settlement feed and bank-statement matching process; a successful charge is not itself proof that the net payout has reached the bank. Those later settlement events must also be ingested and reconciled automatically as provider/bank data becomes available.
