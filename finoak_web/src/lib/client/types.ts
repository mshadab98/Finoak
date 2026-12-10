/** Backend के admin जवाबों के types। Paise हमेशा string (Rule 03)। */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  status: string;
  roles: string[];
  failedLoginCount: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Role {
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

export interface KycRequest {
  id: string;
  subjectType: string;
  subjectId: string;
  level: string;
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  submittedAt: string;
}

export interface KycDocument {
  id: string;
  documentType: string;
  numberMasked: string;
  mimeType: string;
  sizeBytes: number;
  fileSha256: string;
  uploadedAt: string;
}

export interface AdminAccount {
  id: string;
  userId: string;
  type: string;
  accountNumberMasked: string;
  currency: string;
  balanceMinor: string;
  status: string;
  statusReason: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface Party {
  accountId: string;
  userId: string;
  accountNumberMasked: string;
  holderName: string;
  accountType: string;
}

export interface AdminTransaction {
  id: string;
  type: string;
  status: string;
  amountMinor: string;
  currency: string;
  from: Party | null;
  to: Party;
  journalEntryId: string;
  initiatedBy: string;
  note: string | null;
  reversesTransactionId: string | null;
  reversedByTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLine {
  ledgerAccountId: string;
  ledgerAccountCode: string;
  ledgerAccountType: string;
  direction: string;
  amountMinor: string;
  balanceAfterMinor: string;
}

export interface Journal {
  id: string;
  type: string;
  referenceType: string;
  referenceId: string;
  description: string;
  createdBy: string | null;
  createdAt: string;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  lines: JournalLine[];
  totalDebitMinor: string;
  totalCreditMinor: string;
}

export interface LedgerAccount {
  id: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  balanceMinor: string;
  isCustomerAccount: boolean;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  journalEntryId: string;
  journalType: string;
  direction: string;
  amountMinor: string;
  balanceAfterMinor: string;
  createdAt: string;
}

export interface TrialBalance {
  currency: string;
  rows: { type: string; debitMinor: string; creditMinor: string; balanceMinor: string }[];
  totalDebitMinor: string;
  totalCreditMinor: string;
  equationDifferenceMinor: string;
  balanced: boolean;
  generatedAt: string;
}

export interface ReconciliationRun {
  id: string;
  trigger: string;
  triggeredBy: string | null;
  status: string;
  accountsChecked: number;
  journalsChecked: number;
  transactionsChecked: number;
  mismatchCount: number;
  startedAt: string;
  finishedAt: string;
}

export interface ReconciliationRecord {
  id: string;
  runId: string;
  checkCode: string;
  ledgerAccountId: string | null;
  referenceId: string | null;
  expectedMinor: string;
  actualMinor: string;
  differenceMinor: string;
  status: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface Merchant {
  id: string;
  ownerUserId: string;
  legalName: string;
  displayName: string;
  status: string;
  feeBps: number;
  settlementAccountId: string;
  settlementAccountNumberMasked: string;
  pendingLedgerAccountId: string;
  pendingBalanceMinor: string;
  availableBalanceMinor: string;
  createdAt: string;
}

export interface Settlement {
  id: string;
  merchantId: string;
  periodEnd: string;
  currency: string;
  grossMinor: string;
  feesMinor: string;
  refundsMinor: string;
  netMinor: string;
  itemCount: number;
  status: string;
  journalEntryId: string;
  trigger: string;
  createdBy: string | null;
  createdAt: string;
}
