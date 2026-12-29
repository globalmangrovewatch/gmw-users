'use client'

import { IsRestoringProvider, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'

import { isNetworkOnline } from '@/lib/offline/connection'
import {
  restoreQueries,
  setClearedElsewhereHandler,
  setEnvironmentSource,
  subscribeToQueries
} from '@/lib/offline/queryPersistence'
import { isTrainingMode } from '@/lib/trainingMode'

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
    setEnvironmentSource(() => (isTrainingMode() ? 'training' : 'live'))
    // Another tab logged out, signed someone else in or changed the training mode.
    setClearedElsewhereHandler(() => client.clear())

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
