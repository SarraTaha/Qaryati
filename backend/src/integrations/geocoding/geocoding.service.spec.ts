import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  GeocodingProvider,
  GeocodingResult,
} from './geocoding-provider.interface';
import { GeocodingService } from './geocoding.service';

const location: GeocodingResult = {
  displayName: 'Hebron, Palestine',
  latitude: 31.5326,
  longitude: 35.0998,
  provider: 'nominatim',
  externalId: '123456',
};

describe('GeocodingService', () => {
  let service: GeocodingService;
  let provider: jest.Mocked<GeocodingProvider>;

  beforeEach(() => {
    provider = {
      search: jest.fn().mockResolvedValue([location]),
    };

    const config = {
      getOrThrow: jest.fn((key: string): number => {
        const values: Record<string, number> = {
          GEOCODING_CACHE_TTL_SECONDS: 60,
          GEOCODING_CACHE_MAX_ITEMS: 2,
        };
        return values[key];
      }),
    };

    service = new GeocodingService(
      provider,
      config as unknown as ConfigService,
    );
  });

  it('returns normalized results for a successful search', async () => {
    const result = await service.search('Hebron');

    expect(result).toEqual([location]);
    expect(provider.search.mock.calls).toContainEqual(['Hebron']);
    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('returns an empty array when the provider finds no results', async () => {
    provider.search.mockResolvedValue([]);

    await expect(service.search('Unknown place')).resolves.toEqual([]);
  });

  it('normalizes whitespace in the search query', async () => {
    await service.search('  Beit   Ummar  ');

    expect(provider.search.mock.calls).toContainEqual(['Beit Ummar']);
  });

  it('returns cached results for a repeated query', async () => {
    await service.search('Hebron');
    const secondResult = await service.search('  HEBRON  ');

    expect(secondResult).toEqual([location]);
    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('protects cached results from caller mutation', async () => {
    const firstResult = await service.search('Hebron');
    firstResult[0].displayName = 'Changed by caller';

    const secondResult = await service.search('Hebron');

    expect(secondResult[0].displayName).toBe('Hebron, Palestine');
    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('shares one pending request for concurrent identical queries', async () => {
    let resolveSearch!: (results: GeocodingResult[]) => void;

    provider.search.mockImplementation(
      () =>
        new Promise<GeocodingResult[]>((resolve) => {
          resolveSearch = resolve;
        }),
    );

    const first = service.search('Hebron');
    const second = service.search('  hebron ');

    expect(provider.search.mock.calls).toHaveLength(1);

    resolveSearch([location]);

    await expect(first).resolves.toEqual([location]);
    await expect(second).resolves.toEqual([location]);
  });

  it('rejects a different uncached query during the rate-limit interval', async () => {
    await service.search('Hebron');

    await expect(service.search('Ramallah')).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('propagates provider errors without retrying automatically', async () => {
    provider.search.mockRejectedValue(
      new ServiceUnavailableException('Provider unavailable'),
    );

    await expect(service.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('does not cache failed requests', async () => {
    provider.search.mockRejectedValueOnce(
      new ServiceUnavailableException('Provider unavailable'),
    );

    await expect(service.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );

    // Failed lookups must not become successful cache entries.
    expect(provider.search.mock.calls).toHaveLength(1);
  });

  it('does not expose its internal cache through returned objects', async () => {
    const result = await service.search('Hebron');

    expect(result).not.toBe(await service.search('Hebron'));
    expect(result).toEqual([location]);
  });
});
