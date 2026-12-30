import { clearMapCache } from '@/lib/offline/clearMapCache'
import { CLEAR_MAP_CACHE_MESSAGE, isClearMapCacheMessage, MAP_CACHE } from '@/lib/offline/mapCache'

type CacheDelete = (name: string) => Promise<boolean>
type PostMessage = (message: unknown) => void

const stubServiceWorker = (
  registration: { active: { postMessage: PostMessage } | null } | undefined
) =>
  vi.stubGlobal('navigator', {
    ...navigator,
    serviceWorker: {
      getRegistration: vi.fn<() => Promise<typeof registration>>(async () => registration)
    }
  })

afterEach(() => vi.unstubAllGlobals())

describe('clearMapCache', () => {
  it('deletes the map cache and asks the service worker to drop its expiry records', async () => {
    const deleteCache = vi.fn<CacheDelete>(async () => true)
    const postMessage = vi.fn<PostMessage>()
    vi.stubGlobal('caches', { delete: deleteCache })
    stubServiceWorker({ active: { postMessage } })

    await clearMapCache()

    expect(deleteCache).toHaveBeenCalledWith(MAP_CACHE)
    expect(postMessage).toHaveBeenCalledWith({ type: CLEAR_MAP_CACHE_MESSAGE })
  })

  it('still deletes the map cache without a service worker', async () => {
    const deleteCache = vi.fn<CacheDelete>(async () => true)
    vi.stubGlobal('caches', { delete: deleteCache })
    stubServiceWorker(undefined)

    await expect(clearMapCache()).resolves.toBeUndefined()
    expect(deleteCache).toHaveBeenCalledWith(MAP_CACHE)
  })

  it('still messages the service worker when the cache cannot be deleted', async () => {
    const postMessage = vi.fn<PostMessage>()
    vi.stubGlobal('caches', {
      delete: vi.fn<CacheDelete>(async () => {
        throw new Error('SecurityError')
      })
    })
    stubServiceWorker({ active: { postMessage } })

    await expect(clearMapCache()).resolves.toBeUndefined()
    expect(postMessage).toHaveBeenCalledWith({ type: CLEAR_MAP_CACHE_MESSAGE })
  })
})

describe('isClearMapCacheMessage', () => {
  it('matches only the clear message', () => {
    expect(isClearMapCacheMessage({ type: CLEAR_MAP_CACHE_MESSAGE })).toBe(true)
    expect(isClearMapCacheMessage({ type: 'SKIP_WAITING' })).toBe(false)
    expect(isClearMapCacheMessage(CLEAR_MAP_CACHE_MESSAGE)).toBe(false)
    expect(isClearMapCacheMessage(null)).toBe(false)
  })
})
