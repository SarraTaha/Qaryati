export enum VerificationStatus {
  Draft = 'DRAFT',
  PendingReview = 'PENDING_REVIEW',
  Verified = 'VERIFIED',
  Rejected = 'REJECTED',
}

export type VerificationAction = 'SUBMIT' | 'VERIFY' | 'REJECT' | 'REVISE';

const allowedTransitions: Record<
  VerificationAction,
  {
    from: VerificationStatus;
    to: VerificationStatus;
  }
> = {
  SUBMIT: {
    from: VerificationStatus.Draft,
    to: VerificationStatus.PendingReview,
  },
  VERIFY: {
    from: VerificationStatus.PendingReview,
    to: VerificationStatus.Verified,
  },
  REJECT: {
    from: VerificationStatus.PendingReview,
    to: VerificationStatus.Rejected,
  },
  REVISE: {
    from: VerificationStatus.Rejected,
    to: VerificationStatus.Draft,
  },
};

export class InvalidVerificationTransitionError extends Error {
  constructor(
    readonly status: VerificationStatus,
    readonly action: VerificationAction,
  ) {
    super(`Cannot ${action} a record in ${status} status`);
    this.name = 'InvalidVerificationTransitionError';
  }
}

export function transitionVerificationStatus(
  currentStatus: VerificationStatus,
  action: VerificationAction,
): VerificationStatus {
  const transition = allowedTransitions[action];

  if (currentStatus !== transition.from) {
    throw new InvalidVerificationTransitionError(currentStatus, action);
  }

  return transition.to;
}
