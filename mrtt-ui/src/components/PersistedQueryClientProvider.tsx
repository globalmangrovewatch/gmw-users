'use client'

import { IsRestoringProvider, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'

import { isNetworkOnline } from '@/lib/offline/connection'
import { restoreQueries, subscribeToQueries } from '@/lib/offline/queryPersistence'

type Props = { client: QueryClient; children: ReactNode }

/**
 * The query client provider, with the API data kept on the device (see queryPersistence.ts).
 * Stored data is restored only when the app starts offline; queries wait while it is restored.
 */
export default function PersistedQueryClientProvider({ client, children }: Props) {
  const [isRestoring, setIsRestoring] = useState(true)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined

    const start = async () => {
      if (!isNetworkOnline()) await restoreQueries(client)
      if (!active) return
      unsubscribe = subscribeToQueries(client)
      setIsRestoring(false)
    }

    void start()
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [client])

  return (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={isRestoring}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  )
}
