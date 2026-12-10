'use client';

import { useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { SettlementsTable } from '@/components/settlements-table';
import { Empty, ErrorBox, Loading, PageHeader } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { Page, Settlement } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function SettlementsPage() {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];
  const { data, error, loading, reload } = useLoad(() => adminApi.get<Page<Settlement>>('settlements', { cursor: cursor, limit: 30 }), [cursor]);
  return (
    <>
      <PageHeader title="Settlements" subtitle="All merchant settlements, newest first. Net = gross − refunds − fees." />
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.items.length === 0 && <Empty text="No settlements yet" />}
      {data !== null && data.items.length > 0 && <SettlementsTable items={data.items} />}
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
