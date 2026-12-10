'use client';

import Link from 'next/link';
import { use } from 'react';
import { Badge, Card, DateText, DetailList, ErrorBox, Loading, Money, PageHeader, ShortId, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { Settlement } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

type Detail = Settlement & { items: { ledgerEntryId: string; direction: string; amountMinor: string }[] };

export default function SettlementDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, reload } = useLoad(() => adminApi.get<Detail>(`settlements/${id}`), [id]);
  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (data === null) {
    return <Loading />;
  }
  return (
    <>
      <PageHeader
        title={`Settlement ${data.id.slice(0, 8)}`}
        subtitle={`Cutoff ${new Date(data.periodEnd).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`}
        actions={
          <Link className="text-sm font-bold text-blue" href={`/admin/ledger/journals/${data.journalEntryId}`}>
            Open journal
          </Link>
        }
      />
      <div className="space-y-4">
        <Card>
          <DetailList
            rows={[
              ['Merchant', <Link key="m" className="text-blue" href={`/admin/merchants/${data.merchantId}`}><ShortId id={data.merchantId} /></Link>],
              ['Status', <Badge key="s" text={data.status} />],
              ['Gross (payments)', <Money key="g" minor={data.grossMinor} currency={data.currency} />],
              ['Refunds', <Money key="r" minor={data.refundsMinor} currency={data.currency} />],
              ['Platform fee', <Money key="f" minor={data.feesMinor} currency={data.currency} />],
              ['Net to merchant', <Money key="n" minor={data.netMinor} currency={data.currency} className="text-green" />],
              ['Trigger', <Badge key="t" text={data.trigger} />],
              ['Created', <DateText key="c" value={data.createdAt} />],
            ]}
          />
        </Card>
        <h2 className="text-base font-extrabold">Settled items ({data.items.length})</h2>
        <Table headers={['Ledger entry', 'Direction', 'Amount']}>
          {data.items.map((item) => (
            <tr key={item.ledgerEntryId}>
              <Td><ShortId id={item.ledgerEntryId} /></Td>
              <Td><Badge text={item.direction === 'CREDIT' ? 'PAYMENT' : 'REFUND'} /></Td>
              <Td><Money minor={item.amountMinor} currency={data.currency} /></Td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
