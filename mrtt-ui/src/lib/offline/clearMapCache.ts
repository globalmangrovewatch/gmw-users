import { CLEAR_MAP_CACHE_MESSAGE, MAP_CACHE } from '@/lib/offline/mapCache'

/**
 * Forgets the map content kept on this device (lib/offline/mapCache.ts). Its tile URLs show which
 * areas were viewed, so roughly where the user's sites are: they must not stay for the next person
 * on a shared device. Run on logout and when someone else signs in.
 *
 * The page deletes the cache itself, so it goes even without a service worker. The service worker
 * also drops its expiry records, which hold the same URLs and are only reachable from there.
 */
export async function clearMapCache(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete(MAP_CACHE)
  } catch {
    // Storage may be unavailable (e.g. private browsing); there is nothing to clear then.
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    registration?.active?.postMessage({ type: CLEAR_MAP_CACHE_MESSAGE })
  } catch {
    // No service worker: it never kept expiry records either.
  }
}
