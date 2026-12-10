# Finoak — Module Roadmap

Work rule: **one module at a time.** A module is complete only when its code is done, all tests pass (Rule 18) and it is pushed. Only then move to the next module.

Status: ⬜ Not started · 🟡 In progress · ✅ Complete

## 1. Identity & Access Management
- ✅ Authentication
- ✅ Users
- ✅ Roles & Permissions
- ✅ Sessions & MFA
- ✅ KYC Verification

## 2. Digital Banking (✅ complete)
- ✅ Bank Accounts
- ✅ Digital Wallets (virtual Add Money)
- ✅ Beneficiaries (30 min cooling period)
- ✅ Money Transfers (internal, TRANSFER_ENGINE flow)
- ✅ Bank Statements (cursor pagination)

## 3. Core Financial Engine (✅ complete)
- ✅ Double-Entry Ledger (append-only + balanced-journal DB triggers, reversal journals, admin ledger views, trial balance)
- ✅ Transactions (DEPOSIT, TRANSFER, REVERSAL; customer history, admin list/detail, admin reversal with maker-checker)
- ✅ Idempotency (money + reversal endpoints, hourly cleanup of expired keys)
- ✅ Reconciliation (Ledger Health Monitor: daily 02:00 IST + on demand, mismatch records, alert via outbox)
- ✅ Settlements (engine: merchant pending → MERCHANT account minus fee, T+1 daily job + manual run with Idempotency-Key, each ledger entry settled only once; Module 4 payments will feed the pending ledger)

## 4. Payment Infrastructure
- ⬜ Payment Gateway & Checkout
- ⬜ Payment Links & QR
- ⬜ Refunds
- ⬜ Subscriptions
- ⬜ Invoices

## 5. Merchant & Developer Platform
- ⬜ Merchant Management
- ⬜ API Keys
- ⬜ Webhooks
- ⬜ Developer Sandbox & SDK

## 6. Security & Risk Management
- ⬜ Fraud Detection
- ⬜ Transaction Limits
- ⬜ Audit Logs

## 7. Communication & Analytics
- ⬜ Notifications
- ⬜ Reports & Analytics

## 8. Platform Administration
- ⬜ System Settings & Administration
