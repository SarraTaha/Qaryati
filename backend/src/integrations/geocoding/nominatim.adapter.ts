import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GeocodingProvider,
  GeocodingResult,
} from './geocoding-provider.interface';

@Injectable()
export class NominatimAdapter implements GeocodingProvider {
  constructor(private readonly config: ConfigService) {}

  async search(query: string): Promise<GeocodingResult[]> {
    const baseUrl = this.config.getOrThrow<string>('GEOCODING_BASE_URL');
    const timeoutMs = this.config.getOrThrow<number>('GEOCODING_TIMEOUT_MS');
    const userAgent = this.config.getOrThrow<string>('GEOCODING_USER_AGENT');

    const url = new URL('search', `${baseUrl.replace(/\/+$/, '')}/`);

    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '5');
    url.searchParams.set('addressdetails', '0');

    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json',
          'Accept-Language': 'ar,en',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new GatewayTimeoutException('Geocoding provider timed out');
      }

      throw new ServiceUnavailableException(
        'Geocoding provider is unavailable',
      );
    }

    if (response.status === 429) {
      throw new ServiceUnavailableException(
        'Geocoding provider rate limit reached',
      );
    }

    if (response.status >= 500) {
      throw new ServiceUnavailableException(
        'Geocoding provider is temporarily unavailable',
      );
    }

    if (!response.ok) {
      throw new BadGatewayException(
        'Geocoding provider returned an unexpected response',
      );
    }

    let payload: unknown;

    try {
      payload = (await response.json()) as unknown;
    } catch {
      throw new BadGatewayException('Geocoding provider returned invalid JSON');
    }

    if (!Array.isArray(payload)) {
      throw new BadGatewayException('Geocoding provider returned invalid data');
    }

    return (payload as unknown[]).map((entry) => this.normalizeResult(entry));
  }

  private normalizeResult(entry: unknown): GeocodingResult {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new BadGatewayException(
        'Geocoding provider returned an invalid location',
      );
    }

    const place = entry as Record<string, unknown>;

    const latitude = typeof place.lat === 'string' ? Number(place.lat) : NaN;

    const longitude = typeof place.lon === 'string' ? Number(place.lon) : NaN;

    if (
      typeof place.display_name !== 'string' ||
      !place.display_name.trim() ||
      typeof place.place_id !== 'number' ||
      !Number.isSafeInteger(place.place_id) ||
      place.place_id <= 0 ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new BadGatewayException(
        'Geocoding provider returned an invalid location',
      );
    }

    return {
      displayName: place.display_name,
      latitude,
      longitude,
      provider: 'nominatim',
      externalId: String(place.place_id),
    };
  }
}
