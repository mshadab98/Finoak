'use client';

import Link from 'next/link';
import { Badge, DateText, Money, ShortId, Table, Td } from './ui';
import type { Settlement } from '@/lib/client/types';

export function SettlementsTable({ items, showMerchant = true }: { items: Settlement[]; showMerchant?: boolean }) {
  const headers = ['Settled', 'Gross', 'Refunds', 'Fees', 'Net', 'Items', 'Trigger'];
  if (showMerchant) {
    headers.splice(1, 0, 'Merchant');
  }
  return (
    <Table headers={headers}>
      {items.map((settlement) => (
        <tr key={settlement.id} className="hover:bg-paper/60">
          <Td>
            <Link className="font-semibold text-blue" href={`/admin/settlements/${settlement.id}`}>
              <DateText value={settlement.createdAt} />
            </Link>
          </Td>
          {showMerchant && (
            <Td>
              <Link className="text-blue" href={`/admin/merchants/${settlement.merchantId}`}>
                <ShortId id={settlement.merchantId} />
              </Link>
            </Td>
          )}
          <Td><Money minor={settlement.grossMinor} currency={settlement.currency} className="font-normal" /></Td>
          <Td><Money minor={settlement.refundsMinor} currency={settlement.currency} className="font-normal" /></Td>
          <Td><Money minor={settlement.feesMinor} currency={settlement.currency} className="font-normal" /></Td>
          <Td><Money minor={settlement.netMinor} currency={settlement.currency} className="text-green" /></Td>
          <Td>{settlement.itemCount}</Td>
          <Td><Badge text={settlement.trigger} /></Td>
        </tr>
      ))}
    </Table>
  );
}
