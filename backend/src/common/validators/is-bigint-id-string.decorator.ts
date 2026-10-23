import { registerDecorator, type ValidationOptions } from 'class-validator';
import { BIGINT_ID_MESSAGE, isPositiveBigIntString } from '../bigint-id';

/**
 * class-validator decorator: the property must be a string holding a positive
 * BIGINT. JSON numbers are rejected on purpose because they may already have
 * lost precision before reaching the server.
 */
export function IsBigIntIdString(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol): void => {
    registerDecorator({
      name: 'isBigIntIdString',
      target: target.constructor,
      propertyName: String(propertyName),
      options: {
        message: `${String(propertyName)} ${BIGINT_ID_MESSAGE}`,
        ...validationOptions,
      },
      validator: {
        validate: (value: unknown): boolean => isPositiveBigIntString(value),
      },
    });
  };
}
