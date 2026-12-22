'use client'

import { useSyncExternalStore } from 'react'

// "Hide non-mandatory questions" in the section nav. Remembered per browser, for every section.

const STORAGE_KEY = 'mrtt-hide-optional-questions'

type Listener = () => void
const listeners = new Set<Listener>()

const readStored = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

let hidden = readStored()

export const areOptionalQuestionsHidden = () => hidden

export function setOptionalQuestionsHidden(next: boolean) {
  if (next === hidden) return
  hidden = next
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next))
  } catch {
    // Private mode or blocked storage: the choice lasts until reload.
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether non-mandatory questions are hidden. Shown during server rendering. */
export const useOptionalQuestionsHidden = () =>
  useSyncExternalStore(subscribe, areOptionalQuestionsHidden, () => false)
