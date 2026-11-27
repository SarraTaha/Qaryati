import {
  InvalidVerificationTransitionError,
  transitionVerificationStatus,
  VerificationStatus,
} from './verification-workflow';

describe('Verification workflow', () => {
  it('allows submitting a draft for review', () => {
    expect(
      transitionVerificationStatus(VerificationStatus.Draft, 'SUBMIT'),
    ).toBe(VerificationStatus.PendingReview);
  });

  it('allows verifying a pending record', () => {
    expect(
      transitionVerificationStatus(VerificationStatus.PendingReview, 'VERIFY'),
    ).toBe(VerificationStatus.Verified);
  });

  it('allows rejecting a pending record', () => {
    expect(
      transitionVerificationStatus(VerificationStatus.PendingReview, 'REJECT'),
    ).toBe(VerificationStatus.Rejected);
  });

  it('allows revising a rejected record back to draft', () => {
    expect(
      transitionVerificationStatus(VerificationStatus.Rejected, 'REVISE'),
    ).toBe(VerificationStatus.Draft);
  });

  it('does not allow verifying a draft directly', () => {
    expect(() =>
      transitionVerificationStatus(VerificationStatus.Draft, 'VERIFY'),
    ).toThrow(InvalidVerificationTransitionError);
  });

  it('does not allow an already verified record to be submitted again', () => {
    expect(() =>
      transitionVerificationStatus(VerificationStatus.Verified, 'SUBMIT'),
    ).toThrow(InvalidVerificationTransitionError);
  });

  it('does not allow rejecting an unsubmitted draft', () => {
    expect(() =>
      transitionVerificationStatus(VerificationStatus.Draft, 'REJECT'),
    ).toThrow(InvalidVerificationTransitionError);
  });

  it('does not allow revising a pending record', () => {
    expect(() =>
      transitionVerificationStatus(VerificationStatus.PendingReview, 'REVISE'),
    ).toThrow(InvalidVerificationTransitionError);
  });
});
