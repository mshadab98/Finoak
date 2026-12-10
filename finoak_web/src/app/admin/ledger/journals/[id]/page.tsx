'use client';

import Link from 'next/link';
import { use } from 'react';
import { JournalView } from '@/components/journal-view';
import { ErrorBox, Loading, PageHeader } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan } from '@/lib/client/me-context';
import type { Journal } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function JournalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canTx = useCan('transactions:read');
  const { data, error, reload } = useLoad(() => adminApi.get<Journal>(`ledger/journals/${id}`), [id]);
  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (data === null) {
    return <Loading />;
  }
  let referenceLink: React.ReactNode = null;
  if (data.referenceType === 'transaction' && canTx) {
    referenceLink = <Link className="text-sm font-bold text-blue" href={`/admin/transactions/${data.referenceId}`}>Open transaction</Link>;
  } else if (data.referenceType === 'settlement') {
    referenceLink = <Link className="text-sm font-bold text-blue" href={`/admin/settlements/${data.referenceId}`}>Open settlement</Link>;
  }
  return (
    <>
      <PageHeader title={`Journal ${data.id.slice(0, 8)}`} subtitle={`${data.referenceType} reference`} actions={referenceLink ?? undefined} />
      <JournalView journal={data} currency="INR" />
    </>
  );
}
