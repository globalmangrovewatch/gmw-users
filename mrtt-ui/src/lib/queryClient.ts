import { QueryCache, QueryClient, type Query } from '@tanstack/react-query'

import { connectOnlineManager } from '@/lib/offline/connection'
import { clearPersistedQueries, removePersistedQueries } from '@/lib/offline/queryPersistence'

// The API refuses a site (deleted, or the user lost access): its data leaves the device, and the
// memory cache, apart from the refused query itself, which the page uses to say so.
const forgetRefusedSite =
  (queryCache: QueryCache) => (error: Error, query: Query<unknown, unknown, unknown>) => {
    const [root, siteId] = query.queryKey
    if (root !== 'sites' || siteId === undefined) return
    // Read structurally: importing `ApiError` here would make a circular import
    // (api → trainingMode → queryClient).
    const { status } = error as { status?: unknown }
    if (status !== 403 && status !== 404) return
    const prefix = ['sites', siteId]
    queryCache
      .findAll({ queryKey: prefix })
      .filter((cached) => cached !== query)
      .forEach((cached) => queryCache.remove(cached))
    void removePersistedQueries(prefix)
  }

export function makeQueryClient() {
  const queryCache: QueryCache = new QueryCache({
    onError: (error, query) => forgetRefusedSite(queryCache)(error, query)
  })
  return new QueryClient({
    queryCache,
    defaultOptions: {
      queries: {
        // With SSR, we usually want to set some default staleTime
        // above 0 to avoid refetching immediately on the client
        staleTime: 60 * 1000,
        refetchOnReconnect: false,
        refetchOnWindowFocus: false,
        retry: false
      }
    }
  })
}

let browserQueryClient: QueryClient | undefined = undefined

export function getQueryClient() {
  if (typeof window === 'undefined') {
    // Server: always make a new query client
    return makeQueryClient()
  }
  // Browser: make a new query client if we don't already have one
  // This is very important so we don't re-make a new client if React
  // suspends during the initial render. This may not be needed if we
  // have a suspense boundary BELOW the creation of the query client
  if (!browserQueryClient) {
    connectOnlineManager()
    browserQueryClient = makeQueryClient()
  }
  return browserQueryClient
}

// Drops all API data, in memory and on the device: it belongs to another user or environment.
export function clearQueryCache() {
  getQueryClient().clear()
  void clearPersistedQueries()
}
