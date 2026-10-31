import Joi from 'joi';

export const environmentValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api'),
  API_VERSION: Joi.string().default('1'),
  FRONTEND_ORIGIN: Joi.string().uri().default('http://localhost:5173'),
  DATABASE_HOST: Joi.string().default('localhost'),
  DATABASE_PORT: Joi.number().port().default(5432),
  DATABASE_NAME: Joi.string().default('qaryati'),
  DATABASE_USER: Joi.string().default('qaryati'),
  DATABASE_PASSWORD: Joi.string().min(8).default('change-me'),
  DATABASE_POOL_SIZE: Joi.number().integer().min(1).max(50).default(10),
  JWT_ACCESS_SECRET: Joi.string()
    .min(32)
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.required(),
      otherwise: Joi.string().default(
        'development-access-secret-change-before-production',
      ),
    }),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().min(1).max(90).default(7),
    // API rate limiting
  THROTTLE_TTL_MS: Joi.number()
    .integer()
    .min(1000)
    .max(600000)
    .default(60000),

  THROTTLE_LIMIT: Joi.number()
    .integer()
    .min(1)
    .max(100000)
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.number().max(100),
      otherwise: Joi.number(),
    })
    .default(100),

  // External geocoding provider configuration
  GEOCODING_BASE_URL: Joi.string()
    .uri({ scheme: ['https'] })
    .default('https://nominatim.openstreetmap.org'),
  GEOCODING_TIMEOUT_MS: Joi.number()
    .integer()
    .min(1000)
    .max(15000)
    .default(5000),
  GEOCODING_CACHE_TTL_SECONDS: Joi.number()
    .integer()
    .min(60)
    .max(86400)
    .default(86400),
  GEOCODING_CACHE_MAX_ITEMS: Joi.number()
    .integer()
    .min(1)
    .max(1000)
    .default(500),
  GEOCODING_USER_AGENT: Joi.string()
    .trim()
    .min(10)
    .max(250)
    .default('Qaryati-University-Project'),
});
