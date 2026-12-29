import {
  persistQueryClientSubscribe,
  type PersistedClient,
  type Persister
} from '@tanstack/react-query-persist-client'
import {
  hydrate,
  type DehydrateOptions,
  type QueryClient,
  type QueryKey
} from '@tanstack/react-query'
import { del, get, update } from 'idb-keyval'

import { readProfile } from '@/lib/auth/storedProfile'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'

// The API data kept on the device, so sites opened online can be filled in offline.
//
// - Only sites and landscapes are kept (the sites list, each opened site, its answers and
//   monitoring forms, and the landscape names the overview shows). Nothing is downloaded in the
//   background: only what the user opened online.
// - API data is restored only when the app starts offline. Online, data comes from the API as
//   before, so a form never shows answers from weeks ago and saves them over newer ones.
// - Form saves not synced yet (waiting or failed) are stored too, and always restored: they are
//   sent when requests can go out, and are never dropped for their age.
// - Stored with its owner (the signed-in user) and environment (live or training), and restored
//   only for the same user and environment. Nothing is stored without a signed-in user.
// - Cleared on logout, when someone else signs in, and when the training mode changes, in every
//   open tab.
// - Sites and monitoring forms no longer in a freshly loaded list (deleted, or access removed)
//   are dropped, and so is a site the API refuses (403 or 404).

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
  // Saves not synced yet; `registerSaveQueue` tells a restored save how to send itself.
  shouldDehydrateMutation: (mutation) =>
    mutation.options.mutationKey?.[0] === SAVE_SECTION_MUTATION_KEY &&
    (mutation.state.status === 'pending' || mutation.state.status === 'error')
}

export type CacheScope = { owner: string; environment: string }

export type StoredCache = PersistedClient & CacheScope

const sameScope = (stored: StoredCache, scope: CacheScope) =>
  stored.owner === scope.owner && stored.environment === scope.environment

const startsWith = (queryKey: QueryKey, prefix: QueryKey) =>
  prefix.every((part, index) => queryKey[index] === part)

type DehydratedQuery = PersistedClient['clientState']['queries'][number]
type DehydratedMutation = PersistedClient['clientState']['mutations'][number]

const saveIdOf = ({ state }: DehydratedMutation) =>
  (state.variables as { saveId?: string } | undefined)?.saveId

// Saves this tab sent, replaced or discarded. Another tab's saves stay stored, but these are
// never brought back from what was stored before.
const settledSaveIds = new Set<string>()

export function markSavesSettled(saveIds: string[]) {
  saveIds.forEach((saveId) => settledSaveIds.add(saveId))
}

// The saves in `next` plus stored ones this tab does not know about (made in another tab).
function mergeMutations(previous: DehydratedMutation[], next: DehydratedMutation[]) {
  const inNext = new Set(next.map(saveIdOf))
  const others = previous.filter((mutation) => {
    const saveId = saveIdOf(mutation)
    return saveId !== undefined && !inNext.has(saveId) && !settledSaveIds.has(saveId)
  })
  return [...others, ...next]
}

const idsOf = (data: unknown) =>
  Array.isArray(data)
    ? new Set(data.map((item) => String((item as { id?: unknown })?.id)))
    : undefined

// Drops what a list no longer holds: a site missing from the sites list (deleted, or the user
// lost access) takes all its data with it, and a monitoring form missing from its site's list
// is dropped.
function pruneByLists(queries: DehydratedQuery[]): DehydratedQuery[] {
  const siteIds = idsOf(
    queries.find(({ queryKey }) => queryKey.length === 1 && queryKey[0] === 'sites')?.state.data
  )
  const monitorIds = new Map<string, Set<string> | undefined>()
  for (const { queryKey, state } of queries) {
    if (queryKey[0] === 'sites' && queryKey.length === 3 && queryKey[2] === 'monitors') {
      monitorIds.set(String(queryKey[1]), idsOf(state.data))
    }
  }
  return queries.filter(({ queryKey }) => {
    if (queryKey[0] !== 'sites' || queryKey.length < 2) return true
    const siteId = String(queryKey[1])
    if (siteIds && !siteIds.has(siteId)) return false
    if (queryKey.length === 4 && queryKey[2] === 'monitors') {
      const ids = monitorIds.get(siteId)
      if (ids && !ids.has(String(queryKey[3]))) return false
    }
    return true
  })
}

/**
 * Adds the queries in `next` to those already stored. The query cache forgets a site a few
 * minutes after it was last shown, but the device keeps it until it is older than `maxAge`, so
 * every site opened online stays available offline. Data stored for another user or
 * environment is never kept.
 */
export function mergePersistedClients(
  previous: StoredCache | undefined,
  next: PersistedClient,
  scope: CacheScope,
  maxAge = CACHE_MAX_AGE_MS
): StoredCache {
  const usable = previous && previous.buster === next.buster && sameScope(previous, scope)
  const updated = new Set(next.clientState.queries.map(({ queryHash }) => queryHash))
  const kept = usable
    ? previous.clientState.queries.filter(
        ({ queryHash, state }) =>
          !updated.has(queryHash) && next.timestamp - state.dataUpdatedAt <= maxAge
      )
    : []
  return {
    ...next,
    ...scope,
    clientState: {
      ...next.clientState,
      queries: pruneByLists([...kept, ...next.clientState.queries]),
      mutations: mergeMutations(
        usable ? previous.clientState.mutations : [],
        next.clientState.mutations
      )
    }
  }
}

const isStoredCache = (value: unknown): value is StoredCache =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as StoredCache).owner === 'string' &&
  typeof (value as StoredCache).environment === 'string' &&
  Array.isArray((value as StoredCache).clientState?.queries)

async function readStored(): Promise<StoredCache | undefined> {
  try {
    const value = await get(KEY)
    return isStoredCache(value) ? value : undefined
  } catch (error) {
    console.warn('Could not read the stored API data', error)
    return undefined
  }
}

// Whose data is in the cache, set by `AuthProvider`. Nothing is written without one.
let owner: string | null = null
let readEnvironment: () => string = () => 'live'

export function setCacheOwner(email: string | null) {
  owner = email
}

/** Where the environment (live or training) is read from; set by the query client provider. */
export function setEnvironmentSource(source: () => string) {
  readEnvironment = source
}

const currentScope = (): CacheScope | null =>
  owner === null ? null : { owner, environment: readEnvironment() }

// Writes are throttled (the cache changes often) and run one after another, each reading,
// merging and writing in one IndexedDB transaction. Clearing bumps the generation, so a write
// that was waiting never puts the previous data back.
let generation = 0
let pending: PersistedClient | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let writing: Promise<void> = Promise.resolve()

const enqueue = (task: () => Promise<void>) => {
  writing = writing.then(task).catch((error) => console.warn('Could not store the API data', error))
  return writing
}

function flush() {
  timer = null
  const client = pending
  pending = null
  const scope = currentScope()
  if (!client || !scope) return
  const writeGeneration = generation
  void enqueue(async () => {
    if (writeGeneration !== generation) return
    await update<StoredCache>(KEY, (previous) =>
      mergePersistedClients(isStoredCache(previous) ? previous : undefined, client, scope)
    )
  })
}

export const persister: Persister = {
  persistClient: (client) => {
    pending = client
    timer ??= setTimeout(flush, THROTTLE_MS)
  },
  restoreClient: readStored,
  removeClient: () => clearPersistedQueries()
}

// Every open tab shares the stored data: a clear in one tab makes the others drop their copy and
// stop storing until someone signs in there.
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('mrtt-query-cache')
let onClearedElsewhere: () => void = () => {}
let onQueriesDroppedElsewhere: () => void = () => {}

/** What to do when another tab clears the stored data (drop this tab's cache too). */
export function setClearedElsewhereHandler(handler: () => void) {
  onClearedElsewhere = handler
}

/** What to do when another tab drops the stored API data but keeps the saves. */
export function setQueriesDroppedElsewhereHandler(handler: () => void) {
  onQueriesDroppedElsewhere = handler
}

function stopWriting() {
  generation += 1
  pending = null
  if (timer) clearTimeout(timer)
  timer = null
}

channel?.addEventListener('message', (event: MessageEvent) => {
  if (event.data === 'queries-dropped') {
    stopWriting()
    onQueriesDroppedElsewhere()
    return
  }
  if (event.data !== 'cleared') return
  stopWriting()
  owner = null
  onClearedElsewhere()
})

/** Writes what is waiting to be written now, e.g. before an offline page load. */
export async function flushPersistedQueries(): Promise<void> {
  if (timer) clearTimeout(timer)
  flush()
  await writing
}

export async function clearPersistedQueries(): Promise<void> {
  stopWriting()
  channel?.postMessage('cleared')
  await enqueue(async () => {
    try {
      await del(KEY)
    } catch (error) {
      console.warn('Could not clear the stored API data', error)
    }
  })
}

/**
 * Drops the API data, in memory, on the device and in the other tabs, keeping only the saves not
 * synced yet: the API refused the token, so nothing it returned stays readable on the device.
 */
export async function dropQueriesKeepSaves(queryClient: QueryClient): Promise<void> {
  // A write already waiting holds the data being dropped.
  stopWriting()
  channel?.postMessage('queries-dropped')
  queryClient.removeQueries()
  await removePersistedQueries([])
}

/** Drops stored queries under `prefix`, e.g. a site the API now refuses. */
export function removePersistedQueries(prefix: QueryKey): Promise<void> {
  return enqueue(() =>
    update<StoredCache | undefined>(KEY, (stored) =>
      isStoredCache(stored)
        ? {
            ...stored,
            clientState: {
              ...stored.clientState,
              queries: stored.clientState.queries.filter(
                ({ queryKey }) => !startsWith(queryKey, prefix)
              )
            }
          }
        : stored
    )
  )
}

/**
 * Puts the stored data back into the query cache, if it belongs to the user of the stored
 * profile and the current environment: always the saves not synced yet, and the API data when
 * `includeQueries` (starting offline). API data older than the maximum age is left out.
 */
export async function restoreQueries(
  queryClient: QueryClient,
  { includeQueries = true, now = Date.now() }: { includeQueries?: boolean; now?: number } = {}
): Promise<void> {
  try {
    const stored = await readStored()
    if (!stored) return
    if (stored.buster !== CACHE_BUSTER) {
      await clearPersistedQueries()
      return
    }
    const profile = await readProfile(now)
    if (
      !profile ||
      !sameScope(stored, { owner: profile.user.email, environment: readEnvironment() })
    )
      return
    const isFresh = now - stored.timestamp <= CACHE_MAX_AGE_MS
    hydrate(queryClient, {
      queries:
        includeQueries && isFresh
          ? stored.clientState.queries.filter(
              ({ state }) => now - state.dataUpdatedAt <= CACHE_MAX_AGE_MS
            )
          : [],
      // A save that was being sent when the page closed is sent again: it waits like the others.
      mutations: stored.clientState.mutations.map((mutation) =>
        mutation.state.status === 'pending'
          ? { ...mutation, state: { ...mutation.state, isPaused: true } }
          : mutation
      )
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
