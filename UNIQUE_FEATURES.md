# Ledgoryx — Unique Features

Features that set Ledgoryx apart. They are built **after** the core modules they depend on (see [MODULES.md](MODULES.md)). Every feature follows the rules in [CLAUDE.md](CLAUDE.md).

## 1. Visual Money Flow
A graphical view of where money went: from which account, through which journal entry, into which ledger account.
- Built from `journal_entries` and `ledger_entries` (read-only).
- Example: a payment shows customer wallet → merchant pending → fee revenue → settlement.
- Customers see only their own flows. Admins see everything (Rule 10). Account numbers are masked (Rule 12).

## 2. Transaction Replay Lab
Reproduce and debug failed transactions in an isolated sandbox.
- Copies the failed request, plus the related state needed to reproduce it, into a **separate sandbox ledger**.
- **Never touches live data or the live ledger.**
- Sensitive fields are masked in the copy (Rule 12).
- Shows step by step where the flow from [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md) failed: validation, lock, balance, limit, idempotency.

## 3. Fraud Simulation Lab
Test the fraud engine with dummy suspicious transactions.
- Ready-made scenarios: rapid repeated transfers (velocity), sudden large amounts, a new beneficiary followed by an immediate large transfer, many failed logins followed by a transfer.
- Runs only in sandbox with virtual money (Rule 16).
- Shows which `fraud_rules` were triggered and which `fraud_alerts` were created.

## 4. Ledger Health Monitor
Detect accounting imbalances and reconciliation failures.
- Checks:
  - every journal's debits equal its credits (Rule 05)
  - each cached balance equals the sum of its ledger entries
  - no negative customer balances
  - total money in the system is unchanged
  - settlement totals match
- Runs on a schedule (background job) and on demand.
- Records results in `reconciliation_records`. Any mismatch creates an alert for the Super Admin.

## 5. AI Transaction Investigator
Explain the likely reasons a transaction failed.
- Inputs: transaction status, failure code, related limit and fraud events, and the engine step that failed.
- **Never sends PII, account numbers, tokens or keys to the AI.** It sends only masked or aggregated data (Rule 12).
- Prefer a free or local model. It must be optional and the app works without it (Rule 17).
- Output is a suggestion for admins and developers, never an automatic money action.

## 6. Developer Playground
Live sandbox API requests and webhook testing.
- Try the APIs from [PAYMENT_GATEWAY.md](PAYMENT_GATEWAY.md) in the browser with **test keys only** (`sk_test_`).
- Send test webhook events, see the signature and the delivery attempts, and resend events.
- Ready-made code snippets (JS SDK, cURL).
- Rate limited, and always sandbox data only.
