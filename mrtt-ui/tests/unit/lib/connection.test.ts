import { onlineManager } from '@tanstack/react-query'

import { connectOnlineManager, setWaitingForSession } from '@/lib/offline/connection'

const setNetwork = (online: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

describe('online manager connection', () => {
  beforeAll(() => {
    connectOnlineManager()
  })

  afterEach(() => {
    setWaitingForSession(false)
    setNetwork(true)
    vi.restoreAllMocks()
  })

  it('follows the network', () => {
    setNetwork(false)
    expect(onlineManager.isOnline()).toBe(false)

    setNetwork(true)
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('reads the network when it connects, where TanStack would assume online', async () => {
    vi.resetModules()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fresh = await import('@tanstack/react-query')
    const connection = await import('@/lib/offline/connection')
    expect(fresh.onlineManager.isOnline()).toBe(true)

    connection.connectOnlineManager()

    expect(fresh.onlineManager.isOnline()).toBe(false)
  })

  it('holds requests while waiting for a session, even with a network', () => {
    setWaitingForSession(true)
    setNetwork(true)
    expect(onlineManager.isOnline()).toBe(false)

    setWaitingForSession(false)
    expect(onlineManager.isOnline()).toBe(true)
  })
})
