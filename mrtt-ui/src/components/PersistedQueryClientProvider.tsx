'use client'

import { IsRestoringProvider, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'

import { isNetworkOnline } from '@/lib/offline/connection'
import {
  restoreQueries,
  setClearedElsewhereHandler,
  setEnvironmentSource,
  setQueriesDroppedElsewhereHandler,
  subscribeToQueries
} from '@/lib/offline/queryPersistence'
import { registerSaveQueue } from '@/lib/offline/saveQueue'
import { isTrainingMode } from '@/lib/trainingMode'

type Props = { client: QueryClient; children: ReactNode }

/**
 * The query client provider, with the API data kept on the device (see queryPersistence.ts).
 * Saves not synced yet are always restored, and sent when requests can go out; API data is
 * restored only when the app starts offline. Queries wait while it is restored.
 */
export default function PersistedQueryClientProvider({ client, children }: Props) {
  const [isRestoring, setIsRestoring] = useState(true)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    setEnvironmentSource(() => (isTrainingMode() ? 'training' : 'live'))
    // Another tab logged out, signed someone else in or changed the training mode.
    setClearedElsewhereHandler(() => client.clear())
    // Another tab's token was refused: only the saves not synced yet stay.
    setQueriesDroppedElsewhereHandler(() => client.removeQueries())
    // Restored saves need to know how to send themselves.
    registerSaveQueue(client)

    const start = async () => {
      await restoreQueries(client, { includeQueries: !isNetworkOnline() })
      if (!active) return
      unsubscribe = subscribeToQueries(client)
      setIsRestoring(false)
      // Sent now if requests can go out; otherwise when they can (the query client resumes them).
      void client.resumePausedMutations()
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
