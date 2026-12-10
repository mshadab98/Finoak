'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { ConfirmDialog } from '@/components/reason-dialog';
import { Badge, Button, Card, DateText, DetailList, ErrorBox, Loading, Notice, PageHeader, Select, ShortId } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import { useCan, useMe } from '@/lib/client/me-context';
import type { AdminUser, Role } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const canBlock = useCan('users:block');
  const canAssign = useCan('roles:assign');
  const canRoles = useCan('roles:read');
  const canAccounts = useCan('accounts:read');
  const [confirm, setConfirm] = useState<'block' | 'unblock' | null>(null);
  const [roleToAdd, setRoleToAdd] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: user, error, loading, reload, setData } = useLoad(() => adminApi.get<AdminUser>(`users/${id}`), [id]);
  const { data: roles } = useLoad(() => (canRoles ? adminApi.get<Role[]>('roles') : Promise.resolve([] as Role[])), [canRoles]);

  async function changeRole(role: string, add: boolean) {
    setActionError(null);
    setNotice(null);
    try {
      const updated = add ? await adminApi.put<AdminUser>(`users/${id}/roles/${role}`) : await adminApi.delete<AdminUser>(`users/${id}/roles/${role}`);
      if (updated !== undefined) {
        setData(updated);
      } else {
        await reload();
      }
      setNotice(add ? `Role ${role} added` : `Role ${role} removed`);
      setRoleToAdd('');
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Failed');
    }
  }

  if (error !== null) {
    return <ErrorBox message={error} onRetry={reload} />;
  }
  if (loading || user === null) {
    return <Loading />;
  }
  const self = user.id === me.id;
  const available = (roles ?? []).filter((role) => !user.roles.includes(role.code));

  return (
    <>
      <PageHeader
        title={user.fullName}
        subtitle={user.email}
        actions={
          <>
            {canAccounts && (
              <Link href={`/admin/accounts?userId=${user.id}`}>
                <Button kind="secondary">Bank accounts</Button>
              </Link>
            )}
            {canBlock && !self && user.status === 'ACTIVE' && (
              <Button kind="danger" onClick={() => setConfirm('block')}>
                Block user
              </Button>
            )}
            {canBlock && !self && user.status === 'BLOCKED' && <Button onClick={() => setConfirm('unblock')}>Unblock user</Button>}
          </>
        }
      />
      <div className="space-y-4">
        {notice !== null && <Notice message={notice} />}
        {actionError !== null && <ErrorBox message={actionError} />}
        <Card>
          <DetailList
            rows={[
              ['User ID', <ShortId key="id" id={user.id} />],
              ['Status', <Badge key="s" text={user.status} />],
              ['Failed logins', String(user.failedLoginCount)],
              ['Locked until', <DateText key="l" value={user.lockedUntil} />],
              ['Last login', <DateText key="ll" value={user.lastLoginAt} />],
              ['Joined', <DateText key="j" value={user.createdAt} />],
            ]}
          />
        </Card>
        <Card>
          <h2 className="mb-3 text-base font-extrabold">Roles</h2>
          <div className="flex flex-wrap items-center gap-2">
            {user.roles.map((role) => (
              <span key={role} className="inline-flex items-center gap-2 rounded-full bg-blue-soft px-3 py-1 text-xs font-bold text-blue-deep">
                {role}
                {canAssign && !self && (
                  <button type="button" aria-label={`Remove ${role}`} className="text-danger" onClick={() => changeRole(role, false)}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          {canAssign && !self && available.length > 0 && (
            <div className="mt-4 flex max-w-md gap-2">
              <Select
                value={roleToAdd}
                onChange={setRoleToAdd}
                options={[{ value: '', label: 'Add a role…' }, ...available.map((role) => ({ value: role.code, label: role.name }))]}
              />
              <Button disabled={roleToAdd === ''} onClick={() => changeRole(roleToAdd, true)}>
                Add
              </Button>
            </div>
          )}
          {self && <p className="mt-3 text-xs text-muted">You cannot change your own roles or status.</p>}
        </Card>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'block' ? 'Block this user?' : 'Unblock this user?'}
        description={confirm === 'block' ? 'They will be signed out everywhere and cannot sign in.' : 'They will be able to sign in again.'}
        confirmLabel={confirm === 'block' ? 'Block' : 'Unblock'}
        danger={confirm === 'block'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          const updated = await adminApi.post<AdminUser>(`users/${id}/${confirm}`);
          setData(updated);
          setNotice(confirm === 'block' ? 'User blocked' : 'User unblocked');
        }}
      />
    </>
  );
}
