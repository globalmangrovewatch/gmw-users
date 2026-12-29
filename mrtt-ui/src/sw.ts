/// <reference lib="esnext" />
/// <reference lib="webworker" />
// The service worker: lets MRTT open without a connection (GMW-1256, docs/planning/OFFLINE_PLAN.md).
// Built by `serwist build` after `next build` (serwist.config.mjs), into public/sw.js.
import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig, SerwistPlugin } from 'serwist'
import {
  CacheableResponsePlugin,
  CacheExpiration,
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist
} from 'serwist'

import {
  isClearMapCacheMessage,
  isMapContentRequest,
  isMapDescriptionRequest,
  MAP_CACHE,
  MAP_CACHE_MAX_AGE_SECONDS,
  MAP_CACHE_MAX_ENTRIES,
  mapCacheKey
} from './lib/offline/mapCache'
import {
  handlePageRequest,
  isNeverCachedRequest,
  isPageRequest,
  warmPageTemplates
} from './lib/offline/pageCache'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

// One page cache per build: a kept page loads that build's scripts, which are only precached while
// that build is installed. Named from the precache manifest, which changes with every build.
const PAGE_CACHE_PREFIX = 'mrtt-pages-'
const buildVersion = (entries: (PrecacheEntry | string)[] = []) => {
  let hash = 0
  for (const char of JSON.stringify(entries)) hash = (Math.imul(31, hash) + char.charCodeAt(0)) | 0
  return (hash >>> 0).toString(36)
}
const PAGE_CACHE = `${PAGE_CACHE_PREFIX}${buildVersion(self.__SW_MANIFEST)}`
const OFFLINE_PAGE = '/~offline'

// Mapbox content the user viewed, kept for at most 30 days (see lib/offline/mapCache.ts).
const mapCachePlugins: SerwistPlugin[] = [
  { cacheKeyWillBeUsed: ({ request }) => mapCacheKey(request.url) },
  new CacheableResponsePlugin({ statuses: [200] }),
  new ExpirationPlugin({
    maxAgeSeconds: MAP_CACHE_MAX_AGE_SECONDS,
    maxEntries: MAP_CACHE_MAX_ENTRIES,
    purgeOnQuotaError: true
  })
]

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // A new version waits until the user accepts the reload (AppUpdatePrompt), so it never swaps
  // the app's code in the middle of a form.
  skipWaiting: false,
  clientsClaim: true,
  runtimeCaching: [
    // Before the never-cached rule, which sends every cross-origin request to the network.
    {
      matcher: ({ request, url }) =>
        isMapContentRequest(request, url) && isMapDescriptionRequest(url),
      handler: new NetworkFirst({
        cacheName: MAP_CACHE,
        plugins: mapCachePlugins,
        networkTimeoutSeconds: 5
      })
    },
    {
      matcher: ({ request, url }) => isMapContentRequest(request, url),
      handler: new CacheFirst({ cacheName: MAP_CACHE, plugins: mapCachePlugins })
    },
    // First of the rest, so no rule below (defaultCache keeps API and cross-origin responses)
    // can cache them.
    {
      matcher: ({ request, url }) => isNeverCachedRequest(request, url, self.location.origin),
      handler: new NetworkOnly()
    },
    {
      matcher: ({ request, url }) => isPageRequest(request, url, self.location.origin),
      handler: async ({ request }) =>
        handlePageRequest(request, {
          cache: await caches.open(PAGE_CACHE),
          fetch: (pageRequest) => fetch(pageRequest),
          fallback: () => serwist.matchPrecache(OFFLINE_PAGE)
        })
    },
    ...defaultCache
  ]
})

// Every site page is kept as soon as this version installs, so any section opens offline.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((cache) =>
      warmPageTemplates({
        cache,
        fetch: (request) => fetch(request),
        origin: self.location.origin
      })
    )
  )
})

// Pages kept by older builds would load scripts that are no longer precached.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                (name === 'mrtt-pages' || name.startsWith(PAGE_CACHE_PREFIX)) && name !== PAGE_CACHE
            )
            .map((name) => caches.delete(name))
        )
      )
  )
})

const mapCacheExpiration = new CacheExpiration(MAP_CACHE, {
  maxAgeSeconds: MAP_CACHE_MAX_AGE_SECONDS,
  maxEntries: MAP_CACHE_MAX_ENTRIES
})

// The plugin only expires map content when the map is used. This also drops what is past 30 days
// when the map is never opened again: it runs each time the browser starts the service worker.
void mapCacheExpiration.expireEntries().catch(() => {})

// Logging out, or someone else signing in (lib/offline/clearMapCache.ts): the areas viewed must not
// stay on the device. The expiry records go too, since they hold the same tile URLs.
self.addEventListener('message', (event) => {
  if (!isClearMapCacheMessage(event.data)) return
  event.waitUntil(
    caches
      .delete(MAP_CACHE)
      .then(() => mapCacheExpiration.delete())
      .catch(() => {})
  )
})

serwist.addEventListeners()
