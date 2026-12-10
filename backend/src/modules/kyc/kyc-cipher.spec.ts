import { KycCipher, maskNumber } from './kyc-cipher.js';
import { detectFileType } from './kyc-file-type.js';
import { KycPolicy } from './kyc.policy.js';
import type { AuthUser } from '../auth/auth.types.js';

describe('KycCipher', () => {
  const cipher = new KycCipher('k'.repeat(64));

  it('encrypts and decrypts; output never contains the number', () => {
    const sealed = cipher.encrypt('DUMMY-ABCD1234', 'doc-1');
    expect(sealed).not.toContain('DUMMY');
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(cipher.decrypt(sealed, 'doc-1')).toBe('DUMMY-ABCD1234');
  });

  it('same number twice gives different output (random iv)', () => {
    expect(cipher.encrypt('DUMMY-1111', 'd')).not.toBe(cipher.encrypt('DUMMY-1111', 'd'));
  });

  it('fails with the wrong context, wrong key or changed data', () => {
    const sealed = cipher.encrypt('DUMMY-ABCD1234', 'doc-1');
    expect(() => cipher.decrypt(sealed, 'doc-2')).toThrow();
    expect(() => new KycCipher('z'.repeat(64)).decrypt(sealed, 'doc-1')).toThrow();
    const parts = sealed.split('.');
    parts[2] = Buffer.from('tampered').toString('base64url');
    expect(() => cipher.decrypt(parts.join('.'), 'doc-1')).toThrow();
  });

  it('refuses a short key', () => {
    expect(() => new KycCipher('short')).toThrow();
  });
});

describe('maskNumber', () => {
  it('shows only the last 4 characters', () => {
    expect(maskNumber('DUMMY-ABCD1234')).toBe('XXXXXXXXXX1234');
    expect(maskNumber('123')).toBe('XXX');
  });
});

describe('detectFileType', () => {
  it('detects PDF, PNG, JPEG by content, not by name', () => {
    expect(detectFileType(Buffer.from('%PDF-1.4 dummy'))).toEqual({
      mimeType: 'application/pdf',
      extension: 'pdf',
    });
    expect(
      detectFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])),
    ).toEqual({ mimeType: 'image/png', extension: 'png' });
    expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual({
      mimeType: 'image/jpeg',
      extension: 'jpg',
    });
  });

  it('rejects anything else', () => {
    expect(detectFileType(Buffer.from('MZ executable'))).toBeNull();
    expect(detectFileType(Buffer.from('<html>'))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });
});

describe('KycPolicy', () => {
  const policy = new KycPolicy();
  const reviewer = { id: 'a', permissions: ['kyc:read', 'kyc:review'] } as AuthUser;
  const reader = { id: 'b', permissions: ['kyc:read'] } as AuthUser;

  it('separates viewing from reviewing', () => {
    expect(policy.viewKyc(reader)).toBe(true);
    expect(policy.reviewKyc(reader)).toBe(false);
    expect(policy.reviewKyc(reviewer)).toBe(true);
    expect(policy.viewKyc(null)).toBe(false);
  });

  it('nobody reviews their own KYC', () => {
    expect(policy.reviewRequest(reviewer, { subjectId: 'a' })).toBe(false);
    expect(policy.reviewRequest(reviewer, { subjectId: 'x' })).toBe(true);
    expect(policy.reviewRequest(reader, { subjectId: 'x' })).toBe(false);
  });
});
