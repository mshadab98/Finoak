'use client';

import { Badge, Card, ErrorBox, Loading, PageHeader } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { Role } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function RolesPage() {
  const { data, error, loading, reload } = useLoad(() => adminApi.get<Role[]>('roles'), []);
  return (
    <>
      <PageHeader title="Roles & Permissions" subtitle="Defined by database migrations (Rule 11). Assign roles from a user's page." />
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(data ?? []).map((role) => (
          <Card key={role.code}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">{role.name}</h2>
              <Badge text={role.code} />
            </div>
            {role.description !== null && <p className="mt-1 text-sm text-muted">{role.description}</p>}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {role.permissions.length === 0 && <span className="text-xs text-muted">No admin permissions</span>}
              {role.permissions.map((permission) => (
                <span key={permission} className="rounded-lg bg-paper px-2 py-1 font-mono text-xs">
                  {permission}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
