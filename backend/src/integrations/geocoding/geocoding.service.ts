import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GEOCODING_PROVIDER,
  type GeocodingProvider,
  type GeocodingResult,
} from './geocoding-provider.interface';

interface CacheEntry {
  results: GeocodingResult[];
  expiresAt: number;
}

/**
 * Coordinates requests to the geocoding provider.
 *
 * - Uses a bounded, in-memory cache.
 * - Prevents overlapping requests for the same search.
 * - Limits new outbound requests to at most one per second.
 * - Does not automatically retry provider failures.
 * - Never modifies village records.
 */
@Injectable()
export class GeocodingService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly pending = new Map<string, Promise<GeocodingResult[]>>();

  private readonly cacheTtlMs: number;
  private readonly maxCacheItems: number;

  private readonly minRequestIntervalMs = 1100;
  private nextAllowedRequestAt = 0;

  constructor(
    @Inject(GEOCODING_PROVIDER)
    private readonly provider: GeocodingProvider,
    private readonly config: ConfigService,
  ) {
    this.cacheTtlMs =
      this.config.getOrThrow<number>('GEOCODING_CACHE_TTL_SECONDS') * 1000;

    this.maxCacheItems = this.config.getOrThrow<number>(
      'GEOCODING_CACHE_MAX_ITEMS',
    );
  }

  async search(query: string): Promise<GeocodingResult[]> {
    const normalizedQuery = query.trim().replace(/\s+/g, ' ');
    const cacheKey = normalizedQuery.toLocaleLowerCase();

    const now = Date.now();
    const cached = this.cache.get(cacheKey);

    if (cached) {
      if (cached.expiresAt > now) {
        // Refresh insertion order for bounded LRU eviction.
        this.cache.delete(cacheKey);
        this.cache.set(cacheKey, cached);

        return cached.results.map((result) => ({ ...result }));
      }

      this.cache.delete(cacheKey);
    }

    const existingRequest = this.pending.get(cacheKey);

    if (existingRequest) {
      const results = await existingRequest;
      return results.map((result) => ({ ...result }));
    }

    // Reserve the next outbound slot synchronously, before
    // starting any asynchronous operation.
    if (now < this.nextAllowedRequestAt) {
      throw new ServiceUnavailableException(
        'Geocoding is temporarily busy. Please try again shortly.',
      );
    }

    this.nextAllowedRequestAt = now + this.minRequestIntervalMs;

    const requestPromise = this.provider.search(normalizedQuery);

    this.pending.set(cacheKey, requestPromise);

    try {
      const results = await requestPromise;

      this.storeInCache(cacheKey, results);

      return results.map((result) => ({ ...result }));
    } finally {
      this.pending.delete(cacheKey);
    }
  }

  private storeInCache(key: string, results: GeocodingResult[]): void {
    const now = Date.now();

    // Remove expired entries before adding new ones.
    for (const [cacheKey, entry] of this.cache) {
      if (entry.expiresAt <= now) {
        this.cache.delete(cacheKey);
      }
    }

    // Move an existing key to the newest position.
    this.cache.delete(key);

    this.cache.set(key, {
      results: results.map((result) => ({ ...result })),
      expiresAt: now + this.cacheTtlMs,
    });

    // Map retains insertion order; remove oldest entries
    // when the configured memory limit is reached.
    while (this.cache.size > this.maxCacheItems) {
      const oldestKey = this.cache.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.cache.delete(oldestKey);
    }
  }
}
