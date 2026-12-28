import { dehydrate, QueryClient } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { update } from 'idb-keyval'

import { readProfile } from '@/lib/auth/storedProfile'
import {
  CACHE_BUSTER,
  CACHE_MAX_AGE_MS,
  clearPersistedQueries,
  dehydrateOptions,
  mergePersistedClients,
  persister,
  removePersistedQueries,
  restoreQueries,
  setCacheOwner,
  setClearedElsewhereHandler,
  setEnvironmentSource,
  subscribeToQueries,
  type StoredCache
} from '@/lib/offline/queryPersistence'

const store = new Map<string, unknown>()
const KEY = 'mrtt-query-cache'

vi.mock('idb-keyval', () => ({
  get: vi.fn<(key: string) => Promise<unknown>>(async (key) => store.get(key)),
  update: vi.fn<(key: string, updater: (old: unknown) => unknown) => Promise<void>>(
    async (key, updater) => {
      store.set(key, updater(store.get(key)))
    }
  ),
  del: vi.fn<(key: string) => Promise<void>>(async (key) => {
    store.delete(key)
  })
}))

vi.mock('@/lib/auth/storedProfile', () => ({
  readProfile: vi.fn<typeof readProfile>(async () => ({
    user: { email: 'maria@example.com' },
    signedInAt: Date.now()
  }))
}))

const NOW = Date.UTC(2026, 11, 28)
const MARIA = { owner: 'maria@example.com', environment: 'live' }

// A persisted client holding the given queries, each updated at `updatedAt`.
function clientWith(
  queries: Array<{ key: unknown[]; data: unknown; updatedAt?: number }>,
  timestamp = NOW
): PersistedClient {
  const queryClient = new QueryClient()
  queries.forEach(({ key, data, updatedAt = timestamp }) =>
    queryClient.setQueryData(key, data, { updatedAt })
  )
  return { timestamp, buster: CACHE_BUSTER, clientState: dehydrate(queryClient) }
}

const stored = (
  queries: Parameters<typeof clientWith>[0],
  scope = MARIA,
  timestamp = NOW
): StoredCache => ({ ...clientWith(queries, timestamp), ...scope })

const keysOf = (client?: PersistedClient) =>
  client?.clientState.queries.map(({ queryKey }) => queryKey)

const storedKeys = () => keysOf(store.get(KEY) as StoredCache | undefined)

beforeEach(() => {
  store.clear()
  setCacheOwner('maria@example.com')
  setEnvironmentSource(() => 'live')
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('dehydrateOptions', () => {
  it('keeps only loaded site and landscape queries, and no saves yet', () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['sites'], [])
    queryClient.setQueryData(['sites', '1', 'registration'], [])
    queryClient.setQueryData(['landscapes'], [])
    queryClient.setQueryData(['organizations', 'list', {}], [])
    queryClient.setQueryData(['planet', 'availability'], {})

    const { queries, mutations } = dehydrate(queryClient, dehydrateOptions)

    expect(queries.map(({ queryKey }) => queryKey)).toEqual([
      ['sites'],
      ['sites', '1', 'registration'],
      ['landscapes']
    ])
    expect(mutations).toEqual([])
  })
})

describe('mergePersistedClients', () => {
  it('keeps sites the cache has forgotten and replaces those loaded again', () => {
    const previous = stored([
      { key: ['sites', '1'], data: 'old 1' },
      { key: ['sites', '2'], data: 'old 2' }
    ])
    const next = clientWith([{ key: ['sites', '2'], data: 'new 2' }], NOW + 1000)

    const merged = mergePersistedClients(previous, next, MARIA)

    expect(merged.clientState.queries.map(({ queryKey, state }) => [queryKey, state.data])).toEqual(
      [
        [['sites', '1'], 'old 1'],
        [['sites', '2'], 'new 2']
      ]
    )
    expect(merged).toMatchObject({ timestamp: NOW + 1000, ...MARIA })
  })

  it.each([
    ['another user', { owner: 'other@example.com', environment: 'live' }],
    ['the other environment', { owner: 'maria@example.com', environment: 'training' }]
  ])('never keeps data stored for %s', (_, scope) => {
    const previous = stored([{ key: ['sites', '1'], data: 'not maria’s' }], scope)

    const merged = mergePersistedClients(previous, clientWith([]), MARIA)

    expect(merged.clientState.queries).toEqual([])
    expect(merged).toMatchObject(MARIA)
  })

  it('drops kept data older than the maximum age', () => {
    const previous = stored([{ key: ['sites', '1'], data: 'old', updatedAt: NOW }])
    const next = clientWith([], NOW + CACHE_MAX_AGE_MS + 1)

    expect(mergePersistedClients(previous, next, MARIA).clientState.queries).toEqual([])
  })

  it('starts again when the stored data has another format (buster)', () => {
    const previous = { ...stored([{ key: ['sites', '1'], data: 'old' }]), buster: '0' }

    expect(mergePersistedClients(previous, clientWith([]), MARIA).clientState.queries).toEqual([])
  })

  it('drops every query of a site no longer in the sites list (deleted or access removed)', () => {
    const previous = stored([
      { key: ['sites', '1'], data: {} },
      { key: ['sites', '1', 'registration'], data: [] },
      { key: ['sites', '2', 'registration'], data: [] }
    ])
    const next = clientWith([{ key: ['sites'], data: [{ id: 2 }] }])

    expect(keysOf(mergePersistedClients(previous, next, MARIA))).toEqual([
      ['sites', '2', 'registration'],
      ['sites']
    ])
  })

  it('drops a monitoring form no longer in its site’s list', () => {
    const previous = stored([
      { key: ['sites', '1', 'monitors', '5'], data: {} },
      { key: ['sites', '1', 'monitors', '6'], data: {} }
    ])
    const next = clientWith([{ key: ['sites', '1', 'monitors'], data: [{ id: 6 }] }])

    expect(keysOf(mergePersistedClients(previous, next, MARIA))).toEqual([
      ['sites', '1', 'monitors', '6'],
      ['sites', '1', 'monitors']
    ])
  })
})

describe('persister', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('writes at most once a second, with the latest data, merged with what is stored', async () => {
    store.set(KEY, stored([{ key: ['sites', '1'], data: 'kept' }]))

    persister.persistClient(clientWith([{ key: ['sites', '2'], data: 'first' }]))
    persister.persistClient(clientWith([{ key: ['sites', '3'], data: 'latest' }]))
    expect(update).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1000)

    expect(update).toHaveBeenCalledTimes(1)
    expect(storedKeys()).toEqual([
      ['sites', '1'],
      ['sites', '3']
    ])
    expect(store.get(KEY)).toMatchObject(MARIA)
  })

  it('stores nothing without a signed-in user', async () => {
    setCacheOwner(null)
    persister.persistClient(clientWith([{ key: ['sites', '1'], data: 'nobody’s' }]))
    await vi.advanceTimersByTimeAsync(1000)

    expect(store.has(KEY)).toBe(false)
  })

  it('never writes the previous data back after it was cleared', async () => {
    persister.persistClient(clientWith([{ key: ['sites', '1'], data: 'previous user' }]))
    await clearPersistedQueries()
    await vi.advanceTimersByTimeAsync(1000)

    expect(store.has(KEY)).toBe(false)
  })

  it('removes the stored queries of a site', async () => {
    store.set(
      KEY,
      stored([
        { key: ['sites', '1'], data: {} },
        { key: ['sites', '1', 'registration'], data: [] },
        { key: ['sites', '2'], data: {} }
      ])
    )

    await removePersistedQueries(['sites', '1'])

    expect(storedKeys()).toEqual([['sites', '2']])
  })
})

describe('other tabs', () => {
  it('tells them when the stored data is cleared', async () => {
    const received: unknown[] = []
    const otherTab = new BroadcastChannel('mrtt-query-cache')
    otherTab.addEventListener('message', (event) => received.push(event.data))

    await clearPersistedQueries()
    await vi.waitFor(() => expect(received).toEqual(['cleared']))
    otherTab.close()
  })

  it('drops this tab’s data and stops storing when another tab clears it', async () => {
    const cleared = vi.fn<() => void>()
    setClearedElsewhereHandler(cleared)
    const otherTab = new BroadcastChannel('mrtt-query-cache')

    otherTab.postMessage('cleared')
    await vi.waitFor(() => expect(cleared).toHaveBeenCalled())
    otherTab.close()

    vi.useFakeTimers()
    persister.persistClient(clientWith([{ key: ['sites', '1'], data: 'previous user' }]))
    await vi.advanceTimersByTimeAsync(1000)
    expect(store.has(KEY)).toBe(false)
  })
})

describe('restoreQueries', () => {
  it('restores the data of the stored profile’s user in the current environment', async () => {
    store.set(KEY, stored([{ key: ['sites', '1', 'registration'], data: ['answer'] }]))
    const queryClient = new QueryClient()

    await restoreQueries(queryClient, NOW)

    expect(queryClient.getQueryData(['sites', '1', 'registration'])).toEqual(['answer'])
  })

  it.each([
    ['another user', { owner: 'other@example.com', environment: 'live' }],
    ['the other environment', { owner: 'maria@example.com', environment: 'training' }]
  ])('restores nothing stored for %s', async (_, scope) => {
    store.set(KEY, stored([{ key: ['sites', '1'], data: 'not maria’s' }], scope))
    const queryClient = new QueryClient()

    await restoreQueries(queryClient, NOW)

    expect(queryClient.getQueryData(['sites', '1'])).toBeUndefined()
  })

  it('restores nothing without a stored profile', async () => {
    vi.mocked(readProfile).mockResolvedValueOnce(null)
    store.set(KEY, stored([{ key: ['sites', '1'], data: 'maria’s' }]))
    const queryClient = new QueryClient()

    await restoreQueries(queryClient, NOW)

    expect(queryClient.getQueryData(['sites', '1'])).toBeUndefined()
  })

  it('leaves out queries older than the maximum age', async () => {
    store.set(
      KEY,
      stored(
        [
          { key: ['sites', '1'], data: 'old', updatedAt: NOW - CACHE_MAX_AGE_MS - 1 },
          { key: ['sites', '2'], data: 'recent', updatedAt: NOW }
        ],
        MARIA,
        NOW
      )
    )
    const queryClient = new QueryClient()

    await restoreQueries(queryClient, NOW)

    expect(queryClient.getQueryData(['sites', '1'])).toBeUndefined()
    expect(queryClient.getQueryData(['sites', '2'])).toBe('recent')
  })

  it('stores the cache as it changes and restores it into a new client', async () => {
    vi.useFakeTimers()
    const online = new QueryClient()
    const unsubscribe = subscribeToQueries(online)
    online.setQueryData(['sites', '1', 'registration'], [{ question_id: '1.1' }])
    await vi.advanceTimersByTimeAsync(1000)
    unsubscribe()
    vi.useRealTimers()

    const offline = new QueryClient()
    await restoreQueries(offline)

    expect(offline.getQueryData(['sites', '1', 'registration'])).toEqual([{ question_id: '1.1' }])
  })
})
