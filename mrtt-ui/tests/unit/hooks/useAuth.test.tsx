import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import { clearProfile, saveProfile } from '@/lib/auth/storedProfile'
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
  readProfile: vi.fn<() => Promise<null>>(async () => null)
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
  return hook
}

const rejectToken = async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<() => Promise<Response>>(async () => new Response(null, { status: 401 }))
  )
  await act(() => api.get('/sites').catch(() => {}))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  getQueryClient().clear()
  onlineManager.setOnline(true)
})

describe('a rejected token', () => {
  it('signs the user out but keeps their data, profile and unsent saves, holding requests', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])

    await rejectToken()

    expect(result.current.isLoggedIn).toBe(false)
    expect(getQueryClient().getQueryData(['sites'])).toEqual(['maria’s site'])
    expect(clearProfile).not.toHaveBeenCalled()
    expect(onlineManager.isOnline()).toBe(false)
  })

  it('sends held requests once the same user signs in again, keeping their data', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])
    await rejectToken()

    act(() => result.current.login('token-2', maria))

    expect(result.current.isLoggedIn).toBe(true)
    expect(onlineManager.isOnline()).toBe(true)
    expect(getQueryClient().getQueryData(['sites'])).toEqual(['maria’s site'])
  })

  it('drops the data when someone else signs in next', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])
    await rejectToken()

    act(() => result.current.login('token-3', { ...maria, email: 'other@example.com' }))

    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
  })
})

describe('logging out', () => {
  it('forgets the user, their data and profile', async () => {
    const { result } = await signedIn()
    getQueryClient().setQueryData(['sites'], ['maria’s site'])

    act(() => result.current.logout())

    expect(result.current.isLoggedIn).toBe(false)
    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
    expect(clearProfile).toHaveBeenCalled()
  })
})
