# Ledgoryx — Money Transfer Engine

How every money transfer works. **Mandatory design.** Any transfer code must follow this flow exactly. Related rules: 03, 04, 05, 06, 07, 08, 09, 10, 12, 13 in [CLAUDE.md](CLAUDE.md).

## Flow at a glance

```
Customer ──► [A] Request checks (no DB transaction yet)
               1. Authentication (JWT)
               2. Authorization + account ownership
               3. Request validation
               4. Idempotency check
               5. Quick pre-checks (fail fast)
          ──► [B] Atomic PostgreSQL transaction
               6. BEGIN
               7. Lock affected accounts (fixed order)
               8. Re-check balance, limits and status (after lock)
               9. Post journal (debit sender, credit receiver)
              10. Update cached balances
              11. Save transfer + idempotency result
              12. Write outbox event
              13. COMMIT  (or ROLLBACK everything)
          ──► [C] After commit
              14. Return response / receipt
              15. Background worker: notifications, webhooks
```

## [A] Before the transaction

**1. Authentication.** Verify the JWT access token (signature and expiry). A missing or invalid token returns 401.

**2. Authorization and account ownership (Rule 10).**
- The `fromAccountId` must belong to the logged-in user. Never trust a user id sent in the request body.
- The user must not be blocked and must have the required KYC level.
- Not the owner: return **404**, not 403, so other people's account ids are not revealed.

**3. Request validation (Rule 09).**
- `amount` is an integer in paise and greater than 0. No decimals, no floats (Rule 03).
- `fromAccountId` is not the same as `toAccountId`.
- Both accounts use the same currency.
- Unknown fields are rejected.

**4. Idempotency (Rule 06).** The client must send an `Idempotency-Key` header.
- Same key, same request, already completed: return the **saved response**. Never transfer again.
- Same key, **different** request (detected with a request hash): return **409 Conflict**.
- Same key, still processing: return **409** (or 425) and ask the client to retry later.
- A **unique constraint** on `(user_id, idempotency_key)` in the DB is the final guard if two identical requests arrive at the same moment.

**5. Quick pre-checks (optional).** These read the balance and limits without a lock, only to reject obviously bad requests early. **These checks are not trusted.** The real checks happen in step 8 after locking.

## [B] Inside one atomic transaction (Rules 07, 08)

**6. BEGIN.** Use READ COMMITTED isolation plus row locks. Set `lock_timeout` and `statement_timeout` so a stuck lock fails fast instead of hanging.

**7. Lock affected accounts.**
- `SELECT ... FROM accounts WHERE id IN (...) FOR UPDATE`
- Always lock in **sorted order of account id**. This prevents deadlocks when A→B and B→A happen at the same time.

**8. Re-check after the lock.** This is the real protection against double spending.
- Both accounts are still active and not frozen.
- Sender balance is at least the amount.
- Daily and per-transaction limits are still respected. Count today's total inside this transaction.
- If anything fails: **ROLLBACK** and return a clear error, such as 422 Insufficient Balance.

**9. Post the journal (Rules 04, 05).** The ledger is the **source of truth**.
- One `journal_entry` row with type TRANSFER and a reference to the transfer.
- Two `ledger_lines`: **debit** the sender account and **credit** the receiver account, for the same amount.
- Total debit = total credit, enforced in code **and** by a DB constraint or trigger.
- Ledger rows are insert-only. They are never updated or deleted.

**10. Update cached balances.**
- `accounts.balance` is only a fast-read copy of the ledger.
- Update it in the **same** transaction: sender minus amount, receiver plus amount.
- A DB `CHECK (balance >= 0)` is the last safety net.

**11. Save the transfer record and the idempotency result.**
- `transfers` row with status COMPLETED, amount, both accounts and the journal id.
- The idempotency record stores the final response that step 4 will replay.

**12. Write the outbox event.** Insert a `TransferCompleted` row into the `outbox` table in the **same transaction**. The event is saved only if the money actually moved.

**13. COMMIT.** Everything is saved together, or nothing is (atomic). Any error before COMMIT means ROLLBACK: no money moves, no journal entry, no event.

## [C] After the commit

**14. Response / receipt.** Return the transfer id, status, amount and new balance. The receipt is built from the committed data.

**15. Background worker (outbox processor).**
- Reads pending outbox rows and sends notifications (email/SMS/in-app) and webhooks (signed, Rule 14).
- Retries safely and marks each row as processed. Each event is handled once, even if it is retried.
- **No notification or webhook is ever sent from inside the money transaction.** If sending fails, the money has still moved correctly and the worker retries.

## Must never happen

- A float used for money (Rule 03).
- A balance check done only before the lock.
- Locks taken in random order (risk of deadlock).
- A balance changed without a journal entry, or a journal entry without a balance change.
- A ledger row updated or deleted (Rule 04).
- A notification, webhook or external call made inside the transaction.
- Account numbers, tokens or amounts with personal data written to logs (Rule 12).

## Required tests (Rules 13, 18)

- A normal transfer: balances are correct and the journal is balanced.
- Insufficient balance: rejected and nothing changes.
- Transfer from someone else's account: rejected.
- Same idempotency key sent twice: only **one** transfer happens.
- Same key with a different body: 409.
- **Concurrency:** 50 parallel transfers from one account never push the balance below 0, and the total money in the system does not change.
- A→B and B→A in parallel: no deadlock.
- An error in the middle of the transaction: full rollback, no partial data.
- Outbox: an event exists only for committed transfers.
