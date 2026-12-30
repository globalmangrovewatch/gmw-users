'use client'

import { useSyncExternalStore } from 'react'

import { env } from '@/lib/env'
import { isNetworkOnline } from '@/lib/offline/connection'
import { hasUnsyncedSaves } from '@/lib/offline/syncStatus'
import { clearQueryCache, getQueryClient } from '@/lib/queryClient'

// Training mode sends MRTT API requests to a separate training API instead of the real one, so
// users can practise without touching real sites. It is remembered per browser.

/** Whether this deployment has a training API to switch to. */
export const isTrainingAvailable = () => Boolean(env.NEXT_PUBLIC_TRAINING_API_URL)

const STORAGE_KEY = 'mrtt-training-mode'

type Listener = () => void
const listeners = new Set<Listener>()

const readStored = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

// A stored choice is ignored without a training API, so requests never silently hit the real API
// while the user believes they are practising.
let enabled = isTrainingAvailable() && readStored()

/** Whether requests currently go to the training environment. */
export const isTrainingMode = () => enabled

export function setTrainingMode(next: boolean) {
  if (next && !isTrainingAvailable()) return
  // Switching clears the API data on the device, which offline could not be loaded again.
  if (!isNetworkOnline()) return
  // Saves not synced yet belong to this environment, and switching would drop them.
  if (hasUnsyncedSaves(getQueryClient())) return
  if (next === enabled) return
  enabled = next
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next))
  } catch {
    // Private mode or blocked storage: the choice lasts until reload.
  }
  // Cached sites, landscapes and organizations belong to the other environment.
  clearQueryCache()
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Training mode, re-rendering when it changes. Off during server rendering. */
export const useTrainingMode = () => useSyncExternalStore(subscribe, isTrainingMode, () => false)

/** The MRTT API base URL for the current mode. */
export const getApiUrl = () =>
  enabled && env.NEXT_PUBLIC_TRAINING_API_URL
    ? env.NEXT_PUBLIC_TRAINING_API_URL
    : env.NEXT_PUBLIC_API_URL
