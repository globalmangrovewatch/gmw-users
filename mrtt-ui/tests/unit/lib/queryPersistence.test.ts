import { dehydrate, QueryClient } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { get, set } from 'idb-keyval'

import {
  CACHE_BUSTER,
  CACHE_MAX_AGE_MS,
  clearPersistedQueries,
  dehydrateOptions,
  mergePersistedClients,
  persister,
  restoreQueries,
  subscribeToQueries
} from '@/lib/offline/queryPersistence'

const store = new Map<string, unknown>()

vi.mock('idb-keyval', () => ({
  get: vi.fn<(key: string) => Promise<unknown>>(async (key) => store.get(key)),
  set: vi.fn<(key: string, value: unknown) => Promise<void>>(async (key, value) => {
    store.set(key, value)
  }),
  del: vi.fn<(key: string) => Promise<void>>(async (key) => {
    store.delete(key)
  })
}))

const NOW = Date.UTC(2026, 11, 28)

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

const storedKeys = () =>
  (store.get('mrtt-query-cache') as PersistedClient | undefined)?.clientState.queries.map(
    ({ queryKey }) => queryKey
  )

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
    const previous = clientWith([
      { key: ['sites', '1'], data: 'old 1' },
      { key: ['sites', '2'], data: 'old 2' }
    ])
    const next = clientWith([{ key: ['sites', '2'], data: 'new 2' }], NOW + 1000)

    const merged = mergePersistedClients(previous, next)

    expect(merged.clientState.queries.map(({ queryKey, state }) => [queryKey, state.data])).toEqual(
      [
        [['sites', '1'], 'old 1'],
        [['sites', '2'], 'new 2']
      ]
    )
    expect(merged.timestamp).toBe(NOW + 1000)
  })

  it('drops kept data older than the maximum age', () => {
    const previous = clientWith([{ key: ['sites', '1'], data: 'old', updatedAt: NOW }])
    const next = clientWith([], NOW + CACHE_MAX_AGE_MS + 1)

    expect(mergePersistedClients(previous, next).clientState.queries).toEqual([])
  })

  it('starts again when the stored data has another format (buster)', () => {
    const previous = { ...clientWith([{ key: ['sites', '1'], data: 'old' }]), buster: '0' }
    const next = clientWith([])

    expect(mergePersistedClients(previous, next)).toBe(next)
  })
})

describe('persister', () => {
  beforeEach(() => {
    store.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('writes at most once a second, with the latest data, merged with what is stored', async () => {
    store.set('mrtt-query-cache', clientWith([{ key: ['sites', '1'], data: 'kept' }]))

    persister.persistClient(clientWith([{ key: ['sites', '2'], data: 'first' }]))
    persister.persistClient(clientWith([{ key: ['sites', '3'], data: 'latest' }]))
    expect(set).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1000)

    expect(set).toHaveBeenCalledTimes(1)
    expect(storedKeys()).toEqual([
      ['sites', '1'],
      ['sites', '3']
    ])
  })

  it('never writes the previous data back after it was cleared', async () => {
    persister.persistClient(clientWith([{ key: ['sites', '1'], data: 'previous user' }]))
    await clearPersistedQueries()
    await vi.advanceTimersByTimeAsync(1000)

    expect(store.has('mrtt-query-cache')).toBe(false)
  })

  it('drops a write already started when the data is cleared', async () => {
    let releaseRead: () => void = () => {}
    vi.mocked(get).mockImplementationOnce(
      () => new Promise((resolve) => (releaseRead = () => resolve(undefined)))
    )
    persister.persistClient(clientWith([{ key: ['sites', '1'], data: 'previous user' }]))
    await vi.advanceTimersByTimeAsync(1000)

    const cleared = clearPersistedQueries()
    releaseRead()
    await cleared

    expect(store.has('mrtt-query-cache')).toBe(false)
  })
})

describe('restore and subscribe', () => {
  beforeEach(() => {
    store.clear()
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
