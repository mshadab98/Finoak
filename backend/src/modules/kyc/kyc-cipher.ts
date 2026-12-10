import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

/**
 * KYC document number को encrypt/decrypt करता है (AES-256-GCM)।
 *
 * Format: v1.<iv>.<ciphertext>.<tag> (सब base64url)
 *  - हर बार नया random iv, इसलिए एक ही number दो बार अलग दिखता है
 *  - tag से पता चलता है कि किसी ने data बदला तो नहीं
 *  - "context" (जैसे request id) साथ जुड़ा है: एक row का encrypted
 *    number दूसरी row में copy करें तो decrypt नहीं होगा
 */
export class KycCipher {
  private readonly key: Buffer;

  constructor(secret: string) {
    if (secret.length < 32) {
      throw new Error('KYC encryption key must be at least 32 characters');
    }
    // Env की लंबी random string से ठीक 32 bytes की key बनाओ
    this.key = createHash('sha256').update(secret, 'utf8').digest();
  }

  /** Text को encrypt करो। */
  encrypt(plainText: string, context: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));

    const part1 = cipher.update(plainText, 'utf8');
    const part2 = cipher.final();
    const encrypted = Buffer.concat([part1, part2]);
    const tag = cipher.getAuthTag();

    return [
      'v1',
      iv.toString('base64url'),
      encrypted.toString('base64url'),
      tag.toString('base64url'),
    ].join('.');
  }

  /** Encrypt किया text वापस पढ़ो। गलत key/context/बदला data → error। */
  decrypt(sealed: string, context: string): string {
    const parts = sealed.split('.');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new Error('Unknown encrypted value format');
    }
    const iv = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');

    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(tag);

    const part1 = decipher.update(encrypted);
    const part2 = decipher.final();
    return Buffer.concat([part1, part2]).toString('utf8');
  }
}

/**
 * Number का सिर्फ आख़िरी 4 अक्षर दिखाओ।
 * "DUMMY-ABCD1234" → "XXXXXXXXXX1234"
 */
export function maskNumber(value: string): string {
  if (value.length <= 4) {
    return 'X'.repeat(value.length);
  }
  const hiddenLength = value.length - 4;
  const lastFour = value.slice(hiddenLength);
  return 'X'.repeat(hiddenLength) + lastFour;
}
