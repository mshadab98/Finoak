'use client';

import Image from 'next/image';
import { useEffect, useRef, type ReactNode } from 'react';
import { formatMinor } from '@/lib/client/money';

/** Finoak logo + नाम। */
export function Brand({ light = false, subtitle }: { light?: boolean; subtitle?: string }) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/logo.png"
        alt="Finoak"
        width={40}
        height={40}
        unoptimized
        priority
        className={`rounded-xl ${light ? 'ring-1 ring-white/25 shadow-[0_0_24px_rgba(47,168,255,0.35)]' : 'shadow-sm'}`}
      />
      <div className="leading-tight">
        <div className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>Finoak</div>
        {subtitle !== undefined && (
          <div className={`text-xs font-semibold ${light ? 'text-blue-bright' : 'text-muted'}`}>{subtitle}</div>
        )}
      </div>
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-white p-5 shadow-[0_6px_24px_rgba(11,23,54,0.05)] ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle !== undefined && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions !== undefined && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  children,
  onClick,
  kind = 'primary',
  disabled = false,
  type = 'button',
  small = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  type?: 'button' | 'submit';
  small?: boolean;
}) {
  let style = 'bg-brand text-white shadow-[0_6px_16px_rgba(26,92,255,0.3)] hover:brightness-110';
  if (kind === 'secondary') {
    style = 'border border-line bg-white text-ink hover:bg-blue-soft';
  } else if (kind === 'danger') {
    style = 'bg-danger text-white hover:brightness-110';
  } else if (kind === 'ghost') {
    style = 'text-blue hover:bg-blue-soft';
  }
  const size = small ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${size} ${style}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint !== undefined && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-blue focus:ring-4 focus:ring-blue/10';

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ''}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClass} min-h-24 ${props.className ?? ''}`} />;
}

export function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Status का रंगीन chip। */
export function Badge({ text }: { text: string }) {
  const value = text.toUpperCase();
  let style = 'bg-blue-soft text-blue-deep';
  if (['ACTIVE', 'APPROVED', 'COMPLETED', 'MATCHED', 'RESOLVED', 'CREDIT', 'BALANCED', 'PAYMENT'].includes(value)) {
    style = 'bg-green-soft text-green';
  } else if (['PENDING', 'FROZEN', 'REVERSED', 'SUSPENDED', 'MANUAL', 'REFUND'].includes(value)) {
    style = 'bg-brass-soft text-brass';
  } else if (['BLOCKED', 'REJECTED', 'CLOSED', 'FAILED', 'MISMATCH', 'DEBIT', 'UNBALANCED'].includes(value)) {
    style = 'bg-danger-soft text-danger';
  }
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${style}`}>{text}</span>;
}

export function Money({ minor, currency = 'INR', className = '' }: { minor: string; currency?: string; className?: string }) {
  return <span className={`font-mono font-bold tabular-nums ${className}`}>{formatMinor(minor, currency)}</span>;
}

export function DateText({ value }: { value: string | null }) {
  if (value === null) {
    return <span className="text-muted">—</span>;
  }
  const date = new Date(value);
  return (
    <span title={date.toISOString()}>
      {date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}
    </span>
  );
}

/** लंबी id का छोटा रूप (पूरी id title में)। */
export function ShortId({ id }: { id: string | null }) {
  if (id === null) {
    return <span className="text-muted">—</span>;
  }
  return (
    <span className="font-mono text-xs text-muted" title={id}>
      {id.slice(0, 8)}
    </span>
  );
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line bg-paper/60 text-xs uppercase tracking-wide text-muted">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 font-bold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-middle ${className}`}>{children}</td>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{message}</span>
      {onRetry !== undefined && (
        <Button kind="secondary" small onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Notice({ message, kind = 'success' }: { message: string; kind?: 'success' | 'info' }) {
  const style = kind === 'success' ? 'border-green/30 bg-green-soft text-green' : 'border-blue/20 bg-blue-soft text-blue-deep';
  return <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${style}`}>{message}</div>;
}

export function Loading() {
  return (
    <div className="space-y-3">
      <div className="h-14 animate-pulse rounded-2xl bg-line/60" />
      <div className="h-14 animate-pulse rounded-2xl bg-line/60" />
      <div className="h-14 animate-pulse rounded-2xl bg-line/60" />
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">{text}</div>;
}

/** Modal dialog — Escape से बंद, focus अंदर। */
export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="mb-4 text-lg font-extrabold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Label: value वाली detail list। */
export function DetailList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-0.5 text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StatCard({ label, value, tone = 'default', sub }: { label: string; value: ReactNode; tone?: 'default' | 'good' | 'bad'; sub?: string }) {
  let ring = '';
  if (tone === 'good') {
    ring = 'ring-1 ring-green/20';
  } else if (tone === 'bad') {
    ring = 'ring-1 ring-danger/30';
  }
  return (
    <Card className={ring}>
      <div className="text-xs font-bold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-2 text-2xl font-extrabold tracking-tight">{value}</div>
      {sub !== undefined && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </Card>
  );
}
