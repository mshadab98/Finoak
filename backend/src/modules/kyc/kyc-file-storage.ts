import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join, resolve } from 'node:path';

/** Storage key का format: uuid + extension। इसके अलावा कुछ नहीं चलेगा। */
const STORAGE_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|png|jpg)$/;

/**
 * KYC files को local private folder में रखता है (Rule 17: कोई paid service नहीं)।
 *
 * Security:
 *  - File का नाम हम खुद बनाते हैं (random uuid) — user का दिया नाम कभी नहीं
 *  - पढ़ते समय key का format जाँचते हैं, ताकि "../" जैसी चाल न चले
 *  - File सिर्फ owner पढ़ सकता है (mode 600)
 *  - ये folder कभी public URL से नहीं खुलता; सिर्फ admin API से
 */
@Injectable()
export class KycFileStorage {
  private readonly baseDir: string;

  constructor(config: ConfigService) {
    const configuredDir = config.getOrThrow<string>('kyc.storageDir');
    if (isAbsolute(configuredDir)) {
      this.baseDir = configuredDir;
    } else {
      this.baseDir = resolve(process.cwd(), configuredDir);
    }
  }

  /** File save करो; नई storage key लौटाओ। */
  async save(content: Buffer, extension: string): Promise<string> {
    await mkdir(this.baseDir, { recursive: true, mode: 0o700 });
    const storageKey = randomUUID() + '.' + extension;
    // flag 'wx' = file पहले से हो तो error (कभी overwrite नहीं)
    await writeFile(this.pathFor(storageKey), content, {
      flag: 'wx',
      mode: 0o600,
    });
    return storageKey;
  }

  /** File पढ़ने के लिए stream खोलो। */
  open(storageKey: string): ReadStream {
    return createReadStream(this.pathFor(storageKey));
  }

  /** File हटाओ (जैसे DB में save fail हो जाए तब)। न हो तो भी ठीक। */
  async remove(storageKey: string): Promise<void> {
    await rm(this.pathFor(storageKey), { force: true });
  }

  /** Key से पूरा path बनाओ — गलत key पर error। */
  private pathFor(storageKey: string): string {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new Error('Invalid storage key');
    }
    return join(this.baseDir, storageKey);
  }
}
