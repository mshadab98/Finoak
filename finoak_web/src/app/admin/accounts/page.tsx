'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ConfirmDialog, ReasonDialog } from '@/components/reason-dialog';
import { Badge, Button, DateText, Empty, ErrorBox, Loading, Money, Notice, PageHeader, Select, ShortId, Table, Td } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan } from '@/lib/client/me-context';
import type { AdminAccount } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

type Action = { kind: 'freeze' | 'unfreeze' | 'close'; account: AdminAccount };

function AccountsList() {
  const params = useSearchParams();
  const userId = params.get('userId') ?? undefined;
  const canManage = useCan('accounts:manage');
  const canTx = useCan('transactions:read');
  const [status, setStatus] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(
    () => adminApi.get<AdminAccount[]>('accounts', { status: status, userId: userId }),
    [status, userId],
  );

  async function run(kind: Action['kind'], account: AdminAccount, reason?: string) {
    await adminApi.post(`accounts/${account.id}/${kind}`, reason === undefined ? {} : { reason: reason });
    setNotice(`Account ${account.accountNumberMasked.slice(-4)}: ${kind} done`);
    await reload();
  }

  return (
    <>
      <PageHeader
        title="Bank Accounts"
        subtitle={userId === undefined ? 'All customer accounts. Numbers are masked (Rule 12).' : `Accounts of user ${userId.slice(0, 8)}`}
      />
      <div className="mb-4 w-52">
        <Select
          value={status}
          onChange={setStatus}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'FROZEN', label: 'Frozen' },
            { value: 'CLOSED', label: 'Closed' },
          ]}
        />
      </div>
      {notice !== null && (
        <div className="mb-4">
          <Notice message={notice} />
        </div>
      )}
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.length === 0 && <Empty text="No accounts" />}
      {data !== null && data.length > 0 && (
        <Table headers={['Account', 'Type', 'Owner', 'Balance', 'Status', 'Opened', 'Actions']}>
          {data.map((account) => (
            <tr key={account.id}>
              <Td className="font-mono">{account.accountNumberMasked}</Td>
              <Td>
                <Badge text={account.type} />
              </Td>
              <Td>
                <Link className="text-blue" href={`/admin/users/${account.userId}`}>
                  <ShortId id={account.userId} />
                </Link>
              </Td>
              <Td>
                <Money minor={account.balanceMinor} currency={account.currency} />
              </Td>
              <Td>
                <Badge text={account.status} />
                {account.statusReason !== null && <div className="mt-1 max-w-48 truncate text-xs text-muted" title={account.statusReason}>{account.statusReason}</div>}
              </Td>
              <Td>
                <DateText value={account.openedAt} />
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {canTx && (
                    <Link href={`/admin/transactions?accountId=${account.id}`}>
                      <Button kind="ghost" small>
                        Transactions
                      </Button>
                    </Link>
                  )}
                  {canManage && account.status === 'ACTIVE' && (
                    <Button kind="secondary" small onClick={() => setAction({ kind: 'freeze', account: account })}>
                      Freeze
                    </Button>
                  )}
                  {canManage && account.status === 'FROZEN' && (
                    <Button kind="secondary" small onClick={() => setAction({ kind: 'unfreeze', account: account })}>
                      Unfreeze
                    </Button>
                  )}
                  {canManage && account.status !== 'CLOSED' && (
                    <Button kind="danger" small onClick={() => setAction({ kind: 'close', account: account })}>
                      Close
                    </Button>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <ReasonDialog
        open={action !== null && action.kind !== 'unfreeze'}
        title={action?.kind === 'close' ? 'Close this account?' : 'Freeze this account?'}
        description={
          action?.kind === 'close'
            ? 'Closing is permanent. The balance must be zero first.'
            : 'A frozen account cannot send or receive money until unfrozen.'
        }
        confirmLabel={action?.kind === 'close' ? 'Close account' : 'Freeze'}
        danger
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          if (action !== null) {
            await run(action.kind, action.account, reason);
          }
        }}
      />
      <ConfirmDialog
        open={action !== null && action.kind === 'unfreeze'}
        title="Unfreeze this account?"
        description="The customer can use the account again."
        confirmLabel="Unfreeze"
        onClose={() => setAction(null)}
        onConfirm={async () => {
          if (action !== null) {
            await run('unfreeze', action.account);
          }
        }}
      />
    </>
  );
}

export default function AccountsPage() {
  return (
    <Suspense>
      <AccountsList />
    </Suspense>
  );
}
