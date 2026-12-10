import { BadRequestException } from '@nestjs/common';
import { decodeCursor, encodeCursor } from './statements.service.js';

describe('statement cursor', () => {
  it('encode → decode वापस वही', () => {
    const id = '0b9a8c1e-1234-4abc-8def-0123456789ab';
    const cursor = encodeCursor('2026-12-10T10:00:00.123456Z', id);
    expect(decodeCursor(cursor)).toEqual({ time: '2026-12-10T10:00:00.123456Z', id: id });
  });

  it('गड़बड़ cursor = 400', () => {
    expect(() => decodeCursor('bm90LWEtY3Vyc29y')).toThrow(BadRequestException);
    expect(() => decodeCursor(encodeCursor('yesterday', 'x'))).toThrow(BadRequestException);
  });
});
