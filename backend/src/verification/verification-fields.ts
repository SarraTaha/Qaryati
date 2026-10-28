import { Column } from 'typeorm';
import { VerificationStatus } from './verification-workflow';

export class VerificationFields {
  @Column({
    name: 'verification_status',
    type: 'text',
    default: VerificationStatus.Draft,
  })
  status!: VerificationStatus;

  @Column({
    name: 'reviewed_by_user_id',
    type: 'bigint',
    nullable: true,
  })
  reviewedByUserId!: string | null;

  @Column({
    name: 'reviewed_at',
    type: 'timestamptz',
    nullable: true,
  })
  reviewedAt!: Date | null;

  @Column({
    name: 'rejection_reason',
    type: 'text',
    nullable: true,
  })
  rejectionReason!: string | null;
}
