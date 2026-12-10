import { registerAs } from '@nestjs/config';

/** KYC की settings। Key सिर्फ env से आती है (Rule 02)। */
export default registerAs('kyc', () => {
  let storageDir = process.env.KYC_STORAGE_DIR;
  if (storageDir === undefined || storageDir === '') {
    storageDir = 'storage/kyc';
  }
  return {
    encryptionKey: process.env.KYC_ENCRYPTION_KEY,
    storageDir: storageDir,
  };
});
