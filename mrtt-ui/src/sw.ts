/// <reference lib="esnext" />
/// <reference lib="webworker" />
// The service worker: lets MRTT open without a connection (GMW-1256, docs/planning/OFFLINE_PLAN.md).
// Built by `serwist build` after `next build` (serwist.config.mjs), into public/sw.js.
import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { NetworkOnly, Serwist } from 'serwist'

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

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // A new version waits until the user accepts the reload (AppUpdatePrompt), so it never swaps
  // the app's code in the middle of a form.
  skipWaiting: false,
  clientsClaim: true,
  runtimeCaching: [
    // First, so no rule below (defaultCache keeps API and cross-origin responses) can cache them.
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

serwist.addEventListeners()
