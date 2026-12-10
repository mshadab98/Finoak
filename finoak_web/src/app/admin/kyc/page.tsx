'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, DateText, Empty, ErrorBox, Loading, PageHeader, Select, ShortId, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { KycRequest } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function KycPage() {
  const [status, setStatus] = useState('PENDING');
  const { data, error, loading, reload } = useLoad(() => adminApi.get<KycRequest[]>('kyc/requests', { status: status }), [status]);
  return (
    <>
      <PageHeader title="KYC Approvals" subtitle="Dummy documents only (Rule 16). Numbers are always masked." />
      <div className="mb-4 w-52">
        <Select
          value={status}
          onChange={setStatus}
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'APPROVED', label: 'Approved' },
            { value: 'REJECTED', label: 'Rejected' },
            { value: '', label: 'All' },
          ]}
        />
      </div>
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.length === 0 && <Empty text="Nothing here" />}
      {data !== null && data.length > 0 && (
        <Table headers={['Request', 'Subject', 'Level', 'Status', 'Submitted', 'Reviewed']}>
          {data.map((request) => (
            <tr key={request.id} className="hover:bg-paper/60">
              <Td>
                <Link href={`/admin/kyc/${request.id}`} className="font-bold text-blue">
                  Open <ShortId id={request.id} />
                </Link>
              </Td>
              <Td>
                {request.subjectType} <ShortId id={request.subjectId} />
              </Td>
              <Td>
                <Badge text={request.level} />
              </Td>
              <Td>
                <Badge text={request.status} />
              </Td>
              <Td>
                <DateText value={request.submittedAt} />
              </Td>
              <Td>
                <DateText value={request.reviewedAt} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
