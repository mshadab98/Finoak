# Finoak Web — Super Admin portal

Next.js admin console for the Finoak sandbox (virtual money only).

## Run
1. Backend running at `http://localhost:4000/api/v1` (set `TRUST_PROXY=loopback` in `backend/.env`).
2. `cp .env.example .env.local` (sets `BACKEND_URL`).
3. `npm install && npm run dev` → http://localhost:3000/login (admins only).

## Security
- Tokens live in httpOnly, SameSite=Strict cookies (BFF); the browser never sees them.
- Mutations require same Origin + `x-finoak-csrf` header.
- Login rate limited per IP; backend admin APIs rate limited per user (read 60/min, write 20/min, sensitive 10/min).
- Strict CSP and security headers.

## Checks
`npm run lint && npm test && npm run build`
