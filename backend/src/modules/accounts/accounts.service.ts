import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { KycService } from '../kyc/kyc.service.js';
import {
  generateAccountNumber,
  hasKycForAccount,
  maskAccountNumber,
  nextStatus,
} from './account-rules.js';
import {
  AccountAction,
  AccountStatus,
  DEFAULT_CURRENCY,
  OpenableAccountType,
} from './accounts.constants.js';
import { AccountsPolicy } from './accounts.policy.js';

/** Customer को दिखने वाला account। balanceMinor = paise, string में (Rule 03)। */
export interface MyAccount {
  id: string;
  type: string;
  accountNumberMasked: string;
  currency: string;
  balanceMinor: string;
  status: string;
  statusReason: string | null;
  openedAt: string;
  closedAt: string | null;
}

/** Detail में मालिक को पूरा number भी मिलता है। */
export interface MyAccountDetail extends MyAccount {
  accountNumber: string;
}

/** Admin को दिखने वाला account: number सिर्फ masked। */
export interface AdminAccount extends MyAccount {
  userId: string;
}

/** DB से आई row (accounts + ledger balance)। */
interface AccountRow {
  id: string;
  user_id: string;
  type: string;
  account_number: string;
  currency: string;
  status: string;
  status_reason: string | null;
  balance: string;
  created_at: Date;
  closed_at: Date | null;
}

const ACCOUNT_COLUMNS = `a.id, a.user_id, a.type, a.account_number, a.currency,
  a.status, a.status_reason, l.balance, a.created_at, a.closed_at`;

/** Number टकराए तो कितनी बार नया बनाकर कोशिश करें। */
const MAX_NUMBER_ATTEMPTS = 5;

/** Admin list में ज़्यादा से ज़्यादा rows। */
const ADMIN_LIST_LIMIT = 200;

/**
 * Bank accounts: खोलना (customer), देखना, और freeze/unfreeze/close (admin)।
 * Balance सिर्फ ledger_accounts में रहता है — यहाँ से कभी बदला नहीं जाता।
 */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly kycService: KycService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  // ---------------- Customer ----------------

  /** मेरे सारे accounts (बंद वाले भी), नए पहले। */
  async listMine(userId: string): Promise<MyAccount[]> {
    const rows: AccountRow[] = await this.dataSource.query(
      `SELECT ${ACCOUNT_COLUMNS}
         FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id
        WHERE a.user_id = $1
        ORDER BY a.created_at DESC`,
      [userId],
    );
    const accounts: MyAccount[] = [];
    for (const row of rows) {
      accounts.push(toMyAccount(row));
    }
    return accounts;
  }

  /** मेरा एक account। किसी और का हो तो 404 (होना भी न बताओ)। */
  async getMine(userId: string, accountId: string): Promise<MyAccountDetail> {
    const rows: AccountRow[] = await this.dataSource.query(
      `SELECT ${ACCOUNT_COLUMNS}
         FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id
        WHERE a.id = $1 AND a.user_id = $2`,
      [accountId, userId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Account not found');
    }
    const row = rows[0];
    const basic = toMyAccount(row);
    const detail: MyAccountDetail = Object.assign(basic, {
      accountNumber: row.account_number,
    });
    return detail;
  }

  /**
   * नया account खोलो।
   * 1. KYC जाँचो (wallet: MIN, savings: FULL)
   * 2. एक transaction में ledger account (balance 0) + account बनाओ
   * 3. एक प्रकार का एक ही खुला account — DB का unique index रोकता है (409)
   */
  async open(userId: string, type: OpenableAccountType): Promise<MyAccountDetail> {
    const kyc = await this.kycService.getMyStatus(userId);
    if (!hasKycForAccount(type, kyc.approvedLevel)) {
      let needed = 'FULL';
      if (type === OpenableAccountType.Wallet) {
        needed = 'MIN';
      }
      throw new ForbiddenException(
        `KYC level ${needed} must be approved before opening a ${type} account`,
      );
    }

    for (let attempt = 1; attempt <= MAX_NUMBER_ATTEMPTS; attempt++) {
      const accountId = randomUUID();
      const accountNumber = generateAccountNumber();
      try {
        await this.dataSource.transaction(async (manager) => {
          await insertAccount(manager, userId, type, accountId, accountNumber);
        });
      } catch (error) {
        const constraint = uniqueConstraintName(error);
        if (constraint === 'uq_accounts_user_type_open') {
          throw new ConflictException(`You already have an open ${type} account`);
        }
        if (constraint !== null && constraint.startsWith('UQ_')) {
          // Account number टकरा गया (बहुत कम होता है) — नया number लेकर फिर से
          continue;
        }
        throw error;
      }

      // Rule 12: पूरा number log में नहीं
      this.logger.log(`Account ${accountId} opened (${type})`);
      return this.getMine(userId, accountId);
    }

    throw new ConflictException('Could not allocate an account number, try again');
  }

  /**
   * MERCHANT bank account बनाओ (Settlements/Merchant module के लिए), caller के transaction में।
   * एक user का एक ही खुला MERCHANT account (DB unique) — टकराए तो caller को unique violation मिलेगा।
   */
  async createMerchantAccountInTransaction(
    manager: EntityManager,
    userId: string,
  ): Promise<{ accountId: string; ledgerAccountId: string }> {
    const accountId = randomUUID();
    await insertAccount(manager, userId, 'MERCHANT', accountId, generateAccountNumber());
    const rows: { ledger_account_id: string }[] = await manager.query(
      `SELECT ledger_account_id FROM accounts WHERE id = $1`,
      [accountId],
    );
    return { accountId: accountId, ledgerAccountId: rows[0].ledger_account_id };
  }

  // ---------------- Admin ----------------

  /** Accounts की list (filter: status, userId)। Number masked। */
  async list(status: AccountStatus | undefined, userId: string | undefined): Promise<AdminAccount[]> {
    const conditions: string[] = [];
    const params: string[] = [];
    if (status !== undefined) {
      params.push(status);
      conditions.push(`a.status = $${params.length}`);
    }
    if (userId !== undefined) {
      params.push(userId);
      conditions.push(`a.user_id = $${params.length}`);
    }
    let where = '';
    if (conditions.length > 0) {
      where = 'WHERE ' + conditions.join(' AND ');
    }

    const rows: AccountRow[] = await this.dataSource.query(
      `SELECT ${ACCOUNT_COLUMNS}
         FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id
         ${where}
        ORDER BY a.created_at DESC
        LIMIT ${ADMIN_LIST_LIMIT}`,
      params,
    );
    const accounts: AdminAccount[] = [];
    for (const row of rows) {
      accounts.push(toAdminAccount(row));
    }
    return accounts;
  }

  /** एक account (admin)। */
  async get(accountId: string): Promise<AdminAccount> {
    const rows: AccountRow[] = await this.dataSource.query(
      `SELECT ${ACCOUNT_COLUMNS}
         FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id
        WHERE a.id = $1`,
      [accountId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Account not found');
    }
    return toAdminAccount(rows[0]);
  }

  /**
   * Freeze / unfreeze / close।
   * एक transaction में: account row को FOR UPDATE से lock करो, फिर status बदलो।
   * Close से पहले ledger balance 0 होना चाहिए (पैसा फँसा न रह जाए)।
   */
  async changeStatus(
    admin: AuthUser,
    accountId: string,
    action: AccountAction,
    reason: string | null,
  ): Promise<AdminAccount> {
    const account = await this.get(accountId);
    await this.authorizationService.authorize(AccountsPolicy, 'manageAccount', admin, {
      ownerId: account.userId,
    });

    await this.dataSource.transaction(async (manager) => {
      // Lock: एक साथ दो admins हों तो दूसरा पहले के ख़त्म होने तक रुकेगा
      const locked: { status: string; ledger_account_id: string }[] = await manager.query(
        `SELECT status, ledger_account_id FROM accounts WHERE id = $1 FOR UPDATE`,
        [accountId],
      );
      if (locked.length === 0) {
        throw new NotFoundException('Account not found');
      }
      const current = locked[0].status;
      const newStatus = nextStatus(current, action);
      if (newStatus === null) {
        throw new ConflictException(`Cannot ${action.toLowerCase()} an account that is ${current}`);
      }

      if (newStatus === AccountStatus.Closed) {
        const ledgerRows: { balance: string }[] = await manager.query(
          `SELECT balance FROM ledger_accounts WHERE id = $1 FOR UPDATE`,
          [locked[0].ledger_account_id],
        );
        // BIGINT string है — "0" से तुलना, number में नहीं बदलते
        if (ledgerRows[0].balance !== '0') {
          throw new BadRequestException('Account balance must be zero before closing');
        }
      }

      if (newStatus === AccountStatus.Active) {
        await manager.query(
          `UPDATE accounts SET status = 'ACTIVE', status_reason = NULL,
                  version = version + 1, updated_at = now()
            WHERE id = $1`,
          [accountId],
        );
      } else if (newStatus === AccountStatus.Frozen) {
        await manager.query(
          `UPDATE accounts SET status = 'FROZEN', status_reason = $2,
                  version = version + 1, updated_at = now()
            WHERE id = $1`,
          [accountId, reason],
        );
      } else {
        await manager.query(
          `UPDATE accounts SET status = 'CLOSED', status_reason = $2, closed_at = now(),
                  version = version + 1, updated_at = now()
            WHERE id = $1`,
          [accountId, reason],
        );
      }
    });

    this.logger.log(`Account ${accountId}: ${action} by admin ${admin.id}`);
    return this.get(accountId);
  }
}

// ---------------- Helpers ----------------

/** Ledger account (LIABILITY — bank customer का पैसा रखता है) + bank account बनाओ। */
async function insertAccount(
  manager: EntityManager,
  userId: string,
  type: string,
  accountId: string,
  accountNumber: string,
): Promise<void> {
  const ledgerRows: { id: string }[] = await manager.query(
    `INSERT INTO ledger_accounts (code, name, type, currency, balance, is_customer_account)
     VALUES ($1, $2, 'LIABILITY', $3, 0, true)
     RETURNING id`,
    [`CUST-${accountId}`, `Customer ${type} account`, DEFAULT_CURRENCY],
  );
  await manager.query(
    `INSERT INTO accounts (id, user_id, type, account_number, currency, status, ledger_account_id)
     VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6)`,
    [accountId, userId, type, accountNumber, DEFAULT_CURRENCY, ledgerRows[0].id],
  );
}

/** DB row → customer वाला रूप। */
function toMyAccount(row: AccountRow): MyAccount {
  let closedAt: string | null = null;
  if (row.closed_at !== null) {
    closedAt = new Date(row.closed_at).toISOString();
  }
  return {
    id: row.id,
    type: row.type,
    accountNumberMasked: maskAccountNumber(row.account_number),
    currency: row.currency,
    balanceMinor: String(row.balance),
    status: row.status,
    statusReason: row.status_reason,
    openedAt: new Date(row.created_at).toISOString(),
    closedAt: closedAt,
  };
}

/** DB row → admin वाला रूप (number masked)। */
function toAdminAccount(row: AccountRow): AdminAccount {
  const basic = toMyAccount(row);
  const adminView: AdminAccount = Object.assign(basic, { userId: row.user_id });
  return adminView;
}

/** Unique violation हो तो उसकी constraint का नाम, वरना null। */
function uniqueConstraintName(error: unknown): string | null {
  if (!(error instanceof QueryFailedError)) {
    return null;
  }
  const driverError = error.driverError as { code?: string; constraint?: string };
  if (driverError.code !== '23505') {
    return null;
  }
  if (driverError.constraint === undefined) {
    return '';
  }
  return driverError.constraint;
}
