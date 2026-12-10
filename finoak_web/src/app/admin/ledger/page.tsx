'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { Badge, Card, DateText, Empty, ErrorBox, Loading, Money, PageHeader, Select, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { LedgerAccount, Page, TrialBalance } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function LedgerPage() {
  const [type, setType] = useState('');
  const [customer, setCustomer] = useState('false');
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const trial = useLoad(() => adminApi.get<TrialBalance[]>('ledger/trial-balance'), []);
  const accounts = useLoad(
    () => adminApi.get<Page<LedgerAccount>>('ledger/accounts', { type: type, customer: customer, cursor: cursor, limit: 50 }),
    [type, customer, cursor],
  );

  return (
    <>
      <PageHeader title="Double-entry Ledger" subtitle="Read-only. Money changes only through balanced journals (Rules 04, 05)." />

      <h2 className="mb-3 text-base font-extrabold">Trial balance</h2>
      {trial.error !== null && <ErrorBox message={trial.error} onRetry={trial.reload} />}
      {trial.loading && trial.data === null && <Loading />}
      <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(trial.data ?? []).map((balance) => (
          <Card key={balance.currency}>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-extrabold">{balance.currency}</span>
              <Badge text={balance.balanced ? 'BALANCED' : 'UNBALANCED'} />
            </div>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="py-1 text-left">Type</th>
                  <th className="py-1 text-right">Debits</th>
                  <th className="py-1 text-right">Credits</th>
                  <th className="py-1 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {balance.rows.map((row) => (
                  <tr key={row.type}>
                    <td className="py-2 font-semibold">{row.type}</td>
                    <td className="py-2 text-right"><Money minor={row.debitMinor} currency={balance.currency} className="font-normal" /></td>
                    <td className="py-2 text-right"><Money minor={row.creditMinor} currency={balance.currency} className="font-normal" /></td>
                    <td className="py-2 text-right"><Money minor={row.balanceMinor} currency={balance.currency} /></td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right"><Money minor={balance.totalDebitMinor} currency={balance.currency} /></td>
                  <td className="py-2 text-right"><Money minor={balance.totalCreditMinor} currency={balance.currency} /></td>
                  <td className="py-2 text-right text-xs text-muted">diff {balance.equationDifferenceMinor}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">
              Generated <DateText value={balance.generatedAt} />
            </p>
          </Card>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-extrabold">Ledger accounts</h2>
        <div className="flex gap-3">
          <div className="w-44">
            <Select
              value={customer}
              onChange={(value) => {
                setCursors([undefined]);
                setCustomer(value);
              }}
              options={[
                { value: 'false', label: 'System accounts' },
                { value: 'true', label: 'Customer accounts' },
                { value: '', label: 'All' },
              ]}
            />
          </div>
          <div className="w-40">
            <Select
              value={type}
              onChange={(value) => {
                setCursors([undefined]);
                setType(value);
              }}
              options={[
                { value: '', label: 'All types' },
                { value: 'ASSET', label: 'Asset' },
                { value: 'LIABILITY', label: 'Liability' },
                { value: 'REVENUE', label: 'Revenue' },
                { value: 'EXPENSE', label: 'Expense' },
                { value: 'EQUITY', label: 'Equity' },
              ]}
            />
          </div>
        </div>
      </div>
      {accounts.error !== null && <ErrorBox message={accounts.error} onRetry={accounts.reload} />}
      {accounts.loading && accounts.data === null && <Loading />}
      {accounts.data !== null && accounts.data.items.length === 0 && <Empty text="No ledger accounts" />}
      {accounts.data !== null && accounts.data.items.length > 0 && (
        <Table headers={['Code', 'Name', 'Type', 'Balance', 'Updated']}>
          {accounts.data.items.map((account) => (
            <tr key={account.id} className="hover:bg-paper/60">
              <Td>
                <Link href={`/admin/ledger/${account.id}`} className="font-mono text-xs font-bold text-blue">
                  {account.code}
                </Link>
              </Td>
              <Td>{account.name}</Td>
              <Td>
                <Badge text={account.type} />
              </Td>
              <Td>
                <Money minor={account.balanceMinor} currency={account.currency} />
              </Td>
              <Td>
                <DateText value={account.updatedAt} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {accounts.data !== null && (
        <Pager
          hasPrevious={cursors.length > 1}
          nextCursor={accounts.data.nextCursor}
          onPrevious={() => setCursors(previousCursor(cursors).stack)}
          onNext={(next) => setCursors([...cursors, next])}
        />
      )}
    </>
  );
}
