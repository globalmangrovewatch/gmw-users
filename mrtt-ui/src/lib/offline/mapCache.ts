// Runs in the service worker (src/sw.ts). Kept free of worker globals so it can be unit tested.
//
// Keeps the Mapbox map content a user views, so the site area map still shows those areas offline
// (GMW-1260, docs/planning/OFFLINE_PLAN.md §4.5). Mapbox Product Terms §2.8.1 allow caching map
// content on the end user's device for up to 30 days, filled directly from the Mapbox APIs on that
// device. §1.9 forbids bulk or automated downloads: this cache is only filled by the requests the
// map makes while the user looks at it. Nothing is prefetched.

export const MAP_CACHE = 'mrtt-map-content'

/** Mapbox Product Terms §2.8.1: at most thirty days on the device. */
export const MAP_CACHE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/** Keeps the cache to roughly 100 MB of tiles. The least recently used go first. */
export const MAP_CACHE_MAX_ENTRIES = 3000

const MAPBOX_API_HOST = 'api.mapbox.com'

// Styles and sprites, fonts, tilesets (TileJSON and vector tiles), raster tiles.
const MAP_CONTENT_PATHS = ['/styles/v1/', '/fonts/v1/', '/v4/', '/raster/v1/', '/rasterarrays/v1/']

// Style documents and TileJSON describe the map; they are refreshed whenever there is a network.
const MAP_DESCRIPTION_PATH = /^\/styles\/v1\/[^/]+\/[^/]+$|^\/v4\/[^/]+\.json$|\/sprite[^/]*\.json$/

/**
 * Map content from the Mapbox APIs. Never matches the map session and telemetry requests Mapbox
 * counts map loads with (`/map-sessions/v1`, events.mapbox.com): those always go to the network.
 */
export function isMapContentRequest(request: Request, url: URL): boolean {
  return (
    request.method === 'GET' &&
    url.protocol === 'https:' &&
    url.hostname === MAPBOX_API_HOST &&
    MAP_CONTENT_PATHS.some((path) => url.pathname.startsWith(path))
  )
}

/** A style, sprite index or TileJSON, rather than a tile, font or sprite image. */
export function isMapDescriptionRequest(url: URL): boolean {
  return MAP_DESCRIPTION_PATH.test(url.pathname)
}

// The token can change with each deploy, and `sku` is Mapbox's billing token: the map makes a new
// one for every session and every 12 hours. Neither changes the content.
const VOLATILE_PARAMS = ['access_token', 'sku']

/**
 * The key a map response is stored under: its URL without the access token and billing token, so a
 * tile kept in one session is found again in the next. The request itself is sent unchanged.
 */
export function mapCacheKey(url: string): string {
  const parsed = new URL(url)
  for (const param of VOLATILE_PARAMS) parsed.searchParams.delete(param)
  return parsed.toString()
}

/** Sent by the page (lib/offline/clearMapCache.ts) to make the service worker forget the map. */
export const CLEAR_MAP_CACHE_MESSAGE = 'MRTT_CLEAR_MAP_CACHE'

export function isClearMapCacheMessage(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === CLEAR_MAP_CACHE_MESSAGE
  )
}
