'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { ReasonDialog } from '@/components/reason-dialog';
import { Badge, Button, Card, DateText, DetailList, Empty, ErrorBox, Loading, Money, Notice, PageHeader, ShortId, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan } from '@/lib/client/me-context';
import type { ReconciliationRecord, ReconciliationRun } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function RunDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canResolve = useCan('reconciliation:manage');
  const [resolving, setResolving] = useState<ReconciliationRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, error, reload } = useLoad(() => adminApi.get<ReconciliationRun & { records: ReconciliationRecord[] }>(`reconciliation/runs/${id}`), [id]);

  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (data === null) {
    return <Loading />;
  }
  return (
    <>
      <PageHeader title={`Run ${data.id.slice(0, 8)}`} subtitle="Resolving only records the investigation — real fixes are new journals (Rule 04)." />
      <div className="space-y-4">
        {notice !== null && <Notice message={notice} />}
        <Card>
          <DetailList
            rows={[
              ['Status', <Badge key="s" text={data.status} />],
              ['Trigger', <Badge key="t" text={data.trigger} />],
              ['Started', <DateText key="st" value={data.startedAt} />],
              ['Finished', <DateText key="f" value={data.finishedAt} />],
              ['Checked', `${data.accountsChecked} accounts · ${data.journalsChecked} journals · ${data.transactionsChecked} transactions`],
              ['Mismatches', String(data.mismatchCount)],
            ]}
          />
        </Card>
        {data.records.length === 0 && <Empty text="No mismatches — every check matched." />}
        {data.records.length > 0 && (
          <Table headers={['Check', 'Ledger / reference', 'Expected', 'Actual', 'Difference', 'Status', '']}>
            {data.records.map((record) => (
              <tr key={record.id}>
                <Td className="font-mono text-xs font-bold">{record.checkCode}</Td>
                <Td>
                  {record.ledgerAccountId !== null && (
                    <Link className="text-blue" href={`/admin/ledger/${record.ledgerAccountId}`}>
                      ledger <ShortId id={record.ledgerAccountId} />
                    </Link>
                  )}
                  {record.referenceId !== null && (
                    <span className="ml-1">
                      ref <ShortId id={record.referenceId} />
                    </span>
                  )}
                  {record.ledgerAccountId === null && record.referenceId === null && <span className="text-muted">system-wide</span>}
                </Td>
                <Td><Money minor={record.expectedMinor} className="font-normal" /></Td>
                <Td><Money minor={record.actualMinor} className="font-normal" /></Td>
                <Td><Money minor={record.differenceMinor} className="text-danger" /></Td>
                <Td>
                  <Badge text={record.status} />
                  {record.resolutionNote !== null && <div className="mt-1 max-w-56 text-xs text-muted">{record.resolutionNote}</div>}
                </Td>
                <Td>
                  {canResolve && record.status === 'MISMATCH' && (
                    <Button small kind="secondary" onClick={() => setResolving(record)}>
                      Resolve
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      <ReasonDialog
        open={resolving !== null}
        title="Mark as resolved"
        description="Describe what you checked and which correcting journal (if any) was posted."
        confirmLabel="Resolve"
        onClose={() => setResolving(null)}
        onConfirm={async (note) => {
          if (resolving !== null) {
            await adminApi.post(`reconciliation/records/${resolving.id}/resolve`, { note: note });
            setNotice('Record resolved');
            await reload();
          }
        }}
      />
    </>
  );
}
