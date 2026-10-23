import { BadRequestException } from '@nestjs/common';
import {
  assertValidCoordinates,
  COORDINATE_PAIR_MESSAGE,
  isValidCoordinate,
} from './village-coordinates';

describe('village coordinates', () => {
  describe('isValidCoordinate', () => {
    it.each([
      ['latitude', '0'],
      ['latitude', '90'],
      ['latitude', '-90'],
      ['latitude', '90.000000'],
      ['latitude', '31.620400'],
      ['longitude', '180'],
      ['longitude', '-180'],
      ['longitude', '35.117100'],
    ] as const)('accepts %s %s', (kind, value) => {
      expect(isValidCoordinate(kind, value)).toBe(true);
    });

    it.each([
      ['latitude', '90.000001'],
      ['latitude', '-91'],
      ['latitude', '181'],
      ['longitude', '180.000001'],
      ['longitude', '-181'],
      ['latitude', '31.1234567'], // 7 decimals
      ['latitude', '1e1'],
      ['latitude', 'abc'],
      ['latitude', ''],
      ['latitude', '+31'],
      ['latitude', 31],
      ['latitude', null],
    ] as const)('rejects %s %p', (kind, value) => {
      expect(isValidCoordinate(kind, value)).toBe(false);
    });
  });

  describe('assertValidCoordinates', () => {
    it('accepts both omitted', () => {
      expect(() => assertValidCoordinates(null, null)).not.toThrow();
      expect(() => assertValidCoordinates(undefined, undefined)).not.toThrow();
    });

    it('accepts a valid pair', () => {
      expect(() => assertValidCoordinates('31.6204', '35.1171')).not.toThrow();
    });

    it('rejects latitude without longitude', () => {
      expect(() => assertValidCoordinates('31.6', null)).toThrow(
        COORDINATE_PAIR_MESSAGE,
      );
    });

    it('rejects longitude without latitude', () => {
      expect(() => assertValidCoordinates(undefined, '35.1')).toThrow(
        BadRequestException,
      );
    });

    it('rejects out-of-range values', () => {
      expect(() => assertValidCoordinates('91', '35')).toThrow(
        BadRequestException,
      );
      expect(() => assertValidCoordinates('31', '181')).toThrow(
        BadRequestException,
      );
    });
  });
});
