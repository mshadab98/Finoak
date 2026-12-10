# Finoak — Virtual Banking Sandbox

A virtual banking and payment infrastructure sandbox built with NestJS, TypeScript, PostgreSQL and a planned Next.js frontend.

**Sandbox only:** virtual funds and synthetic identities. No real banking or payment processing. The project is under development; see [ARCHITECTURE.md](ARCHITECTURE.md) for planned modules and design.

## Local setup

Prerequisites: Node.js compatible with the backend package.json (the development environment uses Node 24), npm, PostgreSQL and Git.

```bash
cd backend
npm install
cp .env.example .env
```

Run these from the `backend` folder. Create a local PostgreSQL database using your existing local database role:

```bash
createdb finoak_db
```

If the database already exists, skip creation. Set the actual local credentials in `backend/.env`:

```env
NODE_ENV=development
PORT=4000
APP_NAME=Finoak
API_PREFIX=api/v1
FRONTEND_URL=http://localhost:3000
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=your_local_role
DB_PASSWORD=your_local_password
DB_DATABASE=finoak_db
```

Never commit `.env`. Use the actual local authentication configuration; a password may be unnecessary for some local installations.

Once the migration scripts and initial migration are present:

```bash
npm run migration:show
npm run migration:run
npm run start:dev
```

- API: http://localhost:4000/api/v1
- Swagger (development): http://localhost:4000/api/v1/docs

Port 5000 is avoided because macOS AirPlay Receiver uses it.

## Build and tests

```bash
npm run build
npm run test        # unit tests
npm run test:e2e    # end-to-end (needs local PostgreSQL)
npm run lint
```

Use an isolated database for database integration tests.

## Development status

✅ **Foundation complete:** config + env validation, PostgreSQL + TypeORM migrations, global validation, exception filter, response envelope, Helmet, CORS, rate limiting, Swagger, first migration (`system_settings`).

✅ **Authentication complete:** register, login, refresh-token rotation with theft detection, logout, `GET /auth/me`, global auth guard, account lockout, rate limits.

✅ **Users complete:** `GET/PATCH /users/me` (own profile only), `POST /users/me/password` (current password required, signs out all sessions).

✅ **Roles & Permissions complete:** roles CUSTOMER / MERCHANT / SUPPORT / ADMIN / SUPER_ADMIN, deny-by-default authorization, admin APIs under `/api/v1/admin` (users list/view/block/unblock, role grants).

**First super admin** (no API can create one, by design): register normally, then run from `backend/`:

```bash
npm run admin:grant-super -- you@example.com
```

✅ **Sessions & MFA complete:** TOTP authenticator (`/users/me/mfa`: status, enroll, confirm → one-time recovery codes, disable with password + code, regenerate codes), login asks for `mfaCode`/`recoveryCode` when enabled (`401 mfa_required`), and `/users/me/sessions` (list, revoke one, revoke all). Needs `MFA_ENCRYPTION_KEY` in `.env`.

✅ **KYC Verification complete:** `POST /users/me/kyc` (multipart: level, documentType, dummy `documentNumber` like `DUMMY-ABCD1234`, PDF/PNG/JPEG file ≤ 2 MB), `GET /users/me/kyc`; admin `/admin/kyc` (list, details with masked number, file download, approve, reject with reason). Permissions `kyc:read` (SUPPORT, ADMIN, SUPER_ADMIN) and `kyc:review` (ADMIN, SUPER_ADMIN); nobody reviews their own KYC. Needs `KYC_ENCRYPTION_KEY` in `.env`.

🎉 **Module 1 (Identity & Access) is complete.**

## Mobile app (Flutter)

[`finoak_app/`](finoak_app/) is the Flutter app for customers. It covers sign-in with two-step codes, identity (KYC) filing, security settings, signed-in devices and profile. It talks to every customer API built so far. See [finoak_app/README.md](finoak_app/README.md) for how to run it and for the security notes.

Next: **Module 2 — Bank Accounts** (see [MODULES.md](MODULES.md)). Redis, workers, frontend and payment modules are planned, not required for the initial local setup.

## Project docs

| File | Contents |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 18 strict development rules |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture |
| [MODULES.md](MODULES.md) | Module roadmap and status |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Database design |
| [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md) | Money transfer flow |
| [PAYMENT_GATEWAY.md](PAYMENT_GATEWAY.md) | Merchant integration |
| [PORTALS.md](PORTALS.md) | Frontend portals |
| [UNIQUE_FEATURES.md](UNIQUE_FEATURES.md) | Differentiating features |

## Engineering rules

Use migrations, never TypeORM synchronize. Use integer minor units for money, balanced append-only ledger postings, atomic transactions and backend authorization. Keep secrets out of source control and use synthetic data only. See [ARCHITECTURE.md](ARCHITECTURE.md) for module boundaries and API contracts.
