'use client';

import Link from 'next/link';
import { use, useRef, useState } from 'react';
import { JournalView } from '@/components/journal-view';
import { ReasonDialog } from '@/components/reason-dialog';
import { Badge, Button, Card, DateText, DetailList, ErrorBox, Loading, Money, Notice, PageHeader, ShortId } from '@/components/ui';
import { adminApi, newIdempotencyKey } from '@/lib/client/api';
import { useCan, useMe } from '@/lib/client/me-context';
import type { AdminTransaction, Journal, Party } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

function PartyText({ party }: { party: Party | null }) {
  if (party === null) {
    return <span className="text-muted">Sandbox reserve (virtual money)</span>;
  }
  return (
    <span>
      {party.holderName} · <span className="font-mono">{party.accountNumberMasked}</span> · {party.accountType}
    </span>
  );
}

export default function TransactionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const canReverse = useCan('transactions:reverse');
  const canLedger = useCan('ledger:read');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // एक dialog = एक Idempotency-Key: network retry पर पैसा दोबारा नहीं लौटेगा
  const keyRef = useRef<string>(newIdempotencyKey());
  const { data: tx, error, loading, reload } = useLoad(
    () => adminApi.get<AdminTransaction & { journal: Journal }>(`transactions/${id}`),
    [id],
  );

  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (loading || tx === null) {
    return <Loading />;
  }
  const involvesMe = tx.from?.userId === me.id || tx.to.userId === me.id;
  const reversible = tx.type === 'TRANSFER' && tx.status === 'COMPLETED';

  return (
    <>
      <PageHeader
        title={`${tx.type} · ${tx.id.slice(0, 8)}`}
        subtitle="Masked details only (Rule 12)"
        actions={
          canReverse && reversible ? (
            <Button
              kind="danger"
              disabled={involvesMe}
              onClick={() => {
                keyRef.current = newIdempotencyKey();
                setOpen(true);
              }}
            >
              {involvesMe ? 'Own account — cannot reverse' : 'Reverse transfer'}
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-4">
        {notice !== null && <Notice message={notice} />}
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <Money minor={tx.amountMinor} currency={tx.currency} className="text-3xl" />
            <Badge text={tx.status} />
          </div>
          <DetailList
            rows={[
              ['From', <PartyText key="f" party={tx.from} />],
              ['To', <PartyText key="t" party={tx.to} />],
              ['Note', tx.note ?? '—'],
              ['Initiated by', <Link key="i" className="text-blue" href={`/admin/users/${tx.initiatedBy}`}><ShortId id={tx.initiatedBy} /></Link>],
              ['Created', <DateText key="c" value={tx.createdAt} />],
              ['Updated', <DateText key="u" value={tx.updatedAt} />],
              [
                'Reverses',
                tx.reversesTransactionId === null ? '—' : <Link key="r" className="text-blue" href={`/admin/transactions/${tx.reversesTransactionId}`}>Open original</Link>,
              ],
              [
                'Reversed by',
                tx.reversedByTransactionId === null ? '—' : <Link key="rb" className="text-blue" href={`/admin/transactions/${tx.reversedByTransactionId}`}>Open reversal</Link>,
              ],
            ]}
          />
        </Card>
        {canLedger && <JournalView journal={tx.journal} currency={tx.currency} />}
      </div>
      <ReasonDialog
        open={open}
        title="Reverse this transfer?"
        description="A new REVERSAL journal moves the money back. The original entry is never edited (Rule 04). Fails if the receiver no longer has the balance."
        confirmLabel="Reverse"
        danger
        maxLength={140}
        onClose={() => setOpen(false)}
        onConfirm={async (reason) => {
          const reversal = await adminApi.post<AdminTransaction>(`transactions/${id}/reversals`, { reason: reason }, keyRef.current);
          setNotice(`Reversed. New reversal transaction ${reversal.id.slice(0, 8)}.`);
          await reload();
        }}
      />
    </>
  );
}
