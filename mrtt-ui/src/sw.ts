/// <reference lib="esnext" />
/// <reference lib="webworker" />
// The service worker: lets MRTT open without a connection (GMW-1256, docs/planning/OFFLINE_PLAN.md).
// Built by `serwist build` after `next build` (serwist.config.mjs), into public/sw.js.
import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { NetworkOnly, Serwist } from 'serwist'

import { handlePageRequest, isNeverCachedRequest, isPageRequest } from './lib/offline/pageCache'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const PAGE_CACHE = 'mrtt-pages'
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

serwist.addEventListeners()
