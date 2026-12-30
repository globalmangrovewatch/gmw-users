import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import {
  clearProfile,
  markProfileRejected,
  readProfile,
  saveProfile
} from '@/lib/auth/storedProfile'
import { clearMapCache } from '@/lib/offline/clearMapCache'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { getQueryClient } from '@/lib/queryClient'

vi.mock('@/hooks/sso', () => ({
  exchangeCode: vi.fn<() => Promise<never>>(async () => {
    throw new Error('no SSO in tests')
  }),
  readAndStripCode: vi.fn<() => string | null>(() => null),
  silentSsoCheck: vi.fn<() => Promise<string | null>>(async () => null),
  ssoLogout: vi.fn<() => Promise<boolean>>(async () => true)
}))
vi.mock('@/lib/auth/storedProfile', () => ({
  saveProfile: vi.fn<typeof saveProfile>(async () => {}),
  clearProfile: vi.fn<typeof clearProfile>(async () => {}),
  markProfileRejected: vi.fn<typeof markProfileRejected>(async () => {}),
  readProfile: vi.fn<typeof readProfile>(async () => null)
}))
vi.mock('@/lib/offline/clearMapCache', () => ({
  clearMapCache: vi.fn<typeof clearMapCache>(async () => {})
}))
vi.mock('@/lib/auth/pendingLogout', () => ({
  markLogoutPending: vi.fn<() => Promise<void>>(async () => {}),
  clearLogoutPending: vi.fn<() => Promise<void>>(async () => {}),
  isLogoutPending: vi.fn<() => Promise<boolean>>(async () => false)
}))

const maria = { id: 1, name: 'María', email: 'maria@example.com' }

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={getQueryClient()}>
    <AuthProvider>{children}</AuthProvider>
  </QueryClientProvider>
)

async function signedIn() {
  const hook = renderHook(() => useAuth(), { wrapper })
  await waitFor(() => expect(hook.result.current.isChecking).toBe(false))
  act(() => hook.result.current.login('token-1', maria))
  vi.mocked(clearMapCache).mockClear()
  return hook
}

const rejectToken = async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<() => Promise<Response>>(async () => new Response(null, { status: 401 }))
  )
  await act(() => api.get('/sites').catch(() => {}))
}

const addFailedSave = async () => {
  const client = getQueryClient()
  await act(() =>
    client
      .getMutationCache()
      .build(client, {
        mutationKey: [SAVE_SECTION_MUTATION_KEY, '1', 'costs'],
        mutationFn: () => Promise.reject(new Error('Server error')),
        retry: false
      })
      .execute(undefined)
      .catch(() => {})
  )
}

const unsyncedSaves = () =>
  getQueryClient()
    .getMutationCache()
    .findAll({ mutationKey: [SAVE_SECTION_MUTATION_KEY] }).length

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  getQueryClient().clear()
  onlineManager.setOnline(true)
})

describe('a rejected token with nothing waiting to sync', () => {
  it('forgets the user, their data and profile, as on logout', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])

    await rejectToken()

    expect(result.current.isLoggedIn).toBe(false)
    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
    expect(clearProfile).toHaveBeenCalled()
    expect(clearMapCache).toHaveBeenCalled()
    expect(onlineManager.isOnline()).toBe(true)
  })
})

describe('a rejected token with saves waiting to sync', () => {
  it('signs the user out and keeps only the saves, holding requests', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])
    await addFailedSave()

    await rejectToken()

    expect(result.current.isLoggedIn).toBe(false)
    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
    expect(unsyncedSaves()).toBe(1)
    expect(clearProfile).not.toHaveBeenCalled()
    expect(clearMapCache).not.toHaveBeenCalled()
    expect(markProfileRejected).toHaveBeenCalled()
    expect(onlineManager.isOnline()).toBe(false)
  })

  it('sends held requests once the same user signs in again, keeping their saves', async () => {
    const { result } = await signedIn()
    await addFailedSave()
    await rejectToken()

    act(() => result.current.login('token-2', maria))

    expect(result.current.isLoggedIn).toBe(true)
    expect(onlineManager.isOnline()).toBe(true)
    expect(unsyncedSaves()).toBe(1)
    expect(clearMapCache).not.toHaveBeenCalled()
  })

  it('drops the saves when someone else signs in next', async () => {
    const { result } = await signedIn()
    await addFailedSave()
    await rejectToken()

    act(() => result.current.login('token-3', { ...maria, email: 'other@example.com' }))

    expect(unsyncedSaves()).toBe(0)
    expect(clearMapCache).toHaveBeenCalled()
  })
})

describe('signing in', () => {
  it('keeps the map areas kept on the device for the same user', async () => {
    const { result } = await signedIn()

    act(() => result.current.login('token-2', maria))

    expect(clearMapCache).not.toHaveBeenCalled()
  })

  it('forgets the map areas the previous user viewed when someone else signs in', async () => {
    const { result } = await signedIn()

    act(() => result.current.login('token-2', { ...maria, email: 'other@example.com' }))

    expect(clearMapCache).toHaveBeenCalledTimes(1)
  })
})

describe('starting offline', () => {
  let onLine: { mockRestore: () => void } | undefined
  afterEach(() => onLine?.mockRestore())

  const startOffline = async (rejected: boolean) => {
    vi.mocked(readProfile).mockResolvedValueOnce({
      user: maria,
      signedInAt: Date.now(),
      ...(rejected ? { rejected } : {})
    })
    onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const hook = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(hook.result.current.isChecking).toBe(false))
    return hook.result
  }

  it('signs in from the stored profile', async () => {
    expect((await startOffline(false)).current.isOfflineSession).toBe(true)
  })

  it('does not sign in from a profile whose token the API refused', async () => {
    const result = await startOffline(true)

    expect(result.current.isOfflineSession).toBe(false)
    expect(result.current.isLoggedIn).toBe(false)
  })
})

describe('logging out', () => {
  it('forgets the user, their data, profile and the map areas they viewed', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])

    act(() => result.current.logout())

    expect(result.current.isLoggedIn).toBe(false)
    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
    expect(clearProfile).toHaveBeenCalled()
    expect(clearMapCache).toHaveBeenCalled()
  })
})
