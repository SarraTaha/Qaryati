/**
 * Raw response fields returned by the Nominatim Search API.
 *
 * These values come from an external service and must
 * be validated before using them in Qaryati.
 */
export interface NominatimSearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * The external API response is treated as unknown
 * until the adapter validates its structure.
 */
export type NominatimSearchResponse = unknown;
