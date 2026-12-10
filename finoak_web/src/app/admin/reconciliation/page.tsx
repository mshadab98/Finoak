'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, DateText, Empty, ErrorBox, Loading, Notice, PageHeader, Select, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan } from '@/lib/client/me-context';
import type { ReconciliationRun } from '@/lib/client/types';
import { errorText, useLoad } from '@/lib/client/use-load';

export default function ReconciliationPage() {
  const canRun = useCan('reconciliation:manage');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(() => adminApi.get<ReconciliationRun[]>('reconciliation/runs', { status: status, limit: 50 }), [status]);

  async function runNow() {
    setBusy(true);
    setRunError(null);
    setNotice(null);
    try {
      const result = await adminApi.post<ReconciliationRun>('reconciliation/runs');
      setNotice(result.status === 'MATCHED' ? 'All checks matched — the books are healthy.' : `${result.mismatchCount} mismatch(es) found. Open the run to investigate.`);
      await reload();
    } catch (caught) {
      setRunError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Ledger Health Monitor"
        subtitle="Runs daily at 02:00 IST. Checks balances vs entries, journal balance, total money, transactions and settlements."
        actions={
          canRun ? (
            <Button onClick={runNow} disabled={busy}>
              {busy ? 'Running…' : 'Run checks now'}
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 space-y-3">
        {notice !== null && <Notice message={notice} />}
        {runError !== null && <ErrorBox message={runError} />}
      </div>
      <div className="mb-4 w-48">
        <Select
          value={status}
          onChange={setStatus}
          options={[
            { value: '', label: 'All runs' },
            { value: 'MATCHED', label: 'Matched' },
            { value: 'MISMATCH', label: 'Mismatch' },
          ]}
        />
      </div>
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.length === 0 && <Empty text="No runs yet" />}
      {data !== null && data.length > 0 && (
        <Table headers={['Started', 'Trigger', 'Status', 'Mismatches', 'Accounts', 'Journals', 'Transactions']}>
          {data.map((run) => (
            <tr key={run.id} className="hover:bg-paper/60">
              <Td>
                <Link className="font-semibold text-blue" href={`/admin/reconciliation/${run.id}`}>
                  <DateText value={run.startedAt} />
                </Link>
              </Td>
              <Td>
                <Badge text={run.trigger} />
              </Td>
              <Td>
                <Badge text={run.status} />
              </Td>
              <Td className="font-bold">{run.mismatchCount}</Td>
              <Td>{run.accountsChecked}</Td>
              <Td>{run.journalsChecked}</Td>
              <Td>{run.transactionsChecked}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
