'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { ConfirmDialog, ReasonDialog } from '@/components/reason-dialog';
import { Badge, Button, Card, DateText, DetailList, ErrorBox, Loading, Notice, PageHeader, ShortId, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan } from '@/lib/client/me-context';
import type { KycDocument, KycRequest } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function KycDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canReview = useCan('kyc:review');
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(
    () => adminApi.get<{ request: KycRequest; documents: KycDocument[] }>(`kyc/requests/${id}`),
    [id],
  );

  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (loading || data === null) {
    return <Loading />;
  }
  const request = data.request;
  return (
    <>
      <PageHeader
        title={`KYC request ${request.id.slice(0, 8)}`}
        subtitle={`${request.level} level · ${request.subjectType}`}
        actions={
          canReview && request.status === 'PENDING' ? (
            <>
              <Button kind="danger" onClick={() => setDialog('reject')}>
                Reject
              </Button>
              <Button onClick={() => setDialog('approve')}>Approve</Button>
            </>
          ) : undefined
        }
      />
      <div className="space-y-4">
        {notice !== null && <Notice message={notice} />}
        <Card>
          <DetailList
            rows={[
              ['Status', <Badge key="s" text={request.status} />],
              ['Subject', <Link key="u" className="text-blue" href={`/admin/users/${request.subjectId}`}>Open user <ShortId id={request.subjectId} /></Link>],
              ['Submitted', <DateText key="d" value={request.submittedAt} />],
              ['Reviewed', <DateText key="r" value={request.reviewedAt} />],
              ['Reviewed by', <ShortId key="b" id={request.reviewedBy} />],
              ['Rejection reason', request.rejectionReason ?? '—'],
            ]}
          />
        </Card>
        <Table headers={['Document', 'Number', 'Type', 'Size', 'Uploaded', 'File']}>
          {data.documents.map((document) => (
            <tr key={document.id}>
              <Td className="font-bold">{document.documentType}</Td>
              <Td className="font-mono">{document.numberMasked}</Td>
              <Td>{document.mimeType}</Td>
              <Td>{Math.ceil(document.sizeBytes / 1024)} KB</Td>
              <Td>
                <DateText value={document.uploadedAt} />
              </Td>
              <Td>
                {/* Download — attachment (browser में render नहीं), server से cookie के साथ */}
                <a className="font-bold text-blue" href={`/api/admin/kyc/documents/${document.id}/file`} rel="noopener">
                  Download
                </a>
              </Td>
            </tr>
          ))}
        </Table>
      </div>
      <ConfirmDialog
        open={dialog === 'approve'}
        title="Approve this KYC?"
        description="The user gets access to accounts allowed at this level. You cannot review your own KYC."
        confirmLabel="Approve"
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await adminApi.post(`kyc/requests/${id}/approve`);
          setNotice('KYC approved');
          await reload();
        }}
      />
      <ReasonDialog
        open={dialog === 'reject'}
        title="Reject this KYC?"
        description="The user will see this reason and can submit again."
        confirmLabel="Reject"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async (reason) => {
          await adminApi.post(`kyc/requests/${id}/reject`, { reason: reason });
          setNotice('KYC rejected');
          await reload();
        }}
      />
    </>
  );
}
