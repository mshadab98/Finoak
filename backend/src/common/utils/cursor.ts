import { BadRequestException } from '@nestjs/common';

/** Cursor paging (OFFSET नहीं): cursor = base64url("time|id")। */
export function encodeCursor(time: string, id: string): string {
  return Buffer.from(time + '|' + id, 'utf8').toString('base64url');
}

/** Cursor खोलो; गड़बड़ हो तो 400। */
export function decodeCursor(cursor: string): { time: string; id: string } {
  const text = Buffer.from(cursor, 'base64url').toString('utf8');
  const parts = text.split('|');
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (parts.length !== 2 || Number.isNaN(Date.parse(parts[0])) || !uuidPattern.test(parts[1])) {
    throw new BadRequestException('Invalid cursor');
  }
  return { time: parts[0], id: parts[1] };
}
