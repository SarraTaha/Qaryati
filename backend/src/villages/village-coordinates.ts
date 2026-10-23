import { BadRequestException } from '@nestjs/common';

/**
 * Domain rules for village coordinates.
 *
 * Coordinates are handled as decimal STRINGS end to end (request -> service ->
 * PostgreSQL numeric(9,6) -> response). They are never converted to a JS
 * number for storage, so no precision can be lost silently. Number() is used
 * only for the range comparison, which is safe for at most 6 decimal places.
 */
export type CoordinateKind = 'latitude' | 'longitude';

export const COORDINATE_LIMITS: Record<CoordinateKind, number> = {
  latitude: 90,
  longitude: 180,
};

export const COORDINATE_MAX_DECIMALS = 6;

/** Optional minus, 1-3 integer digits, optional fraction of 1-6 digits. */
const COORDINATE_FORMAT = /^-?\d{1,3}(\.\d{1,6})?$/;

export function isValidCoordinate(
  kind: CoordinateKind,
  value: unknown,
): value is string {
  if (typeof value !== 'string' || !COORDINATE_FORMAT.test(value)) {
    return false;
  }
  return Math.abs(Number(value)) <= COORDINATE_LIMITS[kind];
}

export const COORDINATE_PAIR_MESSAGE =
  'latitude and longitude must be provided together';

export function coordinateRangeMessage(kind: CoordinateKind): string {
  const limit = COORDINATE_LIMITS[kind];
  return `${kind} must be a decimal between -${limit} and ${limit} with at most ${COORDINATE_MAX_DECIMALS} decimal places`;
}

/**
 * Service-level guard. The DTO validator already checks incoming requests;
 * this keeps the rule true for any other caller (for example a future update
 * operation that merges partial data).
 */
export function assertValidCoordinates(
  latitude: string | null | undefined,
  longitude: string | null | undefined,
): void {
  const hasLatitude = latitude !== null && latitude !== undefined;
  const hasLongitude = longitude !== null && longitude !== undefined;

  if (hasLatitude !== hasLongitude) {
    throw new BadRequestException(COORDINATE_PAIR_MESSAGE);
  }
  if (hasLatitude && !isValidCoordinate('latitude', latitude)) {
    throw new BadRequestException(coordinateRangeMessage('latitude'));
  }
  if (hasLongitude && !isValidCoordinate('longitude', longitude)) {
    throw new BadRequestException(coordinateRangeMessage('longitude'));
  }
}
