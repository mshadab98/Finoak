'use client';

import { useState } from 'react';
import { Button, Dialog, ErrorBox, Field, TextArea } from './ui';
import { errorText } from '@/lib/client/use-load';

/** कारण माँगने वाला confirm dialog (freeze, reject, reverse, resolve...)। */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  minLength = 5,
  maxLength = 500,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  minLength?: number;
  maxLength?: number;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = reason.trim();

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(trimmed);
      setReason('');
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title={title} onClose={busy ? () => undefined : onClose}>
      <p className="mb-4 text-sm text-muted">{description}</p>
      {error !== null && (
        <div className="mb-3">
          <ErrorBox message={error} />
        </div>
      )}
      <Field label="Reason" hint={`${minLength}–${maxLength} characters. Saved for audit.`}>
        <TextArea value={reason} maxLength={maxLength} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button kind="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button kind={danger ? 'danger' : 'primary'} onClick={confirm} disabled={busy || trimmed.length < minLength}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

/** साधारण हाँ/ना confirm। */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} title={title} onClose={busy ? () => undefined : onClose}>
      <p className="mb-4 text-sm text-muted">{description}</p>
      {error !== null && <ErrorBox message={error} />}
      <div className="mt-5 flex justify-end gap-2">
        <Button kind="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button kind={danger ? 'danger' : 'primary'} onClick={confirm} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
