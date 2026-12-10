# Finoak — Database Schema (Design)

PostgreSQL. **Design only.** Each table is created through a migration (Rule 11) when its module is built. Related docs: [MODULES.md](MODULES.md), [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md), [PAYMENT_GATEWAY.md](PAYMENT_GATEWAY.md).

## Global conventions (apply to every table)

| Topic | Rule |
|---|---|
| Primary key | `id UUID` (not guessable). Public ids are prefixed in the API (`pi_`, `acc_`, `evt_`). |
| Money | `BIGINT` in minor units (paise), plus `currency CHAR(3)`. **Never** `float`, `real` or `numeric` math in JS (Rule 03). |
| Time | `timestamptz` (UTC). Columns are `created_at` and `updated_at`. |
| Naming | `snake_case`, plural table names. |
| Foreign keys | `ON DELETE RESTRICT` on all financial tables. **Never CASCADE** money data. |
| Deletes | No hard delete of financial data. Users and merchants use `status` (ACTIVE/BLOCKED/CLOSED). |
| Concurrency | `version INT` column (optimistic lock) on mutable rows that are edited concurrently. Balances use `SELECT ... FOR UPDATE`. |
| Live/test | `livemode BOOLEAN` on all merchant- and payment-facing tables. Sandbox and live data never mix. |
| Secrets | Passwords, API keys, tokens and OTPs are stored **hashed**, never in plain text (Rule 02). |
| PII | PAN, Aadhaar-like numbers and phone numbers are **encrypted** at app level, with a masked copy (`XXXX1234`) for display (Rule 12). Dummy data only (Rule 16). |
| Enums | Postgres `CHECK` constraints or enum types for every `status` and `type` column. |
| Status changes | Only allowed transitions (for example `succeeded` can never become `pending`), enforced in a service and tested. |

## Append-only tables (Rule 04)
`journal_entries`, `ledger_entries` and `audit_logs`:
- No `updated_at` column. They do not extend `BaseEntity`.
- A DB **trigger blocks UPDATE and DELETE**.
- The app's DB user has **no UPDATE/DELETE privilege** on them. This is a second layer of protection.
- Corrections are made only through **reversal entries**.

---

## 1. Identity & Access

| Table | Key columns / notes |
|---|---|
| `users` ✅ | email (unique, lower-case), phone (encrypted + masked), password_hash (scrypt via `@nestjs/authentication`, N=2^17), status, email_verified_at, failed_login_count, locked_until, last_login_at |
| `roles` ✅ | name (unique): CUSTOMER, MERCHANT_OWNER, MERCHANT_STAFF, SUPPORT, ADMIN, SUPER_ADMIN |
| `permissions` ✅ | code (unique), for example `transfer:create`, `kyc:approve` |
| `user_roles` ✅ | user_id, role_id. Unique on (user_id, role_id). |
| `role_permissions` ✅ | role_id, permission_id. Unique on the pair. |
| `refresh_tokens` ✅ | **id = SHA-256 of the token** (token never stored), family_id, user_id, expires_at, family_expires_at, used_at (single use, rotation), claims |
| `refresh_token_revocations` ✅ | family_id, user_id, revoked_at. A revoked sign-in stays revoked, including tokens saved later (theft detection) |
| ✅ `mfa_totp` | user_id (PK), secret (AES-256-GCM encrypted), confirmed, pending_secret, last_used_step (replay protection) |
| ✅ `mfa_recovery_codes` | user_id + code_hash (PK); slow hash, deleted when used |
| ✅ `mfa_failures` | id, user_id, at_ms — wrong-code lockout window |
| ➕ `auth_tokens` | user_id, purpose (EMAIL_VERIFY/PASSWORD_RESET/OTP), **token_hash**, expires_at, used_at. Single-use. |
| ➕ `login_attempts` ✅ | email_hash, ip, success, created_at. Used for brute-force detection and lockout. |

## 2. KYC
| Table | Key columns / notes |
|---|---|
| `kyc_requests` ✅ | **subject_type** (USER/MERCHANT), subject_id, level (MIN/FULL), status (PENDING/APPROVED/REJECTED), reviewed_by (FK users), reviewed_at, rejection_reason. **One PENDING per subject** (partial unique index); CHECK keeps review fields consistent with status. |
| `kyc_documents` ✅ | kyc_request_id, doc_type, **storage_key** (random name; file in a private local folder, never served directly), file_sha256, mime_type (detected from content), size_bytes (≤ 2 MB), number_encrypted (AES-256-GCM, bound to the document id), number_masked. Dummy documents only: numbers must start with `DUMMY-` (Rule 16). |

## 3. Banking
| Table | Key columns / notes |
|---|---|
| `accounts` ✅ | user_id, **type (SAVINGS/WALLET/MERCHANT)**, account_number (unique, masked in the API), currency, status (ACTIVE/FROZEN/CLOSED), **ledger_account_id** (1:1) |
| ~~`wallets`~~ | **Merged into `accounts.type = WALLET`.** Two tables would mean two places to hold a balance, which leads to bugs. |
| `beneficiaries` ✅ | owner_user_id, beneficiary_account_id or external details, nickname, status, **activated_at** (cooling period, for example 30 min before the first transfer) |

## 4. Financial Engine (core)
| Table | Key columns / notes |
|---|---|
| `ledger_accounts` ✅ (foundation: table + balance CHECK; entries in Module 3) | code, name, **type (ASSET/LIABILITY/REVENUE/EXPENSE/EQUITY)**, currency, **balance BIGINT** (cached), **CHECK (balance >= 0)** for customer accounts, version. System accounts: platform fee revenue, settlement clearing, suspense. |
| `journal_entries` 🔒 ✅ | type (TRANSFER/PAYMENT/REFUND/SETTLEMENT/REVERSAL/ADJUSTMENT), reference_type, reference_id, **reverses_entry_id**, description, created_by, created_at |
| `ledger_entries` 🔒 ✅ | journal_entry_id, ledger_account_id, **direction (DEBIT/CREDIT)**, **amount BIGINT CHECK (> 0)**, currency, balance_after, created_at |
| `transactions` ✅ | Business-level record of a money movement: type (DEPOSIT/TRANSFER/REVERSAL), status (COMPLETED/FAILED/REVERSED), **reverses_transaction_id (unique: a transaction can be reversed only once)**, amount, currency, from_account_id, to_account_id, journal_entry_id, initiated_by, failure_reason |
| `idempotency_keys` ✅ | **scope** (user_id or api_key_id), key, request_hash, status (PROCESSING/COMPLETED), response_code, response_body, locked_until, expires_at. **Unique on (scope, key).** |

**Balance check:** a deferred constraint trigger checks that, for each journal, `SUM(debit) = SUM(credit)` at commit time (Rule 05).

## 5. Payments
| Table | Key columns / notes |
|---|---|
| `payment_intents` | merchant_id, amount, currency, status, merchant_order_id, description, return_url, **client_secret_hash**, expires_at, livemode, metadata (JSONB, size-limited). Unique on (merchant_id, merchant_order_id, livemode). |
| `payments` | payment_intent_id, payer_account_id, attempt status, failure_code, journal_entry_id. One intent can have many attempts and **at most one succeeded**, enforced by a partial unique index. |
| `payment_links` | merchant_id, slug (unique), amount (or open amount), expires_at, max_uses, use_count, status, livemode |
| `refunds` | payment_id, amount, reason, status, journal_entry_id. `SUM(refunds) <= payment amount` is checked under a lock. |

## 6. Merchant & Developer
| Table | Key columns / notes |
|---|---|
| `merchants` 🟡 (settlement columns plus pending_ledger_account_id built in Module 3; onboarding columns in Module 5) | legal_name, display_name, status, kyc_status, **settlement_account_id**, **fee_bps** (integer basis points, not a float %), allowed_return_domains |
| `merchant_members` | merchant_id, user_id, role (OWNER/ADMIN/DEVELOPER/VIEWER). Unique on the pair. |
| `api_keys` | merchant_id, type (PUBLISHABLE/SECRET), **prefix** (for display, for example `sk_test_ab12`), **key_hash**, livemode, last_used_at, expires_at, revoked_at |
| ➕ `api_request_logs` | api_key_id, method, path, status_code, latency_ms, request_id, created_at. **No body and no headers** (Rule 12). Used for Developer Portal usage analytics and debugging. Old rows are deleted after N days. |

## 7. Billing
| Table | Key columns / notes |
|---|---|
| `invoices` | merchant_id, customer ref, number (unique per merchant), status, due_date, total (computed from items), payment_intent_id |
| ➕ `invoice_items` | invoice_id, description, quantity INT, unit_amount BIGINT, amount BIGINT |
| ➕ `subscription_plans` | merchant_id, name, amount, interval (MONTH/YEAR), status |
| `subscriptions` | plan_id, customer ref, status, current_period_start, current_period_end, cancel_at |

## 8. Settlement & Reconciliation
| Table | Key columns / notes |
|---|---|
| `settlements` ✅ | merchant_id, period_start, period_end, gross, fees, refunds, **net**, status, journal_entry_id |
| `settlement_items` ✅ | settlement_id, **ledger_entry_id** (the merchant-pending entry for the payment or refund), direction, amount. Each item is unique, so a payment can never be settled twice. |
| `reconciliation_records` ✅ (plus `reconciliation_runs` for each run's summary; a record is stored only for a mismatch) | run_date, ledger_account_id, expected_balance, actual_balance, difference, status (MATCHED/MISMATCH), resolved_by. A daily job checks that the cached balance equals the sum of ledger entries. |

## 9. Security & Risk
| Table | Key columns / notes |
|---|---|
| `fraud_rules` | code, condition (JSON), action (FLAG/BLOCK/REVIEW), is_active, version |
| `fraud_alerts` | rule_id, subject (user/merchant/transaction), score, status (OPEN/CLEARED/CONFIRMED), reviewed_by |
| `transaction_limits` | scope (GLOBAL/KYC_LEVEL/USER/MERCHANT), scope_id, type (PER_TXN/DAILY/MONTHLY), max_amount BIGINT, max_count |
| `audit_logs` 🔒 | actor_type, actor_id, action, entity_type, entity_id, before/after (**sensitive fields masked**), ip, request_id, created_at, **prev_hash + hash** (hash chain, so tampering is detectable) |

## 10. Infrastructure
| Table | Key columns / notes |
|---|---|
| `outbox_events` ✅ | aggregate_type, aggregate_id, event_type, payload, status (PENDING/PROCESSED/FAILED), attempts, next_attempt_at, processed_at. Indexed on (status, next_attempt_at). |
| `webhook_endpoints` | merchant_id, url (HTTPS only in live), **secret_encrypted** (needed to sign, so encrypted rather than hashed), enabled_events, status, livemode |
| ➕ `webhook_events` | event_id (unique, `evt_...`), merchant_id, type, payload, livemode. The same event is reused across retries. |
| `webhook_deliveries` | webhook_event_id, endpoint_id, attempt_no, response_status, duration_ms, next_retry_at, status |
| `notifications` | user_id, channel (EMAIL/SMS/IN_APP), template, status, sent_at, read_at. No OTP or secret is stored here. |

## 11. Administration
| Table | Key columns / notes |
|---|---|
| `system_settings` | key (unique), value (JSONB), description, is_secret (never returned by the API), updated_by, version |

---

## Summary of changes from the proposal

| Change | Why |
|---|---|
| ➖ `wallets` merged into `accounts.type` | Single source for account and balance data, fewer bugs |
| ✅ `mfa_totp`/`mfa_recovery_codes`/`mfa_failures`, ➕ `auth_tokens`, ✅ `login_attempts` | MFA, password reset or verification, brute-force protection |
| ➕ `invoice_items`, `subscription_plans` | Invoices need line items, subscriptions need plans |
| ➕ `webhook_events` | Stable event_id for retries and merchant dedupe |
| ➕ `api_request_logs` | Developer Portal analytics and debugging (Portals spec) |
| `kyc_requests.subject_type` | KYC works for both users and merchants |
| 🔒 Append-only + trigger + DB privilege | Ledger and audit can't be changed (Rule 04) |
| `audit_logs` hash chain | Tampering is detectable |
| Secrets hashed, PII encrypted and masked | Rules 02 and 12 |
| `livemode` everywhere merchant-facing | Sandbox and live never mix |
| `fee_bps` integer | No float percentages (Rule 03) |
| Partial unique index on succeeded payment | A payment can't succeed twice |
| Deferred debit = credit trigger | Rule 05 enforced in the DB too |

**Total: 43 tables** (proposal had 37: −1 `wallets`, +7 new).

## Separate DB roles (recommended)
- `finoak_migrator`: owns the schema and runs migrations only.
- `finoak_app`: the role the app uses. It has **no UPDATE/DELETE** on the 🔒 tables and no DDL.
- `finoak_readonly`: for reports and analytics.
