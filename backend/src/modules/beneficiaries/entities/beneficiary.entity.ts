import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Account } from '../../accounts/entities/account.entity.js';
import { User } from '../../users/user.entity.js';

/**
 * Beneficiary: जिसे मैं पैसा भेज सकता हूँ (अभी सिर्फ Finoak के accounts)।
 * activated_at = जोड़ने के बाद cooling period; उससे पहले transfer नहीं (fraud से बचाव)।
 * हटाने पर row मिटती नहीं — status REMOVED।
 */
@Entity('beneficiaries')
@Index('ix_beneficiaries_owner', ['ownerUserId'])
@Index('uq_beneficiaries_owner_account_active', ['ownerUserId', 'accountId'], {
  unique: true,
  where: `status = 'ACTIVE'`,
})
@Check('chk_beneficiaries_status', `status IN ('ACTIVE', 'REMOVED')`)
export class Beneficiary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id', foreignKeyConstraintName: 'fk_beneficiaries_owner' })
  owner?: User;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id', foreignKeyConstraintName: 'fk_beneficiaries_account' })
  account?: Account;

  @Column({ type: 'varchar', length: 40 })
  nickname: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ name: 'activated_at', type: 'timestamptz' })
  activatedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
