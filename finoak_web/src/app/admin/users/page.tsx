'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Pager, previousCursor } from '@/components/pager';
import { Badge, Button, DateText, Empty, ErrorBox, Loading, PageHeader, Select, Table, Td, TextInput } from '@/components/ui';
import { adminApi } from '@/lib/client/api';
import type { AdminUser, Page } from '@/lib/client/types';
import { useLoad } from '@/lib/client/use-load';

export default function UsersPage() {
  const [status, setStatus] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors[cursors.length - 1];

  const { data, error, loading, reload } = useLoad(
    () => adminApi.get<Page<AdminUser>>('users', { status: status, email: email, cursor: cursor, limit: 25 }),
    [status, email, cursor],
  );

  return (
    <>
      <PageHeader title="Users" subtitle="Search, block or change roles. You cannot act on someone at or above your own rank." />
      <form
        className="mb-4 flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setCursors([undefined]);
          setEmail(emailInput.trim());
        }}
      >
        <div className="w-72">
          <TextInput placeholder="Search by email" value={emailInput} maxLength={254} onChange={(event) => setEmailInput(event.target.value)} />
        </div>
        <div className="w-44">
          <Select
            value={status}
            onChange={(value) => {
              setCursors([undefined]);
              setStatus(value);
            }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'BLOCKED', label: 'Blocked' },
              { value: 'CLOSED', label: 'Closed' },
            ]}
          />
        </div>
        <Button type="submit" kind="secondary">
          Search
        </Button>
      </form>
      {error !== null && <ErrorBox message={error} onRetry={reload} />}
      {loading && data === null && <Loading />}
      {data !== null && data.items.length === 0 && <Empty text="No users match" />}
      {data !== null && data.items.length > 0 && (
        <Table headers={['Name', 'Email', 'Roles', 'Status', 'Last login', 'Joined']}>
          {data.items.map((user) => (
            <tr key={user.id} className="hover:bg-paper/60">
              <Td>
                <Link href={`/admin/users/${user.id}`} className="font-bold text-blue">
                  {user.fullName}
                </Link>
              </Td>
              <Td>{user.email}</Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {user.roles.map((role) => (
                    <Badge key={role} text={role} />
                  ))}
                </div>
              </Td>
              <Td>
                <Badge text={user.status} />
              </Td>
              <Td>
                <DateText value={user.lastLoginAt} />
              </Td>
              <Td>
                <DateText value={user.createdAt} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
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
