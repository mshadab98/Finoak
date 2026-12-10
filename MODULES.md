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

## 3. Core Financial Engine
- 🟡 Double-Entry Ledger (core posting + DB balance/append-only triggers built in Module 2)
- 🟡 Transactions (DEPOSIT, TRANSFER types done)
- 🟡 Idempotency (users/me money endpoints done)
- ⬜ Reconciliation
- ⬜ Settlements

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
