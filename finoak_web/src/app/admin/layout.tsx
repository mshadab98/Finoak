'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Brand, Button, ErrorBox } from '@/components/ui';
import { authApi, type Me } from '@/lib/client/api';
import { MeContext } from '@/lib/client/me-context';
import { errorText } from '@/lib/client/use-load';

/** Menu: हर item किस permission पर दिखे (असली जाँच backend में)। */
const NAV: { href: string; label: string; permission: string | null }[] = [
  { href: '/admin', label: 'Dashboard', permission: null },
  { href: '/admin/users', label: 'Users', permission: 'users:read' },
  { href: '/admin/roles', label: 'Roles & Permissions', permission: 'roles:read' },
  { href: '/admin/kyc', label: 'KYC Approvals', permission: 'kyc:read' },
  { href: '/admin/accounts', label: 'Bank Accounts', permission: 'accounts:read' },
  { href: '/admin/transactions', label: 'Transactions', permission: 'transactions:read' },
  { href: '/admin/ledger', label: 'Ledger', permission: 'ledger:read' },
  { href: '/admin/reconciliation', label: 'Ledger Health', permission: 'ledger:read' },
  { href: '/admin/merchants', label: 'Merchants', permission: 'ledger:read' },
  { href: '/admin/settlements', label: 'Settlements', permission: 'ledger:read' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    authApi
      .me()
      .then((user) => {
        if (user.permissions.length === 0) {
          router.replace('/login');
          return;
        }
        setMe(user);
      })
      .catch((caught: unknown) => setError(errorText(caught)));
  }, [router]);

  async function logout() {
    await authApi.logout().catch(() => undefined);
    router.replace('/login');
  }

  if (error !== null) {
    return (
      <div className="p-8">
        <ErrorBox message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (me === null) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading…</div>;
  }

  const items = NAV.filter((item) => item.permission === null || me.permissions.includes(item.permission));

  return (
    <MeContext.Provider value={me}>
      <div className="flex min-h-screen">
        <aside className="bg-navy sticky top-0 hidden h-screen w-64 shrink-0 flex-col p-5 lg:flex">
          <Brand light subtitle="Super Admin" />
          <nav className="mt-8 flex-1 space-y-1 overflow-y-auto">
            {items.map((item) => {
              const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active ? 'bg-white/12 text-white ring-1 ring-white/15' : 'text-white/65 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-4 rounded-2xl bg-white/6 p-3 text-xs text-white/70">
            <div className="truncate font-bold text-white">{me.fullName}</div>
            <div className="truncate">{me.roles.join(', ')}</div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-4 border-b border-line bg-white px-6 py-3">
            <div className="lg:hidden">
              <Brand subtitle="Admin" />
            </div>
            <div className="hidden text-xs font-semibold text-muted lg:block">
              Sandbox · virtual money only · every action is permission-checked and rate-limited
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-sm font-semibold sm:inline">{me.email}</span>
              <Button kind="secondary" small onClick={logout}>
                Sign out
              </Button>
            </div>
          </header>
          <nav className="flex gap-1 overflow-x-auto border-b border-line bg-white px-4 py-2 lg:hidden">
            {items.map((item) => (
              <Link key={item.href} href={item.href} className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold text-muted hover:bg-blue-soft">
                {item.label}
              </Link>
            ))}
          </nav>
          <main className="mx-auto w-full max-w-7xl flex-1 p-6">{children}</main>
        </div>
      </div>
    </MeContext.Provider>
  );
}
