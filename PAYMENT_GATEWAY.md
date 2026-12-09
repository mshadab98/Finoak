# Ledgoryx — Payment Gateway Integration

How other websites and apps (for example a school ERP, an e-commerce store or any external app) accept payments through Ledgoryx. **Design only. Code comes later**, together with modules 4 and 5 in [MODULES.md](MODULES.md).

All money is virtual (Rule 16). Money movement follows [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md).

## The big picture

```
 External app (School ERP / e-commerce / any website)
   │
   │  Frontend: Ledgoryx JS SDK (publishable key pk_...)
   │  Backend:  Ledgoryx REST API (secret key sk_...)
   ▼
 1. Merchant BACKEND creates a Payment Intent  ──► Ledgoryx API
   ▼
 2. Customer is sent to the Hosted Checkout page (checkout.ledgoryx)
   ▼
 3. Customer logs in to Ledgoryx and pays (wallet / sandbox method)
   ▼
 4. Ledger posting (atomic, double-entry)
   ▼
 5. Customer redirected back to the merchant's return_url
   ▼
 6. Signed webhook  ──► Merchant backend (final, trusted confirmation)
   ▼
 7. Merchant marks the order as paid (for example, school fee paid)
```

## 1. Merchant onboarding
1. The merchant signs up and completes business KYC (dummy documents only, Rule 16).
2. The merchant receives API keys in the Developer Portal:
   - `pk_test_...` / `pk_live_...` is the **publishable** key, safe to use in the browser (JS SDK).
   - `sk_test_...` / `sk_live_...` is the **secret** key, for the merchant **backend only**.
   - `whsec_...` is the webhook signing secret.
3. The merchant registers their allowed `return_url` domains and their webhook URL.

**Key security:**
- Secret keys are stored **hashed** in our DB, like passwords. A key is shown once at creation and can be rotated or revoked at any time.
- Test keys only work in sandbox. Live keys only work in live mode. They never mix.
- Keys are never written to logs (Rule 12).

## 2. Create a Payment Intent (merchant backend → Ledgoryx)

```
POST /api/v1/payment-intents
Authorization: Bearer sk_test_xxx
Idempotency-Key: order_1234          ← required (Rule 06)

{ "amount": 150000,                  ← paise (₹1500.00), integer only (Rule 03)
  "currency": "INR",
  "merchant_order_id": "FEE-2026-001",
  "description": "School fee - Term 1",
  "return_url": "https://school.example/payment/return",
  "metadata": { "student_id": "S-101" } }
```

Response: `{ id: "pi_...", status: "requires_payment", checkout_url, client_secret, expires_at }`

**Rules:**
- **Created only from the merchant backend with the secret key.** The browser never decides the amount, so a customer cannot change it.
- `return_url` must match one of the merchant's registered domains. This blocks redirects to fake sites.
- An intent **expires** after about 30 minutes if it is not paid.
- The same Idempotency-Key returns the same intent. A different body with the same key returns 409.

## 3. Hosted Checkout page
- The merchant redirects the customer to `checkout_url`, or opens it with the JS SDK:
  ```js
  const ledgoryx = Ledgoryx('pk_test_xxx');
  ledgoryx.redirectToCheckout({ clientSecret });
  ```
- The page shows the merchant name, the amount and the description, which are **read from our DB** and never taken from the URL.
- The customer logs in with their Ledgoryx account (plus MFA/OTP for larger amounts) and confirms.
- The card or bank details never touch the merchant's site. They never handle payment data.

## 4. Sandbox payments
- In test mode the checkout offers test outcomes: **success, insufficient balance, failure, timeout**.
- A sandbox payment uses test wallets and posts to a separate test ledger. **Test and live data never mix.**
- Developers can trigger webhook events and replay them from the Developer Portal.

## 5. Ledger posting (on payment)
This runs through the [TRANSFER_ENGINE.md](TRANSFER_ENGINE.md) flow inside one atomic transaction:

```
Debit   Customer wallet                ₹1500.00
Credit  Merchant pending balance       ₹1470.00
Credit  Ledgoryx fee revenue           ₹  30.00   (example 2% fee)
                                       ─────────
        Total debit = Total credit     (Rule 05)
```

- The payment intent becomes `succeeded`, and an outbox event is written in the same transaction.
- **Settlement** happens later. A settlement job moves the merchant's pending balance to their available balance (for example T+1), and that is also a journal entry.
- A **refund** is a new reversal journal entry. The original entry is never edited (Rule 04). A refund can never exceed the paid amount.

## 6. Return to the merchant site
- The customer is redirected to `return_url?payment_intent=pi_...`.
- ⚠️ **The redirect is NOT proof of payment.** Anyone can open that URL. The merchant must confirm through the webhook, or by calling `GET /payment-intents/:id` with the secret key.

## 7. Signed webhooks (Rule 14)
Events: `payment_intent.succeeded`, `payment_intent.failed`, `payment_intent.expired`, `refund.succeeded`, `settlement.completed`

Headers sent:
```
Ledgoryx-Signature: t=1765300000,v1=<HMAC-SHA256(whsec, t + "." + raw_body)>
Ledgoryx-Event-Id: evt_...
```

**The merchant must:**
1. Verify the HMAC signature using the **raw body** and a constant-time compare.
2. Reject the event if the timestamp is more than 5 minutes old. This blocks replay attacks.
3. Ignore an `event_id` it has already processed. Retries can send the same event again.
4. Reply 2xx quickly and do heavy work afterwards.

**Ledgoryx side:**
- Webhooks are sent by a background worker from the outbox. They are never sent inside the money transaction.
- Failed deliveries are retried with exponential backoff (for example 1m, 5m, 30m, 2h, 6h, up to 24h), then marked as failed.
- Every delivery attempt is logged and visible in the Developer Portal (webhook logs). Manual resend is possible.

## Payment Intent states
```
requires_payment ──► processing ──► succeeded ──► (refunded / partially_refunded)
        │                 └──────► failed
        ├──► canceled  (merchant cancels)
        └──► expired   (time limit passed)
```
A `succeeded` intent can never go back to another state. Only a refund, which is a new record, reverses money.

## Merchant APIs (secret key)
| API | Purpose |
|---|---|
| `POST /payment-intents` | Create an intent |
| `GET /payment-intents/:id` | Check status (trusted) |
| `POST /payment-intents/:id/cancel` | Cancel before it is paid |
| `POST /refunds` | Full or partial refund (Idempotency-Key required) |
| `GET /settlements` | Settlement reports |
| `POST /payment-links` | Shareable link / QR (it creates an intent when opened) |

## Security checklist
- Secret key used only on the server. The browser only gets the publishable key and the `client_secret`.
- Amount and currency are fixed on the server when the intent is created.
- The `return_url` domain is allowlisted, and only HTTPS is allowed in live mode.
- Every API call is scoped to its merchant. Merchant A can never see merchant B's data (Rule 10).
- Rate limits are applied per API key.
- No card or bank data and no keys appear in logs (Rule 12).
- Only virtual money is used, with no real payment processor (Rules 16, 17).

## Required tests (Rules 13, 18)
- Create an intent, pay in sandbox, and check that the ledger is balanced (customer, merchant and fee) and the webhook is sent.
- Pay the same intent twice: only one charge happens.
- An amount change attempted from the browser has no effect.
- A webhook with a wrong signature or an old timestamp is rejected by the SDK verify helper.
- An expired or canceled intent cannot be paid.
- A refund larger than the paid amount is rejected. A refund creates a reversal entry.
- Merchant A cannot read merchant B's intents.
- A test key cannot touch live data.
