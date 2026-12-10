# Finoak — System Architecture

![Finoak architecture](docs/architecture.svg)

> Digital Banking & Payment Infrastructure Platform

**Status:** Proposed architecture; implementation in progress.  
**Mode:** Sandbox only — virtual funds and synthetic identities.  
**Architecture:** Modular monolith first.  
**Budget:** Zero-cost local development; external free tiers are optional and subject to limits.

## 1. System overview

Finoak simulates banking, wallets, merchant payments and developer integrations. It does not connect to real banking rails or process real money, card details or identity documents.

```mermaid
flowchart TD
    C[Customer Portal] --> WEB[Next.js Web Application]
    M[Merchant Portal] --> WEB
    A[Admin Portal] --> WEB
    D[Developer Portal] --> WEB
    WEB --> API[NestJS REST API v1]
    EXT[External Apps and SDK] --> API
    API --> IAM[Identity and Access]
    API --> BANK[Accounts and Wallets]
    API --> PAY[Payments and Merchants]
    API --> RISK[Risk and Administration]
    BANK --> LEDGER[Double-Entry Ledger]
    PAY --> LEDGER
    LEDGER --> PG[(PostgreSQL)]
    IAM --> PG
    RISK --> PG
    API --> REDIS[(Redis)]
    PG --> OUT[Transactional Outbox Relay]
    OUT --> Q[BullMQ Workers]
    REDIS --- Q
    Q --> WH[Signed Webhooks]
    Q --> NOTIFY[Notifications]
    WH --> EXT
```

## 2. Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Node.js, NestJS, TypeScript, ESM |
| Database | PostgreSQL, TypeORM, migrations |
| Authentication | JWT, bcrypt, rotating refresh tokens |
| Cache and queues | Redis, BullMQ (later phase) |
| Realtime | Socket.IO (optional) |
| API documentation | Swagger / OpenAPI |
| Testing | Vitest, integration and end-to-end tests |
| DevOps | Docker, GitHub Actions |
| Observability | Structured logs, metrics, OpenTelemetry (planned) |

Kafka, microservices and AI integrations are optional extensions, not initial dependencies.

## 3. Backend module catalog

These 30 logical modules (see [MODULES.md](MODULES.md)) are proposed; several may share a NestJS module initially.

| Domain | Modules |
|---|---|
| Identity | Authentication, Users, Roles & Permissions, Sessions & MFA, KYC Verification |
| Banking | Bank Accounts, Digital Wallets, Beneficiaries, Money Transfers, Bank Statements |
| Financial engine | Double-Entry Ledger, Transactions, Idempotency, Reconciliation, Settlements |
| Payments | Payment Gateway & Checkout, Payment Links & QR, Refunds, Subscriptions, Invoices |
| Merchant and developer | Merchant Management, API Keys, Webhooks, Developer Sandbox & SDK |
| Risk | Fraud Detection, Transaction Limits, Audit Logs |
| Communication | Notifications, Reports & Analytics |
| Administration | System Settings & Administration |

## 4. Frontend portals

- **Customer:** balances, wallets, beneficiaries, transfers, statements, mock KYC.
- **Merchant:** payment collection, links, invoices, refunds, settlements, analytics.
- **Admin:** users, merchant oversight, mock KYC approvals, fraud alerts, audit and settings.
- **Developer:** API keys, documentation, sandbox checkout, webhook logs, SDK and debugging.

Platform roles: `CUSTOMER`, `MERCHANT`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`. Inside a merchant, access comes from `merchant_members.role` (`OWNER`, `ADMIN`, `DEVELOPER`, `VIEWER`) — so "developer" is a merchant-scoped role, not a global one. Permissions and resource ownership must be checked server-side. Merchant data must be scoped to the authorized merchant.

## 5. Financial engine

```mermaid
flowchart TD
    A[Transfer request with idempotency key] --> B[Authenticate and authorize]
    B --> C[Validate amount currency and request]
    C --> D[Begin database transaction]
    D --> E[Reserve idempotency key and lock accounts in stable order]
    E --> F{Balance and limits valid?}
    F -->|No| R[Rollback and return error]
    F -->|Yes| G[Post balanced debit and credit entries]
    G --> H[Update balance projection and write outbox event]
    H --> I[Commit]
    I --> J[Return receipt]
    I --> K[Relay outbox event asynchronously]
```

### Financial invariants

- Mandatory flow details: [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md). Merchant integration: [PAYMENT_GATEWAY.md](PAYMENT_GATEWAY.md).
- Store monetary amounts as integer minor units using PostgreSQL BIGINT; use bigint or strings in TypeScript and strings at JSON boundaries. Never use floating-point arithmetic for money.
- Every posted journal must balance per currency. Ledger entries are append-only; corrections use compensating entries.
- Journal posting, balance projection, idempotency record and outbox event must commit atomically.
- Recheck available balance and applicable limits inside the transaction. Prevent double spending with database locking or equivalent concurrency controls.
- Scope idempotency keys to the authenticated actor and operation; reject conflicting payloads and replay completed responses safely.
- PostgreSQL is the financial source of truth. Redis is not the authoritative balance store.
- Reconcile balance projections against ledger entries; investigate mismatches rather than silently editing history.
- Enforce financial invariants through database constraints and controlled posting operations, with concurrency tests.

## 6. Merchant payment flow

```mermaid
sequenceDiagram
    participant App as Merchant Backend
    participant API as Finoak API
    participant UI as Hosted Checkout
    participant DB as PostgreSQL Ledger
    participant W as Webhook Worker
    App->>API: Create payment intent with idempotency key
    API-->>App: Intent ID and checkout URL
    App->>UI: Redirect customer
    UI->>API: Confirm simulated payment
    API->>DB: Atomic payment and ledger posting
    DB-->>API: Commit
    API-->>UI: Payment result
    DB->>W: Committed outbox event via relay
    W->>App: Signed payment webhook
    App-->>W: Acknowledge delivery
```

Example sandbox integrations: School ERP fees and Nukkad.in paid listings. Secret API keys stay on merchant servers. Webhook receivers verify signatures and deduplicate event IDs; delivery retries use backoff. Refunds and settlements use controlled state transitions and ledger postings.

## 7. Database model (summary)

| Domain | Tables |
|---|---|
| Identity | users, roles, permissions, user_roles, role_permissions, sessions |
| KYC | kyc_requests, kyc_documents |
| Banking | accounts (`type`: SAVINGS / WALLET / MERCHANT), beneficiaries |
| Ledger | ledger_accounts, journal_entries, ledger_entries, transactions, idempotency_keys |
| Payments | payment_intents, payments, payment_links, refunds |
| Merchant | merchants, merchant_members, api_keys |
| Billing | invoices, subscriptions |
| Settlement | settlements, settlement_items, reconciliation_records |
| Security | fraud_rules, fraud_alerts, transaction_limits, audit_logs |
| Infrastructure | webhook_endpoints, webhook_deliveries, outbox_events, notifications |
| Administration | system_settings |

Use UUID identifiers, snake_case database names, camelCase TypeScript properties, timestamptz timestamps, foreign keys and appropriate indexes. Use migrations only; `synchronize: false`. Final tables (43), columns and constraints are in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md); `wallets` is merged into `accounts.type`.

## 8. Repository structure

```text
finoak/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── common/
│   │   ├── database/
│   │   │   ├── entities/
│   │   │   ├── migrations/
│   │   │   └── seeds/
│   │   ├── modules/
│   │   ├── app.module.ts
│   │   └── main.ts
│   └── test/
├── finoak_web/               # Super Admin web portal (Next.js BFF)
├── docs/
├── ARCHITECTURE.md
├── MODULES.md                # module roadmap + status
├── DATABASE_SCHEMA.md
├── TRANSFER_ENGINE.md
├── PAYMENT_GATEWAY.md
├── PORTALS.md
├── UNIQUE_FEATURES.md
├── README.md
└── CLAUDE.md
```

Feature modules own their controllers, services, DTOs and entities as appropriate. Controllers remain thin; financial business logic belongs in domain services. Cross-module operations use explicit service interfaces rather than unrestricted repository access.

## 9. Security and API standards

- Validate environment variables at startup; never commit secrets or real personal data.
- Validate DTOs, reject unexpected properties, enforce ownership and least privilege.
- Use short-lived access tokens, hashed rotating refresh tokens, session revocation and secure password hashing.
- Apply rate limiting, Helmet, restricted CORS and TLS for deployed environments.
- If cookie authentication is introduced, implement appropriate CSRF protection.
- Never log credentials, tokens, sensitive identity data or raw financial secrets.
- Use `/api/v1`, consistent JSON response/error contracts and appropriate HTTP status codes.
- Restrict Swagger to development or explicitly authorized environments.
- Mock KYC and fraud signals; do not claim regulatory compliance or production banking readiness.

### API contract

- Use plural kebab-case resources, e.g. `/api/v1/payment-intents`, and explicit action routes for state transitions, e.g. `POST /api/v1/transfers/:id/reverse`.
- List endpoints use `limit` (default 20, maximum 100) and an opaque cursor with stable ordering; return `items` and `nextCursor`.
- Preserve the existing success envelope (`success`, `statusCode`, `data`, `timestamp`). Extend errors with stable `code` and `requestId` (TODO: not yet in the current `HttpExceptionFilter`); never expose internal errors. Use 400 for invalid input, 401 for unauthenticated, 403 for forbidden, 404 for missing resources, 409 for conflicts, 429 for throttling and 500 for unexpected failures.
- Require `Idempotency-Key` for money-moving POST requests. Scope by actor, merchant where applicable, and operation; compare canonical payload hashes. Return the stored result for matching completed requests and 409 for conflicting or in-progress requests. Persist financial idempotency records with the transaction.
- Generate a server-side request ID and return it in `X-Request-Id`; propagate it through logs and outbox events. Do not log secrets. Expose the header through CORS when needed.

### Module boundaries

```text
src/modules/
  auth/
  users/
  roles/
  accounts/
  wallets/
  ledger/
  transfers/
  payments/
  merchants/
  webhooks/
  ...
```

Each feature owns its `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, `entities/` and tests as needed. Keep migrations centralized in `src/database/migrations`. Modules export narrow public services or contracts; never import another module's private repositories. Cross-module synchronous financial operations share the same transaction manager through explicit service contracts. Asynchronous effects use domain events and the outbox. Avoid circular dependencies; controllers must not post ledger entries directly.

### Frontend architecture

One Next.js App Router application with TypeScript, Tailwind CSS and shadcn/ui. Use route groups and separate layouts for `/customer`, `/merchant`, `/admin` and `/developer`, plus public checkout and authentication routes. Share UI primitives and API client code; keep feature-specific state isolated. Frontend route guards improve UX only; backend authorization is authoritative.

### Background worker architecture (planned)

Run the API and worker as separate processes from the same backend codebase. The API commits financial changes and an outbox row in one PostgreSQL transaction. A relay claims pending rows using a short transaction and expiring lease, publishes jobs to BullMQ with stable event IDs, and marks rows published only after enqueue succeeds. Recover expired leases and retry with backoff. Duplicate delivery is possible: consumers must be idempotent using durable event IDs. Workers handle signed webhooks, notifications and reconciliation jobs; exhausted retries are retained for investigation and controlled replay. Redis is transport (and API rate-limit counters), not the financial source of truth. Transaction limits are always checked in PostgreSQL inside the money transaction, never only in Redis. Do not introduce Redis until the relevant module is implemented.

## 10. Testing and operational reliability

Test authentication, permission boundaries, cross-merchant isolation, balanced journals, concurrent transfers, insufficient funds, duplicate requests, rollback, refunds, reconciliation and webhook retries. Use isolated test databases and synthetic data. Review migrations before execution. Monitor queue failures, database errors and ledger discrepancies. Use backups and test restoration before any persistent deployment.

## 11. Differentiating features (planned)

1. Visual Money Flow.
2. Transaction Replay Lab — isolated simulation, never duplicate live postings.
3. Fraud Simulation Lab.
4. Ledger Health Monitor.
5. AI Transaction Investigator — optional, sanitized data only.
6. Developer Playground.

## 12. Development sequence

1. Foundation: configuration, PostgreSQL, validation, Swagger, migrations.
2. Identity: users, roles, permissions, authentication, sessions, mock KYC.
3. Accounts, wallets and double-entry ledger foundation.
4. Atomic transfers, idempotency, statements and reconciliation.
5. Merchant payments, checkout, refunds and settlements.
6. Risk, audit, outbox, queues, webhooks and SDK.
7. Four frontend portals.
8. Integration testing, observability, Docker and deployment.

Subscriptions, advanced analytics and AI are later enhancements. Implement and test the ledger before enabling money movement.

## 13. Architecture governance

This document describes the intended design, not a claim that every feature exists. Update it when architectural decisions change. Record implementation progress in MODULES.md, setup instructions in README.md and agent-specific instructions in CLAUDE.md (and backend/AGENTS.md). Do not introduce paid services, real payment processing or major architecture changes without project-owner approval.
