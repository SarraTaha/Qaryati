import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import {
  COORDINATE_PAIR_MESSAGE,
  coordinateRangeMessage,
  isValidCoordinate,
  type CoordinateKind,
} from '../village-coordinates';

const PARTNER: Record<CoordinateKind, CoordinateKind> = {
  latitude: 'longitude',
  longitude: 'latitude',
};

function isMissing(value: unknown): boolean {
  return value === undefined || value === null;
}

function IsCoordinateValue(
  kind: CoordinateKind,
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol): void => {
    registerDecorator({
      name: 'isCoordinate',
      target: target.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const partner = (args.object as Record<string, unknown>)[
            PARTNER[kind]
          ];
          if (isMissing(value)) {
            // Omitted is fine only when the other coordinate is omitted too.
            return isMissing(partner);
          }
          return isValidCoordinate(kind, value);
        },
        defaultMessage(args: ValidationArguments): string {
          return isMissing(args.value)
            ? COORDINATE_PAIR_MESSAGE
            : coordinateRangeMessage(kind);
        },
      },
    });
  };
}

/**
 * Marks a DTO property as an optional coordinate that must come together with
 * its partner. A JSON number is accepted for convenience and converted to its
 * decimal string; the value is never stored as a JS number.
 */
export function Coordinate(kind: CoordinateKind): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'number' ? String(value) : value,
    ),
    IsCoordinateValue(kind),
  );
}
