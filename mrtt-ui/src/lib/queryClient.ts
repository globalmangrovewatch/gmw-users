import { QueryClient } from '@tanstack/react-query'

import { connectOnlineManager } from '@/lib/offline/connection'
import { clearPersistedQueries } from '@/lib/offline/queryPersistence'

export function makeQueryClient() {
  return new QueryClient({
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
