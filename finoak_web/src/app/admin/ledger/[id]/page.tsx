'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { Badge, Card, DateText, DetailList, Empty, ErrorBox, Loading, Money, PageHeader, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { LedgerAccount, LedgerEntry } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function LedgerAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const { data, error, loading, reload } = useLoad(
    () =>
      adminApi.get<{ account: LedgerAccount; items: LedgerEntry[]; nextCursor: string | null }>(`ledger/accounts/${id}/entries`, {
        cursor: cursor,
        limit: 50,
      }),
    [id, cursor],
  );

  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (data === null) {
    return <Loading />;
  }
  const account = data.account;
  return (
    <>
      <PageHeader title={account.code} subtitle={account.name} />
      <Card className="mb-6">
        <DetailList
          rows={[
            ['Type', <Badge key="t" text={account.type} />],
            ['Balance (cached)', <Money key="b" minor={account.balanceMinor} currency={account.currency} />],
            ['Customer account', account.isCustomerAccount ? 'Yes (cannot go negative)' : 'No (system)'],
            ['Updated', <DateText key="u" value={account.updatedAt} />],
          ]}
        />
      </Card>
      {loading && <Loading />}
      {data.items.length === 0 && <Empty text="No entries yet" />}
      {data.items.length > 0 && (
        <Table headers={['When', 'Journal', 'Direction', 'Amount', 'Balance after']}>
          {data.items.map((entry) => (
            <tr key={entry.id}>
              <Td>
                <DateText value={entry.createdAt} />
              </Td>
              <Td>
                <Link className="text-blue" href={`/admin/ledger/journals/${entry.journalEntryId}`}>
                  <Badge text={entry.journalType} />
                </Link>
              </Td>
              <Td>
                <Badge text={entry.direction} />
              </Td>
              <Td>
                <Money minor={entry.amountMinor} currency={account.currency} />
              </Td>
              <Td>
                <Money minor={entry.balanceAfterMinor} currency={account.currency} className="font-normal" />
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Pager
        hasPrevious={cursors.length > 1}
        nextCursor={data.nextCursor}
        onPrevious={() => setCursors(previousCursor(cursors).stack)}
        onNext={(next) => setCursors([...cursors, next])}
      />
    </>
  );
}
