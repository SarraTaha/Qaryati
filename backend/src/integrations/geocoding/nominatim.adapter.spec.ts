import {
  BadGatewayException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NominatimAdapter } from './nominatim.adapter';

describe('NominatimAdapter', () => {
  let adapter: NominatimAdapter;
  let fetchMock: jest.Mock;
  const originalFetch = globalThis.fetch;

  const validLocation = {
    place_id: 123456,
    display_name: 'Hebron, Palestine',
    lat: '31.5326',
    lon: '35.0998',
  };

  const mockResponse = (status: number, body: unknown): Response =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: jest.fn().mockResolvedValue(body),
    }) as unknown as Response;

  beforeEach(() => {
    const config = {
      getOrThrow: jest.fn((key: string): string | number => {
        const values: Record<string, string | number> = {
          GEOCODING_BASE_URL: 'https://nominatim.openstreetmap.org',
          GEOCODING_TIMEOUT_MS: 5000,
          GEOCODING_USER_AGENT: 'Qaryati-Test/1.0 (contact: test@example.com)',
        };

        return values[key];
      }),
    };

    adapter = new NominatimAdapter(config as unknown as ConfigService);

    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('returns normalized results after a successful lookup', async () => {
    fetchMock.mockResolvedValue(mockResponse(200, [validLocation]));

    await expect(adapter.search('Hebron')).resolves.toEqual([
      {
        displayName: 'Hebron, Palestine',
        latitude: 31.5326,
        longitude: 35.0998,
        provider: 'nominatim',
        externalId: '123456',
      },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns an empty array when no places match', async () => {
    fetchMock.mockResolvedValue(mockResponse(200, []));

    await expect(adapter.search('Unknown village')).resolves.toEqual([]);
  });

  it('uses a parameterized URL and identifying request headers', async () => {
    fetchMock.mockResolvedValue(mockResponse(200, []));

    await adapter.search('بيت أمر & test');

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [requestedUrl, options] = fetchMock.mock.calls[0] as [
      URL,
      RequestInit,
    ];

    expect(requestedUrl.pathname).toBe('/search');
    expect(requestedUrl.searchParams.get('q')).toBe('بيت أمر & test');
    expect(requestedUrl.searchParams.get('format')).toBe('jsonv2');
    expect(requestedUrl.searchParams.get('limit')).toBe('5');
    expect(options.method).toBe('GET');
    expect(options.headers).toMatchObject({
      'User-Agent': 'Qaryati-Test/1.0 (contact: test@example.com)',
      Accept: 'application/json',
    });
    expect(options.signal).toBeDefined();
  });

  it('returns 504 when the provider request times out', async () => {
    const timeoutError = new Error('The operation timed out');
    timeoutError.name = 'TimeoutError';

    fetchMock.mockRejectedValue(timeoutError);

    await expect(adapter.search('Hebron')).rejects.toThrow(
      GatewayTimeoutException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when the provider responds with HTTP 429', async () => {
    fetchMock.mockResolvedValue(mockResponse(429, []));

    await expect(adapter.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when the provider responds with HTTP 500', async () => {
    fetchMock.mockResolvedValue(mockResponse(500, []));

    await expect(adapter.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns 502 for unexpected provider HTTP errors', async () => {
    fetchMock.mockResolvedValue(mockResponse(403, []));

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('returns 503 when the network request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network unavailable'));

    await expect(adapter.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('returns 502 for invalid JSON', async () => {
    const response = mockResponse(200, []);
    jest
      .spyOn(response, 'json')
      .mockRejectedValue(new SyntaxError('Invalid JSON'));
    fetchMock.mockResolvedValue(response);

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('returns 502 when the provider sends an object instead of an array', async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, { error: 'Invalid payload' }),
    );

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('returns 502 for missing required location fields', async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, [{ place_id: 1, lat: '31', lon: '35' }]),
    );

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('returns 502 for out-of-range coordinates', async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, [
        {
          ...validLocation,
          lat: '91',
        },
      ]),
    );

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('returns 502 for non-numeric coordinates', async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, [
        {
          ...validLocation,
          lon: 'not-a-number',
        },
      ]),
    );

    await expect(adapter.search('Hebron')).rejects.toThrow(BadGatewayException);
  });

  it('does not retry automatically after a provider error', async () => {
    fetchMock.mockResolvedValue(mockResponse(500, []));

    await expect(adapter.search('Hebron')).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
