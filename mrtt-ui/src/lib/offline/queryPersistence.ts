import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
  type PersistedClient,
  type Persister
} from '@tanstack/react-query-persist-client'
import type { DehydrateOptions, QueryClient } from '@tanstack/react-query'
import { del, get, set } from 'idb-keyval'

// The API data kept on the device, so sites opened online can be filled in offline.
//
// - Only sites and landscapes are kept (the sites list, each opened site, its answers and
//   monitoring forms, and the landscape names the overview shows). Nothing is downloaded in the
//   background: only what the user opened online.
// - Restored only when the app starts offline. Online, data comes from the API as before, so a
//   form never shows answers from weeks ago and saves them over newer ones.
// - Cleared on logout, when someone else signs in, and when the training mode changes.

const KEY = 'mrtt-query-cache'

// Bump by hand only when the shape of the stored data changes; a different buster drops what is
// stored. Never per deploy: saves waiting to sync are stored here too (GMW-1259).
export const CACHE_BUSTER = '1'

// Data older than this is not restored.
export const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

const THROTTLE_MS = 1000

const PERSISTED_ROOTS = new Set(['sites', 'landscapes'])

export const dehydrateOptions: DehydrateOptions = {
  shouldDehydrateQuery: (query) =>
    query.state.status === 'success' && PERSISTED_ROOTS.has(String(query.queryKey[0])),
  // Saves waiting to sync are stored with GMW-1259, together with the function that sends them
  // after a reload.
  shouldDehydrateMutation: () => false
}

/**
 * Adds the queries in `next` to those already stored. The query cache forgets a site a few
 * minutes after it was last shown, but the device keeps it until it is older than `maxAge`, so
 * every site opened online stays available offline.
 */
export function mergePersistedClients(
  previous: PersistedClient | undefined,
  next: PersistedClient,
  maxAge = CACHE_MAX_AGE_MS
): PersistedClient {
  if (!previous || previous.buster !== next.buster) return next
  const updated = new Set(next.clientState.queries.map(({ queryHash }) => queryHash))
  const kept = previous.clientState.queries.filter(
    ({ queryHash, state }) =>
      !updated.has(queryHash) && next.timestamp - state.dataUpdatedAt <= maxAge
  )
  return {
    ...next,
    clientState: { ...next.clientState, queries: [...kept, ...next.clientState.queries] }
  }
}

const isPersistedClient = (value: unknown): value is PersistedClient =>
  !!value &&
  typeof value === 'object' &&
  'clientState' in value &&
  Array.isArray((value as PersistedClient).clientState?.queries)

async function readStored(): Promise<PersistedClient | undefined> {
  try {
    const value = await get(KEY)
    return isPersistedClient(value) ? value : undefined
  } catch (error) {
    console.warn('Could not read the stored API data', error)
    return undefined
  }
}

// Writes are throttled (the cache changes often) and run one after another. Clearing bumps the
// generation, so a write that started before the clear never puts the previous data back.
let generation = 0
let pending: PersistedClient | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let writing: Promise<void> = Promise.resolve()

function flush() {
  timer = null
  const client = pending
  pending = null
  if (!client) return
  const writeGeneration = generation
  writing = writing
    .then(async () => {
      if (writeGeneration !== generation) return
      const merged = mergePersistedClients(await readStored(), client)
      if (writeGeneration !== generation) return
      await set(KEY, merged)
    })
    .catch((error) => console.warn('Could not store the API data', error))
}

export const persister: Persister = {
  persistClient: (client) => {
    pending = client
    timer ??= setTimeout(flush, THROTTLE_MS)
  },
  restoreClient: readStored,
  removeClient: () => clearPersistedQueries()
}

export async function clearPersistedQueries(): Promise<void> {
  generation += 1
  pending = null
  if (timer) clearTimeout(timer)
  timer = null
  await writing
  try {
    await del(KEY)
  } catch (error) {
    console.warn('Could not clear the stored API data', error)
  }
}

export async function restoreQueries(queryClient: QueryClient): Promise<void> {
  try {
    await persistQueryClientRestore({
      queryClient,
      persister,
      buster: CACHE_BUSTER,
      maxAge: CACHE_MAX_AGE_MS
    })
  } catch (error) {
    console.warn('Could not restore the stored API data', error)
  }
}

export const subscribeToQueries = (queryClient: QueryClient) =>
  persistQueryClientSubscribe({ queryClient, persister, buster: CACHE_BUSTER, dehydrateOptions })

let persistenceRequested = false

// Asks the browser not to evict the stored data when space runs low. Best effort: browsers may
// refuse, and IndexedDB can still be cleared by the user.
export function requestPersistentStorage() {
  if (persistenceRequested || typeof navigator === 'undefined') return
  persistenceRequested = true
  navigator.storage?.persist?.().catch(() => {})
}
