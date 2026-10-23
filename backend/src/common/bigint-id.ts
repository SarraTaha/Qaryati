/**
 * Helpers for PostgreSQL BIGINT identifiers.
 *
 * BIGINT values go up to 9223372036854775807, which is larger than
 * Number.MAX_SAFE_INTEGER (9007199254740991). To avoid silent rounding we keep
 * IDs as strings everywhere and only use BigInt() to compare against the limit.
 */
export const BIGINT_ID_MAX = 9223372036854775807n;

/** Digits only, no leading zero, at most 19 digits. */
const POSITIVE_INTEGER_STRING = /^[1-9]\d{0,18}$/;

export const BIGINT_ID_MESSAGE =
  'must be a positive integer string between 1 and 9223372036854775807';

export function isPositiveBigIntString(value: unknown): value is string {
  if (typeof value !== 'string' || !POSITIVE_INTEGER_STRING.test(value)) {
    return false;
  }
  return BigInt(value) <= BIGINT_ID_MAX;
}
