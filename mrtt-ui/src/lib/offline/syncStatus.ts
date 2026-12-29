import { useMutationState, type MutationState, type QueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

// Every form section save uses this mutation key, followed by the site id and section.
export const SAVE_SECTION_MUTATION_KEY = 'save-registration-section'

/** Whether saves are waiting to be sent or failed: switching environment or logging out would drop them. */
export const hasUnsyncedSaves = (queryClient: QueryClient) =>
  queryClient
    .getMutationCache()
    .findAll({ mutationKey: [SAVE_SECTION_MUTATION_KEY] })
    .some(({ state }) => state.status === 'pending' || state.status === 'error')

export type SyncCounts = {
  /** Saves made while offline (or waiting for sign-in), not sent yet. */
  waiting: number
  /** Saves being sent. */
  syncing: number
  /** Saves the server refused or that could not be sent. */
  failed: number
}

type SaveState = Pick<MutationState, 'status' | 'isPaused'>

export function countSaves(saves: SaveState[]): SyncCounts {
  const counts: SyncCounts = { waiting: 0, syncing: 0, failed: 0 }
  for (const { status, isPaused } of saves) {
    if (status === 'pending') counts[isPaused ? 'waiting' : 'syncing'] += 1
    else if (status === 'error') counts.failed += 1
  }
  return counts
}

export type SyncStatus =
  | { state: 'idle' }
  | { state: 'waiting'; count: number }
  | { state: 'syncing' }
  | { state: 'synced' }
  | { state: 'failed'; count: number }

// How long "All changes synced" stays after the waiting saves have been sent.
export const SYNCED_MESSAGE_MS = 4000

/**
 * The state of the form saves, for the sync indicator. Saving while online sends straight away
 * and shows nothing; "syncing" and "synced" only follow saves that had to wait.
 */
export function useSyncStatus(): SyncStatus {
  const saves = useMutationState({
    filters: { mutationKey: [SAVE_SECTION_MUTATION_KEY] },
    select: ({ state }) => ({ status: state.status, isPaused: state.isPaused })
  })
  const { waiting, syncing, failed } = countSaves(saves)
  const [hadWaiting, setHadWaiting] = useState(false)
  const [showSynced, setShowSynced] = useState(false)

  // Remember that saves had to wait, so sending them reads as "syncing", and say "synced" once
  // they are all sent (state adjusted while rendering, as React recommends for changes derived
  // from other values).
  if (waiting > 0 && !hadWaiting) setHadWaiting(true)
  if (hadWaiting && waiting === 0 && syncing === 0) {
    setHadWaiting(false)
    if (failed === 0) setShowSynced(true)
  }
  const isReplaying = hadWaiting && syncing > 0

  useEffect(() => {
    if (!showSynced) return
    const timer = setTimeout(() => setShowSynced(false), SYNCED_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [showSynced])

  if (failed > 0) return { state: 'failed', count: failed }
  if (waiting > 0) return { state: 'waiting', count: waiting }
  if (isReplaying) return { state: 'syncing' }
  if (showSynced) return { state: 'synced' }
  return { state: 'idle' }
}
