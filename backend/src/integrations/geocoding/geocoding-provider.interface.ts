/**
 * A normalized geocoding result used by Qaryati.
 * It does not depend on a particular external provider.
 */
export interface GeocodingResult {
  displayName: string;
  latitude: number;
  longitude: number;
  provider: string;
  externalId: string;
}

/**
 * Contract implemented by external geocoding providers.
 *
 * A different provider can replace Nominatim without
 * changing the application service or controller.
 */
export interface GeocodingProvider {
  search(query: string): Promise<GeocodingResult[]>;
}

/**
 * NestJS dependency-injection token for the provider.
 * Interfaces do not exist at runtime, so an injection
 * token is needed to register an implementation.
 */
export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');
