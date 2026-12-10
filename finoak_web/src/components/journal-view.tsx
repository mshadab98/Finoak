'use client';

import Link from 'next/link';
import { Badge, Card, DateText, Money } from './ui';
import type { Journal } from '@/lib/client/types';

/** Journal की lines — कौन सा पैसा किस ledger account से कहाँ गया (Visual Money Flow)। */
export function JournalView({ journal, currency }: { journal: Journal; currency: string }) {
  const balanced = journal.totalDebitMinor === journal.totalCreditMinor;
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold">Journal · {journal.type}</h2>
          <p className="text-xs text-muted">
            {journal.description} · <DateText value={journal.createdAt} />
          </p>
        </div>
        <Badge text={balanced ? 'BALANCED' : 'UNBALANCED'} />
      </div>
      <div className="space-y-2">
        {journal.lines.map((line, index) => (
          <div key={`${line.ledgerAccountId}-${index}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3">
            <div className="flex items-center gap-3">
              <Badge text={line.direction} />
              <Link href={`/admin/ledger/${line.ledgerAccountId}`} className="font-mono text-xs font-bold text-blue">
                {line.ledgerAccountCode}
              </Link>
              <span className="text-xs text-muted">{line.ledgerAccountType}</span>
            </div>
            <div className="text-right">
              <Money minor={line.amountMinor} currency={currency} />
              <div className="text-xs text-muted">
                balance after <Money minor={line.balanceAfterMinor} currency={currency} className="font-normal" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-6 text-sm">
        <span>
          Debits <Money minor={journal.totalDebitMinor} currency={currency} />
        </span>
        <span>
          Credits <Money minor={journal.totalCreditMinor} currency={currency} />
        </span>
      </div>
      {(journal.reversesEntryId !== null || journal.reversedByEntryId !== null) && (
        <p className="mt-3 text-xs text-muted">
          {journal.reversesEntryId !== null && <>Reverses journal {journal.reversesEntryId.slice(0, 8)}. </>}
          {journal.reversedByEntryId !== null && <>Reversed by journal {journal.reversedByEntryId.slice(0, 8)}.</>}
        </p>
      )}
    </Card>
  );
}
