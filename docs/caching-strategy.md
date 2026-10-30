# Caching strategy

## Cached today

Only external geocoding results are cached. `GeocodingService` uses a bounded
process-local LRU-style `Map`, configurable TTL and item limit, clones results,
coalesces identical in-flight requests, and permits at most one new provider
request per 1.1 seconds. It is lost on restart and is not shared across replicas.

## Deliberately not cached

Village, population, source, verification, conflict and audit reads query
PostgreSQL directly. They change through permissioned workflows and conflict
decisions must be visible immediately. The k6 baseline identified the global
rate limiter rather than database execution as the main throughput gate, so
cache invalidation complexity is not justified today.

If measurements later show a read bottleneck, first define freshness and
invalidation, then compare indexed SQL, HTTP caching and a shared cache. Do not
cache authorization decisions or unresolved conflicts without explicit
invalidation.
