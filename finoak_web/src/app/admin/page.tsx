'use client';

import Link from 'next/link';
import { Badge, Card, DateText, ErrorBox, Loading, Money, PageHeader, StatCard } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan, useMe } from '@/lib/client/me-context';
import type { AdminTransaction, KycRequest, Page, ReconciliationRun, TrialBalance } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

interface Overview {
  trial: TrialBalance[] | null;
  lastRun: ReconciliationRun | null;
  pendingKyc: number | null;
  recent: AdminTransaction[] | null;
}

/** Dashboard — सिर्फ वो हिस्से जिनकी permission है। */
export default function Dashboard() {
  const me = useMe();
  const canLedger = useCan('ledger:read');
  const canKyc = useCan('kyc:read');
  const canTx = useCan('transactions:read');

  const { data, error, loading, reload } = useLoad<Overview>(async () => {
    const [trial, runs, kyc, recent] = await Promise.all([
      canLedger ? adminApi.get<TrialBalance[]>('ledger/trial-balance') : Promise.resolve(null),
      canLedger ? adminApi.get<ReconciliationRun[]>('reconciliation/runs', { limit: 1 }) : Promise.resolve(null),
      canKyc ? adminApi.get<KycRequest[]>('kyc/requests', { status: 'PENDING' }) : Promise.resolve(null),
      canTx ? adminApi.get<Page<AdminTransaction>>('transactions', { limit: 8 }) : Promise.resolve(null),
    ]);
    return {
      trial: trial,
      lastRun: runs !== null && runs.length > 0 ? runs[0] : null,
      pendingKyc: kyc === null ? null : kyc.length,
      recent: recent === null ? null : recent.items,
    };
  }, [canLedger, canKyc, canTx]);

  return (
    <>
      <PageHeader title={`Hello, ${me.fullName.split(' ')[0]}`} subtitle="Platform health at a glance" />
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.trial !== null &&
              data.trial.map((trial) => (
                <StatCard
                  key={trial.currency}
                  label={`Trial balance · ${trial.currency}`}
                  value={trial.balanced ? 'Balanced' : 'NOT balanced'}
                  tone={trial.balanced ? 'good' : 'bad'}
                  sub={`Debits = Credits = ${trial.totalDebitMinor === trial.totalCreditMinor ? 'yes' : 'no'}`}
                />
              ))}
            {canLedger && (
              <StatCard
                label="Last reconciliation"
                value={data.lastRun === null ? 'Never run' : data.lastRun.status}
                tone={data.lastRun === null ? 'default' : data.lastRun.status === 'MATCHED' ? 'good' : 'bad'}
                sub={data.lastRun === null ? 'Run one from Ledger Health' : `${data.lastRun.mismatchCount} mismatch(es)`}
              />
            )}
            {data.pendingKyc !== null && (
              <Link href="/admin/kyc">
                <StatCard label="KYC waiting" value={data.pendingKyc} sub="Pending review" tone={data.pendingKyc > 0 ? 'bad' : 'good'} />
              </Link>
            )}
          </div>

          {data.recent !== null && (
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-extrabold">Latest transactions</h2>
                <Link href="/admin/transactions" className="text-sm font-bold text-blue">
                  View all
                </Link>
              </div>
              <div className="divide-y divide-line">
                {data.recent.length === 0 && <div className="py-6 text-center text-sm text-muted">No transactions yet</div>}
                {data.recent.map((tx) => (
                  <Link key={tx.id} href={`/admin/transactions/${tx.id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-paper/60">
                    <div className="flex items-center gap-3">
                      <Badge text={tx.type} />
                      <span className="text-sm">
                        {tx.from === null ? 'Sandbox reserve' : tx.from.holderName} → {tx.to.holderName}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <Badge text={tx.status} />
                      <Money minor={tx.amountMinor} currency={tx.currency} />
                      <span className="hidden text-muted md:inline">
                        <DateText value={tx.createdAt} />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
