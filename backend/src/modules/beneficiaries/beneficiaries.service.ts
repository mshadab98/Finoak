import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { maskAccountNumber } from '../accounts/account-rules.js';
import { countUpdatedRows } from '../../common/utils/count-updated-rows.js';

/** नया beneficiary कितने मिनट बाद पैसा पा सकता है (fraud से बचाव)। */
export const BENEFICIARY_COOLING_MINUTES = 30;

/** User को दिखने वाला beneficiary। पूरा number और पूरा नाम कभी नहीं (Rule 12)। */
export interface BeneficiaryView {
  id: string;
  nickname: string;
  holderName: string;
  accountType: string;
  accountNumberMasked: string;
  activatedAt: string;
  canTransferNow: boolean;
  addedAt: string;
}

interface BeneficiaryRow {
  id: string;
  nickname: string;
  activated_at: Date;
  created_at: Date;
  account_type: string;
  account_number: string;
  full_name: string;
  ready: boolean;
}

const BENEFICIARY_SELECT = `
  SELECT b.id, b.nickname, b.activated_at, b.created_at,
         a.type AS account_type, a.account_number, u.full_name,
         b.activated_at <= now() AS ready
    FROM beneficiaries b
    JOIN accounts a ON a.id = b.account_id
    JOIN users u ON u.id = a.user_id`;

/** एक user के ज़्यादा से ज़्यादा beneficiaries। */
const MAX_BENEFICIARIES = 50;

/**
 * Beneficiaries: जिन्हें पैसा भेजना है (अभी सिर्फ Finoak के दूसरे users)।
 * अपने खुद के accounts के बीच पैसा "self transfer" से जाता है, beneficiary नहीं चाहिए।
 */
@Injectable()
export class BeneficiariesService {
  private readonly logger = new Logger(BeneficiariesService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<BeneficiaryView[]> {
    const rows: BeneficiaryRow[] = await this.dataSource.query(
      `${BENEFICIARY_SELECT}
        WHERE b.owner_user_id = $1 AND b.status = 'ACTIVE'
        ORDER BY b.created_at DESC`,
      [userId],
    );
    const views: BeneficiaryView[] = [];
    for (const row of rows) {
      views.push(toView(row));
    }
    return views;
  }

  async get(userId: string, beneficiaryId: string): Promise<BeneficiaryView> {
    const rows: BeneficiaryRow[] = await this.dataSource.query(
      `${BENEFICIARY_SELECT}
        WHERE b.id = $1 AND b.owner_user_id = $2 AND b.status = 'ACTIVE'`,
      [beneficiaryId, userId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Beneficiary not found');
    }
    return toView(rows[0]);
  }

  /** Account number से beneficiary जोड़ो। */
  async add(userId: string, accountNumber: string, nickname: string): Promise<BeneficiaryView> {
    const accounts: { id: string; user_id: string; status: string }[] =
      await this.dataSource.query(
        `SELECT id, user_id, status FROM accounts WHERE account_number = $1`,
        [accountNumber],
      );
    if (accounts.length === 0 || accounts[0].status !== 'ACTIVE') {
      throw new NotFoundException('No active Finoak account with this number');
    }
    const account = accounts[0];
    if (account.user_id === userId) {
      throw new BadRequestException(
        'This is your own account — use a self transfer instead',
      );
    }

    const countRows: { count: string }[] = await this.dataSource.query(
      `SELECT count(*) FROM beneficiaries WHERE owner_user_id = $1 AND status = 'ACTIVE'`,
      [userId],
    );
    if (Number(countRows[0].count) >= MAX_BENEFICIARIES) {
      throw new BadRequestException(`You can save up to ${MAX_BENEFICIARIES} beneficiaries`);
    }

    let beneficiaryId = '';
    try {
      const inserted: { id: string }[] = await this.dataSource.query(
        `INSERT INTO beneficiaries (owner_user_id, account_id, nickname, status, activated_at)
         VALUES ($1, $2, $3, 'ACTIVE', now() + make_interval(mins => $4))
         RETURNING id`,
        [userId, account.id, nickname, BENEFICIARY_COOLING_MINUTES],
      );
      beneficiaryId = inserted[0].id;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This account is already in your beneficiaries');
      }
      throw error;
    }

    this.logger.log(`Beneficiary ${beneficiaryId} added`);
    return this.get(userId, beneficiaryId);
  }

  /** हटाओ (row रहती है, status REMOVED)। */
  async remove(userId: string, beneficiaryId: string): Promise<void> {
    const result: unknown[] = await this.dataSource.query(
      `UPDATE beneficiaries SET status = 'REMOVED', updated_at = now()
        WHERE id = $1 AND owner_user_id = $2 AND status = 'ACTIVE'
        RETURNING id`,
      [beneficiaryId, userId],
    );
    if (countUpdatedRows(result) === 0) {
      throw new NotFoundException('Beneficiary not found');
    }
  }
}

/** "Mohd Shadab" → "Mohd S." (पूरा नाम नहीं दिखाते)। */
export function maskHolderName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0 || parts[0] === '') {
    return 'Finoak user';
  }
  if (parts.length === 1) {
    return parts[0];
  }
  const lastPart = parts[parts.length - 1];
  return parts[0] + ' ' + lastPart.charAt(0).toUpperCase() + '.';
}

function toView(row: BeneficiaryRow): BeneficiaryView {
  return {
    id: row.id,
    nickname: row.nickname,
    holderName: maskHolderName(row.full_name),
    accountType: row.account_type,
    accountNumberMasked: maskAccountNumber(row.account_number),
    activatedAt: new Date(row.activated_at).toISOString(),
    canTransferNow: row.ready,
    addedAt: new Date(row.created_at).toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string };
  return driverError.code === '23505';
}
