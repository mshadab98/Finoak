import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';

/** Journal की एक line जो post करनी है। amount = paise, BigInt (Rule 03)। */
export interface PostingLine {
  ledgerAccountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: bigint;
}

/** एक पूरा journal। */
export interface JournalPosting {
  type: 'DEPOSIT' | 'TRANSFER' | 'REVERSAL' | 'SETTLEMENT';
  /** REVERSAL हो तो किस journal को उल्टा कर रहे हैं। */
  reversesEntryId?: string;
  referenceType: string;
  referenceId: string;
  description: string;
  /** null = system job (जैसे रोज़ का settlement)। */
  createdBy: string | null;
  currency: string;
  lines: PostingLine[];
}

/** Post होने के बाद हर ledger account का नया balance। */
export interface PostingResult {
  journalEntryId: string;
  balancesAfter: Map<string, bigint>;
}

/**
 * Double-entry ledger में journal post करना — पैसे का असली हिसाब यहीं है।
 *
 * नियम:
 *  - Caller पहले से transaction में हो और ledger accounts FOR UPDATE से lock कर चुका हो।
 *  - Code में जाँच: कम से कम 2 lines, हर amount > 0, कुल DEBIT = कुल CREDIT (Rule 05)।
 *    DB का deferred trigger COMMIT पर यही दोबारा जाँचता है (दूसरी दीवार)।
 *  - Rows सिर्फ INSERT होती हैं (Rule 04)।
 *  - Cached balance इसी transaction में बदलता है; customer का balance minus हुआ तो DB CHECK रोकता है।
 */
@Injectable()
export class LedgerService {
  async post(manager: EntityManager, posting: JournalPosting): Promise<PostingResult> {
    checkBalanced(posting.lines);

    const journalEntryId = randomUUID();
    let reversesEntryId: string | null = null;
    if (posting.reversesEntryId !== undefined) {
      reversesEntryId = posting.reversesEntryId;
    }
    if (posting.type === 'REVERSAL' && reversesEntryId === null) {
      throw new Error('A reversal journal must name the journal it reverses');
    }
    await manager.query(
      `INSERT INTO journal_entries
         (id, type, reference_type, reference_id, description, created_by, reverses_entry_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        journalEntryId,
        posting.type,
        posting.referenceType,
        posting.referenceId,
        posting.description,
        posting.createdBy,
        reversesEntryId,
      ],
    );

    const balancesAfter = new Map<string, bigint>();
    for (const line of posting.lines) {
      // ASSET/EXPENSE का balance DEBIT से बढ़ता है; बाकी (LIABILITY...) का CREDIT से
      const updated: unknown = await manager.query(
        `UPDATE ledger_accounts
            SET balance = balance + CASE
                  WHEN (type IN ('ASSET', 'EXPENSE')) = ($2 = 'DEBIT') THEN $3::bigint
                  ELSE -($3::bigint)
                END,
                version = version + 1,
                updated_at = now()
          WHERE id = $1 AND currency = $4
          RETURNING balance::text AS balance`,
        [line.ledgerAccountId, line.direction, line.amount.toString(), posting.currency],
      );
      const updatedRows = firstResultRows<{ balance: string }>(updated);
      if (updatedRows.length !== 1) {
        throw new Error('Ledger account missing or currency mismatch');
      }
      const balanceAfter = updatedRows[0].balance;

      await manager.query(
        `INSERT INTO ledger_entries
           (journal_entry_id, ledger_account_id, direction, amount, currency, balance_after)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          journalEntryId,
          line.ledgerAccountId,
          line.direction,
          line.amount.toString(),
          posting.currency,
          balanceAfter,
        ],
      );
      balancesAfter.set(line.ledgerAccountId, BigInt(balanceAfter));
    }

    return { journalEntryId: journalEntryId, balancesAfter: balancesAfter };
  }
}

/** Code वाली जाँच: lines ठीक हैं और debit = credit। गलत हो तो Error (transaction rollback)। */
export function checkBalanced(lines: PostingLine[]): void {
  if (lines.length < 2) {
    throw new Error('A journal needs at least two lines');
  }
  let totalDebit = 0n;
  let totalCredit = 0n;
  for (const line of lines) {
    if (line.amount <= 0n) {
      throw new Error('Ledger amounts must be positive');
    }
    if (line.direction === 'DEBIT') {
      totalDebit = totalDebit + line.amount;
    } else {
      totalCredit = totalCredit + line.amount;
    }
  }
  if (totalDebit !== totalCredit) {
    throw new Error('Journal is not balanced');
  }
}

/** UPDATE ... RETURNING पर TypeORM कभी [rows, count] देता है, कभी सिर्फ rows। */
function firstResultRows<T>(result: unknown): T[] {
  if (
    Array.isArray(result) &&
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number'
  ) {
    return result[0] as T[];
  }
  return result as T[];
}
