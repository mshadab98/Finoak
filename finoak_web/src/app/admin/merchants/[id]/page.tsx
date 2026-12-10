'use client';

import Link from 'next/link';
import { use, useRef, useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { SettlementsTable } from '@/components/settlements-table';
import { Badge, Button, Card, DateText, DetailList, Dialog, Empty, ErrorBox, Field, Loading, Money, Notice, PageHeader, ShortId, TextInput } from '@/components/ui';
import { adminApi, newIdempotencyKey } from '@/lib/client/api';
import { formatBps } from '@/lib/client/money';
import { useCan } from '@/lib/client/me-context';
import type { Merchant, Page, Settlement } from '@/lib/client/types';
import { errorText, useLoad } from '@/lib/client/use-load';

export default function MerchantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canManage = useCan('settlements:manage');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const merchant = useLoad(() => adminApi.get<Merchant>(`merchants/${id}`), [id]);
  const settlements = useLoad(() => adminApi.get<Page<Settlement>>('settlements', { merchantId: id, cursor: cursor, limit: 20 }), [id, cursor]);

  if (merchant.error !== null) {
    return <ErrorBox message={merchant.error} onRetry={merchant.reload} />;
  }
  if (merchant.data === null) {
    return <Loading />;
  }
  const m = merchant.data;
  return (
    <>
      <PageHeader
        title={m.displayName}
        subtitle={m.legalName}
        actions={canManage && m.status === 'ACTIVE' ? <Button onClick={() => setOpen(true)}>Settle now</Button> : undefined}
      />
      <div className="space-y-4">
        {notice !== null && <Notice message={notice} />}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <div className="text-xs font-bold uppercase text-muted">Pending (unsettled)</div>
            <Money minor={m.pendingBalanceMinor} className="mt-2 block text-2xl" />
          </Card>
          <Card>
            <div className="text-xs font-bold uppercase text-muted">Available (merchant account)</div>
            <Money minor={m.availableBalanceMinor} className="mt-2 block text-2xl text-green" />
          </Card>
          <Card>
            <div className="text-xs font-bold uppercase text-muted">Platform fee</div>
            <div className="mt-2 text-2xl font-extrabold">{formatBps(m.feeBps)}</div>
          </Card>
        </div>
        <Card>
          <DetailList
            rows={[
              ['Status', <Badge key="s" text={m.status} />],
              ['Owner', <Link key="o" className="text-blue" href={`/admin/users/${m.ownerUserId}`}><ShortId id={m.ownerUserId} /></Link>],
              ['Settlement account', <span key="a" className="font-mono">{m.settlementAccountNumberMasked}</span>],
              ['Pending ledger', <Link key="p" className="text-blue" href={`/admin/ledger/${m.pendingLedgerAccountId}`}><ShortId id={m.pendingLedgerAccountId} /></Link>],
              ['Created', <DateText key="c" value={m.createdAt} />],
              ['Schedule', 'Daily at 00:30 IST (T+1)'],
            ]}
          />
        </Card>
        <h2 className="pt-2 text-base font-extrabold">Settlements</h2>
        {settlements.error !== null && <ErrorBox message={settlements.error} onRetry={settlements.reload} />}
        {settlements.data !== null && settlements.data.items.length === 0 && <Empty text="No settlements yet" />}
        {settlements.data !== null && settlements.data.items.length > 0 && <SettlementsTable items={settlements.data.items} showMerchant={false} />}
        {settlements.data !== null && (
          <Pager
            hasPrevious={cursors.length > 1}
            nextCursor={settlements.data.nextCursor}
            onPrevious={() => setCursors(previousCursor(cursors).stack)}
            onNext={(next) => setCursors([...cursors, next])}
          />
        )}
      </div>
      <SettleDialog
        open={open}
        merchantId={id}
        onClose={() => setOpen(false)}
        onDone={async (settlement) => {
          setNotice(`Settled ${settlement.itemCount} item(s). Net paid to merchant: ${settlement.netMinor} paise.`);
          await Promise.all([merchant.reload(), settlements.reload()]);
        }}
      />
    </>
  );
}

function SettleDialog({
  open,
  merchantId,
  onClose,
  onDone,
}: {
  open: boolean;
  merchantId: string;
  onClose: () => void;
  onDone: (settlement: Settlement) => Promise<void>;
}) {
  const [cutoff, setCutoff] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // एक dialog = एक key (retry पर दोबारा settle नहीं)
  const keyRef = useRef(newIdempotencyKey());

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const body: { cutoff?: string } = {};
      if (cutoff !== '') {
        body.cutoff = new Date(cutoff).toISOString();
      }
      const settlement = await adminApi.post<Settlement>(`merchants/${merchantId}/settlements`, body, keyRef.current);
      keyRef.current = newIdempotencyKey();
      onClose();
      await onDone(settlement);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title="Settle now" onClose={busy ? () => undefined : onClose}>
      <p className="mb-4 text-sm text-muted">
        Moves unsettled pending money (payments − refunds − fee) into the merchant account in one balanced journal. Each entry can be settled only once.
      </p>
      {error !== null && (
        <div className="mb-3">
          <ErrorBox message={error} />
        </div>
      )}
      <Field label="Cutoff (optional)" hint="Settle entries created before this time. Empty = T+1 (today 00:00 IST).">
        <TextInput type="datetime-local" value={cutoff} max={new Date().toISOString().slice(0, 16)} onChange={(event) => setCutoff(event.target.value)} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button kind="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={confirm} disabled={busy}>
          {busy ? 'Settling…' : 'Settle'}
        </Button>
      </div>
    </Dialog>
  );
}
