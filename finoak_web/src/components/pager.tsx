'use client';

import { Button } from './ui';

/** Cursor paging: "Newer"/"Older" — backend का nextCursor; पीछे जाने के लिए cursors का stack। */
export function Pager({
  hasPrevious,
  nextCursor,
  onPrevious,
  onNext,
}: {
  hasPrevious: boolean;
  nextCursor: string | null;
  onPrevious: () => void;
  onNext: (cursor: string) => void;
}) {
  if (!hasPrevious && nextCursor === null) {
    return null;
  }
  return (
    <div className="mt-4 flex justify-end gap-2">
      <Button kind="secondary" small disabled={!hasPrevious} onClick={onPrevious}>
        ← Previous
      </Button>
      <Button kind="secondary" small disabled={nextCursor === null} onClick={() => nextCursor !== null && onNext(nextCursor)}>
        Next →
      </Button>
    </div>
  );
}

/** Cursor stack hook-free helper: पिछले cursors की list। */
export function previousCursor(stack: (string | undefined)[]): { stack: (string | undefined)[]; cursor: string | undefined } {
  const copy = stack.slice(0, -1);
  return { stack: copy, cursor: copy.length > 0 ? copy[copy.length - 1] : undefined };
}
