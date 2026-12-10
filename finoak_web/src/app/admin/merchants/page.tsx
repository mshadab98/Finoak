'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge, Button, DateText, Dialog, Empty, ErrorBox, Field, Loading, Money, PageHeader, Table, Td, TextInput } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { formatBps } from '@/lib/client/money';
import { useCan } from '@/lib/client/me-context';
import type { Merchant } from '@/lib/client/types';
import { errorText, useLoad } from '@/lib/client/use-load';

export default function MerchantsPage() {
  const canManage = useCan('settlements:manage');
  const [open, setOpen] = useState(false);
  const { data, error, loading, reload } = useLoad(() => adminApi.get<Merchant[]>('merchants'), []);
  return (
    <>
      <PageHeader
        title="Merchants"
        subtitle="Settlement setup. Payments (Module 4) will credit each merchant's pending balance."
        actions={canManage ? <Button onClick={() => setOpen(true)}>New merchant</Button> : undefined}
      />
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.length === 0 && <Empty text="No merchants yet" />}
      {data !== null && data.length > 0 && (
        <Table headers={['Merchant', 'Fee', 'Pending', 'Available', 'Status', 'Created']}>
          {data.map((merchant) => (
            <tr key={merchant.id} className="hover:bg-paper/60">
              <Td>
                <Link className="font-bold text-blue" href={`/admin/merchants/${merchant.id}`}>
                  {merchant.displayName}
                </Link>
                <div className="text-xs text-muted">{merchant.legalName}</div>
              </Td>
              <Td>{formatBps(merchant.feeBps)}</Td>
              <Td><Money minor={merchant.pendingBalanceMinor} /></Td>
              <Td><Money minor={merchant.availableBalanceMinor} className="text-green" /></Td>
              <Td><Badge text={merchant.status} /></Td>
              <Td><DateText value={merchant.createdAt} /></Td>
            </tr>
          ))}
        </Table>
      )}
      <CreateMerchantDialog open={open} onClose={() => setOpen(false)} onCreated={reload} />
    </>
  );
}

function CreateMerchantDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => Promise<void> }) {
  const [ownerUserId, setOwnerUserId] = useState('');
  const [legalName, setLegalName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [feePercent, setFeePercent] = useState('2.00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** "2.5" → 250 bps — string से, float के बिना। */
  function toBps(text: string): number | null {
    const match = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(text.trim());
    if (match === null) {
      return null;
    }
    const whole = Number.parseInt(match[1], 10);
    const fraction = Number.parseInt((match[2] ?? '0').padEnd(2, '0'), 10);
    const bps = whole * 100 + fraction;
    return bps <= 1000 ? bps : null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const bps = toBps(feePercent);
    if (bps === null) {
      setError('Fee must be between 0 and 10%, with up to 2 decimals');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.post('merchants', { ownerUserId: ownerUserId.trim(), legalName: legalName, displayName: displayName, feeBps: bps });
      onClose();
      setOwnerUserId('');
      setLegalName('');
      setDisplayName('');
      await onCreated();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title="New merchant" onClose={busy ? () => undefined : onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error !== null && <ErrorBox message={error} />}
        <Field label="Owner user ID" hint="The owner needs FULL KYC. Copy the ID from the Users page.">
          <TextInput required value={ownerUserId} pattern="[0-9a-fA-F-]{36}" onChange={(event) => setOwnerUserId(event.target.value)} />
        </Field>
        <Field label="Legal name">
          <TextInput required minLength={2} maxLength={160} value={legalName} onChange={(event) => setLegalName(event.target.value)} />
        </Field>
        <Field label="Display name">
          <TextInput required minLength={2} maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </Field>
        <Field label="Platform fee (%)" hint="Stored as integer basis points (2.00% = 200). Max 10%.">
          <TextInput required inputMode="decimal" value={feePercent} onChange={(event) => setFeePercent(event.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create merchant'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
