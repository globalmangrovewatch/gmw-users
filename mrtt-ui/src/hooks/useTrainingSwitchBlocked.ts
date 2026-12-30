'use client'

import { useMutationState } from '@tanstack/react-query'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import language from '@/language'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'

/**
 * Why the training environment cannot be switched now, or null if it can. Switching clears the
 * data kept on the device: offline it could not be loaded again, and saves not synced yet
 * belong to the current environment (`setTrainingMode` refuses both too).
 */
export function useTrainingSwitchBlocked(): string | null {
  const isOnline = useOnlineStatus()
  const unsynced = useMutationState({
    filters: {
      mutationKey: [SAVE_SECTION_MUTATION_KEY],
      predicate: ({ state }) => state.status === 'pending' || state.status === 'error'
    },
    select: ({ state }) => state.status
  }).length

  if (!isOnline) return language.sidebar.trainingUnavailableOffline
  if (unsynced > 0) return language.sidebar.trainingUnavailableUnsynced
  return null
}
