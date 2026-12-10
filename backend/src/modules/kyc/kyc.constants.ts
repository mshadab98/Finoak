/** KYC का level: MIN = basic, FULL = पूरा। */
export enum KycLevel {
  Min = 'MIN',
  Full = 'FULL',
}

/** KYC request की हालत। */
export enum KycStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
}

/** KYC किसका है: user या merchant (merchant बाद के module में)। */
export enum KycSubjectType {
  User = 'USER',
  Merchant = 'MERCHANT',
}

/** कौन से documents चलते हैं। */
export enum KycDocumentType {
  Aadhaar = 'AADHAAR',
  Pan = 'PAN',
  Passport = 'PASSPORT',
  DrivingLicence = 'DRIVING_LICENCE',
}

/**
 * Rule 16: सिर्फ dummy documents।
 * हर document number "DUMMY-" से शुरू होना चाहिए, ताकि गलती से भी
 * कोई असली Aadhaar/PAN number system में न आए।
 */
export const DUMMY_NUMBER_PATTERN = /^DUMMY-[A-Z0-9]{4,30}$/;

/** File की सबसे बड़ी size: 2 MB। */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
