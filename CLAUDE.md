# Ledgoryx — Strict Development Rules (FinTech)

These rules are mandatory for every change in this project. Read and check them before starting any task. If a request conflicts with a rule, stop and raise it instead of proceeding.

| # | Rule |
|---|------|
| 01 | Use TypeScript strict mode (`"strict": true`). |
| 02 | No hardcoded passwords, secrets or API keys — use env vars / secret config; never commit `.env`. |
| 03 | No floating-point math for money — store integer minor units (paise/cents, BIGINT) or a decimal library. |
| 04 | Ledger entries are append-only — never UPDATE or DELETE; corrections via reversal entries. |
| 05 | Every journal must balance: total debit == total credit (enforce in code and DB). |
| 06 | Idempotency keys on payment/transfer endpoints to prevent duplicate payments. |
| 07 | Money transfers run inside a single atomic DB transaction. |
| 08 | Prevent double spending under concurrency (row locks / `SELECT ... FOR UPDATE`, serializable isolation or optimistic versioning). |
| 09 | Validate every request on the backend (schema validation, e.g. Zod). |
| 10 | Authorization check on every protected API (not just authentication). |
| 11 | All DB schema changes via migrations — no manual schema edits. |
| 12 | Never log sensitive data (passwords, tokens, KYC data, full account numbers). |
| 13 | Automated tests for all critical financial operations. |
| 14 | Webhooks must be signed (HMAC) and verified; retries must be idempotent/safe. |
| 15 | Start as a modular monolith (clear module boundaries, no microservices yet). |
| 16 | Only virtual money and dummy KYC documents — no real funds or real personal data. |
| 17 | No paid services unless truly necessary (prefer free/open-source/local). |
| 18 | No feature is "complete" without passing tests. |

## Module roadmap
All planned modules and their status are in [MODULES.md](MODULES.md). Build one module at a time; finish it (code + passing tests + push) and update its status before starting the next.

Any money movement must follow the mandatory flow in [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md).

External merchant integration (API keys, payment intents, hosted checkout, signed webhooks) follows [PAYMENT_GATEWAY.md](PAYMENT_GATEWAY.md).

System architecture is in [ARCHITECTURE.md](ARCHITECTURE.md). Database tables and conventions follow [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md). Differentiating features are in [UNIQUE_FEATURES.md](UNIQUE_FEATURES.md).

The four frontend portals (Customer, Merchant, Super Admin, Developer) and their features are in [PORTALS.md](PORTALS.md).

## Working checklist for every task
1. Re-read the rules above and note which ones the task touches.
2. Implement following those rules.
3. Write/update tests; run them; report actual results.
4. Confirm in the summary which rules were checked.
