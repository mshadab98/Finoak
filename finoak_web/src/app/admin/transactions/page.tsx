'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { Badge, DateText, Empty, ErrorBox, Loading, Money, PageHeader, Select, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { AdminTransaction, Page } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

function TransactionsList() {
  const params = useSearchParams();
  const accountId = params.get('accountId') ?? undefined;
  const userId = params.get('userId') ?? undefined;
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const { data, error, loading, reload } = useLoad(
    () =>
      adminApi.get<Page<AdminTransaction>>('transactions', {
        type: type,
        status: status,
        accountId: accountId,
        userId: userId,
        cursor: cursor,
        limit: 30,
      }),
    [type, status, accountId, userId, cursor],
  );

  return (
    <>
      <PageHeader title="Transactions" subtitle="Monitor every money movement. Open one to see its journal or reverse a transfer." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-48">
          <Select
            value={type}
            onChange={(value) => {
              setCursors([undefined]);
              setType(value);
            }}
            options={[
              { value: '', label: 'All types' },
              { value: 'DEPOSIT', label: 'Add money' },
              { value: 'TRANSFER', label: 'Transfer' },
              { value: 'REVERSAL', label: 'Reversal' },
            ]}
          />
        </div>
        <div className="w-48">
          <Select
            value={status}
            onChange={(value) => {
              setCursors([undefined]);
              setStatus(value);
            }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'REVERSED', label: 'Reversed' },
              { value: 'FAILED', label: 'Failed' },
            ]}
          />
        </div>
        {(accountId !== undefined || userId !== undefined) && (
          <Link href="/admin/transactions" className="self-center text-sm font-bold text-blue">
            Clear account filter
          </Link>
        )}
      </div>
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.items.length === 0 && <Empty text="No transactions" />}
      {data !== null && data.items.length > 0 && (
        <Table headers={['When', 'Type', 'From', 'To', 'Amount', 'Status']}>
          {data.items.map((tx) => (
            <tr key={tx.id} className="hover:bg-paper/60">
              <Td>
                <Link href={`/admin/transactions/${tx.id}`} className="font-semibold text-blue">
                  <DateText value={tx.createdAt} />
                </Link>
              </Td>
              <Td>
                <Badge text={tx.type} />
              </Td>
              <Td>
                {tx.from === null ? (
                  <span className="text-muted">Sandbox reserve</span>
                ) : (
                  <>
                    {tx.from.holderName} <span className="font-mono text-xs text-muted">{tx.from.accountNumberMasked.slice(-4)}</span>
                  </>
                )}
              </Td>
              <Td>
                {tx.to.holderName} <span className="font-mono text-xs text-muted">{tx.to.accountNumberMasked.slice(-4)}</span>
              </Td>
              <Td>
                <Money minor={tx.amountMinor} currency={tx.currency} />
              </Td>
              <Td>
                <Badge text={tx.status} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {data !== null && (
        <Pager
          hasPrevious={cursors.length > 1}
          nextCursor={data.nextCursor}
          onPrevious={() => setCursors(previousCursor(cursors).stack)}
          onNext={(next) => setCursors([...cursors, next])}
        />
      )}
    </>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense>
      <TransactionsList />
    </Suspense>
  );
}
