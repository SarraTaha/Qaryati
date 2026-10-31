import { environmentValidationSchema } from './environment.schema';

describe('Throttler environment configuration', () => {
  const validate = (values: Record<string, unknown>) => {
    const result = environmentValidationSchema.validate(
      { NODE_ENV: 'test', ...values },
      { abortEarly: false },
    );

    return {
      error: result.error,
      value: result.value as Record<string, unknown>,
    };
  };

  it('uses secure defaults', () => {
    const result = validate({});

    expect(result.error).toBeUndefined();
    expect(result.value.THROTTLE_TTL_MS).toBe(60000);
    expect(result.value.THROTTLE_LIMIT).toBe(100);
  });

  it('allows custom values in test environment', () => {
    const result = validate({
      THROTTLE_TTL_MS: 60000,
      THROTTLE_LIMIT: 10000,
    });

    expect(result.error).toBeUndefined();
    expect(result.value.THROTTLE_LIMIT).toBe(10000);
  });

  it('rejects a zero request limit', () => {
    const result = validate({ THROTTLE_LIMIT: 0 });

    expect(result.error).toBeDefined();
  });

  it('rejects a TTL below the minimum', () => {
    const result = validate({ THROTTLE_TTL_MS: 500 });

    expect(result.error).toBeDefined();
  });

  it('rejects an excessive production limit', () => {
    const result = validate({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      THROTTLE_LIMIT: 10000,
    });

    expect(result.error).toBeDefined();
    expect(
      result.error?.details.some(
        (detail) => detail.path.join('.') === 'THROTTLE_LIMIT',
      ),
    ).toBe(true);
  });
});
