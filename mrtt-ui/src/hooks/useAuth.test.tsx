import '@testing-library/jest-dom'
import { StrictMode } from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { AuthProvider, useAuth } from './useAuth'
import { exchangeCode, readAndStripCode, silentSsoCheck, ssoLogout } from '@/hooks/sso'
import { api } from '@/lib/api'
import { clearLogoutPending, isLogoutPending, markLogoutPending } from '@/lib/auth/pendingLogout'
import { clearProfile, readProfile, saveProfile } from '@/lib/auth/storedProfile'
import { getAuthToken, setAuthToken } from '@/lib/auth/token'
import { setWaitingForSession } from '@/lib/offline/connection'
import { getQueryClient } from '@/lib/queryClient'

vi.mock('@/hooks/sso', () => ({
  exchangeCode: vi.fn<typeof exchangeCode>(),
  readAndStripCode: vi.fn<typeof readAndStripCode>(),
  silentSsoCheck: vi.fn<typeof silentSsoCheck>(),
  ssoLogout: vi.fn<typeof ssoLogout>(async () => true)
}))

// The pending-logout flag, kept in memory instead of IndexedDB.
let logoutPending = false
vi.mock('@/lib/auth/pendingLogout', () => ({
  markLogoutPending: vi.fn<typeof markLogoutPending>(async () => {
    logoutPending = true
  }),
  isLogoutPending: vi.fn<typeof isLogoutPending>(async () => logoutPending),
  clearLogoutPending: vi.fn<typeof clearLogoutPending>(async () => {
    logoutPending = false
  })
}))

vi.mock('@/lib/auth/storedProfile', () => ({
  readProfile: vi.fn<typeof readProfile>(async () => null),
  saveProfile: vi.fn<typeof saveProfile>(async () => {}),
  clearProfile: vi.fn<typeof clearProfile>(async () => {})
}))

const AuthStatus = () => {
  const { isChecking, isLoggedIn, currentUser } = useAuth()
  if (isChecking) return <span>checking</span>
  return <span>{isLoggedIn ? `logged in as ${currentUser?.email}` : 'logged out'}</span>
}

const renderInStrictMode = () =>
  render(
    <StrictMode>
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    </StrictMode>
  )

describe('AuthProvider bootstrap', () => {
  beforeEach(() => {
    vi.mocked(readAndStripCode).mockReturnValue(null)
    vi.mocked(silentSsoCheck).mockResolvedValue(null)
    vi.mocked(exchangeCode).mockReset()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('clears the checking state under StrictMode when there is no SSO session', async () => {
    renderInStrictMode()

    expect(screen.getByText('checking')).toBeInTheDocument()
    expect(await screen.findByText('logged out')).toBeInTheDocument()
    // StrictMode double-invokes effects; the bootstrap must still run only once
    expect(silentSsoCheck).toHaveBeenCalledTimes(1)
  })

  it('logs the user in when the silent SSO check returns a code', async () => {
    vi.mocked(silentSsoCheck).mockResolvedValue('sso-code')
    vi.mocked(exchangeCode).mockResolvedValue({
      token: 'jwt',
      user: { email: 'maria@example.com' }
    })

    renderInStrictMode()

    expect(await screen.findByText('logged in as maria@example.com')).toBeInTheDocument()
    expect(exchangeCode).toHaveBeenCalledWith('sso-code')
    expect(exchangeCode).toHaveBeenCalledTimes(1)
  })

  it('falls back to logged out when the SSO bootstrap throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(silentSsoCheck).mockRejectedValue(new Error('NEXT_PUBLIC_GMW_URL is not set'))

    renderInStrictMode()

    expect(await screen.findByText('logged out')).toBeInTheDocument()
  })
})

describe('AuthProvider session changes', () => {
  beforeEach(() => {
    vi.mocked(readAndStripCode).mockReturnValue(null)
    vi.mocked(silentSsoCheck).mockResolvedValue(null)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  const SessionButtons = () => {
    const { isChecking, login, logout } = useAuth()
    if (isChecking) return <span>checking</span>
    return (
      <>
        <button onClick={() => login('jwt', { email: 'next@example.com' })}>log in</button>
        <button onClick={logout}>log out</button>
      </>
    )
  }

  it.each(['log in', 'log out'])(
    'drops cached API data on %s, so the next user never sees it',
    async (action) => {
      const queryClient = getQueryClient()
      queryClient.setQueryData(['sites'], [{ id: 1, site_name: 'Previous user site' }])

      render(
        <AuthProvider>
          <SessionButtons />
        </AuthProvider>
      )
      fireEvent.click(await screen.findByText(action))

      expect(queryClient.getQueryData(['sites'])).toBeUndefined()
    }
  )

  it('signs out when the API rejects the token', async () => {
    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    )
    await screen.findByText('logged out')
    act(() => {
      setAuthToken('expired')
    })

    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    await api.get('/sites').catch(() => {})
    vi.unstubAllGlobals()

    expect(getAuthToken()).toBeNull()
  })
})

describe('AuthProvider stored profile', () => {
  beforeEach(() => {
    vi.mocked(readAndStripCode).mockReturnValue(null)
    vi.mocked(silentSsoCheck).mockResolvedValue(null)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  const LoginLogout = () => {
    const { isChecking, login, logout } = useAuth()
    if (isChecking) return <span>checking</span>
    return (
      <>
        <button onClick={() => login('jwt', { email: 'maria@example.com', name: 'María' })}>
          log in
        </button>
        <button onClick={logout}>log out</button>
      </>
    )
  }

  it('stores the profile, never the token, on sign-in', async () => {
    render(
      <AuthProvider>
        <LoginLogout />
      </AuthProvider>
    )
    fireEvent.click(await screen.findByText('log in'))

    expect(saveProfile).toHaveBeenCalledWith({ email: 'maria@example.com', name: 'María' })
    expect(JSON.stringify(vi.mocked(saveProfile).mock.calls)).not.toContain('jwt')
  })

  it('clears the stored profile on logout', async () => {
    render(
      <AuthProvider>
        <LoginLogout />
      </AuthProvider>
    )
    fireEvent.click(await screen.findByText('log out'))

    expect(clearProfile).toHaveBeenCalled()
  })
})

describe('AuthProvider offline', () => {
  const profile = { user: { email: 'maria@example.com' }, signedInAt: Date.now() }

  const setNetwork = (online: boolean) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  }

  const OfflineStatus = () => {
    const { isChecking, isLoggedIn, isOfflineSession, currentUser, login } = useAuth()
    if (isChecking) return <span>checking</span>
    return (
      <>
        <span>
          {isLoggedIn ? `logged in as ${currentUser?.email}` : 'logged out'}
          {isOfflineSession && ' (offline)'}
        </span>
        <button onClick={() => login('password-jwt', { email: 'maria@example.com' })}>
          log in as maria
        </button>
        <button onClick={() => login('other-jwt', { email: 'other@example.com' })}>
          log in as other
        </button>
      </>
    )
  }

  const renderOffline = () =>
    render(
      <AuthProvider>
        <OfflineStatus />
      </AuthProvider>
    )

  beforeEach(() => {
    setAuthToken(null)
    getQueryClient().clear()
    vi.mocked(readAndStripCode).mockReturnValue(null)
    vi.mocked(silentSsoCheck).mockResolvedValue(null)
    vi.mocked(readProfile).mockResolvedValue(profile)
    setNetwork(false)
  })

  afterEach(() => {
    setWaitingForSession(false)
    setNetwork(true)
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('starts signed in from the stored profile, without a token or an SSO check', async () => {
    renderOffline()

    expect(await screen.findByText('logged in as maria@example.com (offline)')).toBeInTheDocument()
    expect(silentSsoCheck).not.toHaveBeenCalled()
    expect(getAuthToken()).toBeNull()
    // No requests go out until there is a token.
    expect(onlineManager.isOnline()).toBe(false)
  })

  it('stays signed out offline without a stored profile', async () => {
    vi.mocked(readProfile).mockResolvedValue(null)
    renderOffline()

    expect(await screen.findByText('logged out')).toBeInTheDocument()
    expect(silentSsoCheck).not.toHaveBeenCalled()
  })

  it('signs back in with silent SSO when the connection returns, keeping cached data', async () => {
    getQueryClient().setQueryData(['sites'], [{ id: 1 }])
    renderOffline()
    await screen.findByText('logged in as maria@example.com (offline)')

    vi.mocked(silentSsoCheck).mockResolvedValue('sso-code')
    vi.mocked(exchangeCode).mockResolvedValue({
      token: 'jwt',
      user: { email: 'maria@example.com' }
    })
    act(() => setNetwork(true))

    expect(await screen.findByText('logged in as maria@example.com')).toBeInTheDocument()
    expect(getAuthToken()).toBe('jwt')
    expect(getQueryClient().getQueryData(['sites'])).toEqual([{ id: 1 }])
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('shows the login form when silent SSO fails after reconnecting, keeping data and holding requests', async () => {
    getQueryClient().setQueryData(['sites'], [{ id: 1 }])
    renderOffline()
    await screen.findByText('logged in as maria@example.com (offline)')

    act(() => setNetwork(true))

    expect(await screen.findByText('logged out')).toBeInTheDocument()
    expect(getQueryClient().getQueryData(['sites'])).toEqual([{ id: 1 }])
    expect(clearProfile).not.toHaveBeenCalled()
    expect(onlineManager.isOnline()).toBe(false)

    // The same user signing in again gets their data back and requests go out.
    fireEvent.click(screen.getByText('log in as maria'))
    expect(getQueryClient().getQueryData(['sites'])).toEqual([{ id: 1 }])
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('drops the cached data when someone else signs in after reconnecting', async () => {
    getQueryClient().setQueryData(['sites'], [{ id: 1 }])
    renderOffline()
    await screen.findByText('logged in as maria@example.com (offline)')
    act(() => setNetwork(true))
    await screen.findByText('logged out')

    fireEvent.click(screen.getByText('log in as other'))

    await waitFor(() => expect(getQueryClient().getQueryData(['sites'])).toBeUndefined())
  })
})

describe('AuthProvider logout and GMW session', () => {
  beforeEach(() => {
    logoutPending = false
    setAuthToken(null)
    vi.mocked(readAndStripCode).mockReturnValue(null)
    vi.mocked(silentSsoCheck).mockResolvedValue(null)
    vi.mocked(readProfile).mockResolvedValue(null)
    vi.mocked(ssoLogout).mockResolvedValue(true)
  })

  afterEach(() => {
    setWaitingForSession(false)
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  const Session = () => {
    const { isChecking, isLoggedIn, login, logout } = useAuth()
    if (isChecking) return <span>checking</span>
    return (
      <>
        <span>{isLoggedIn ? 'logged in' : 'logged out'}</span>
        <button onClick={() => login('jwt', { email: 'maria@example.com' })}>log in</button>
        <button onClick={logout}>log out</button>
      </>
    )
  }

  const renderSession = () =>
    render(
      <AuthProvider>
        <Session />
      </AuthProvider>
    )

  it('ends the GMW session on logout', async () => {
    renderSession()
    fireEvent.click(await screen.findByText('log in'))
    fireEvent.click(screen.getByText('log out'))

    await waitFor(() => expect(ssoLogout).toHaveBeenCalled())
    await waitFor(() => expect(logoutPending).toBe(false))
  })

  it('keeps the logout pending when the GMW session cannot be ended (offline)', async () => {
    vi.mocked(ssoLogout).mockResolvedValue(false)
    renderSession()
    fireEvent.click(await screen.findByText('log in'))
    fireEvent.click(screen.getByText('log out'))

    await waitFor(() => expect(markLogoutPending).toHaveBeenCalled())
    await waitFor(() => expect(ssoLogout).toHaveBeenCalled())
    expect(logoutPending).toBe(true)
  })

  it('skips silent SSO while a pending logout cannot be finished', async () => {
    logoutPending = true
    vi.mocked(ssoLogout).mockResolvedValue(false)
    vi.mocked(silentSsoCheck).mockResolvedValue('sso-code')
    renderSession()

    expect(await screen.findByText('logged out')).toBeInTheDocument()
    expect(silentSsoCheck).not.toHaveBeenCalled()
    expect(await isLogoutPending()).toBe(true)
  })

  it('finishes a pending logout before silent SSO', async () => {
    logoutPending = true
    renderSession()

    expect(await screen.findByText('logged out')).toBeInTheDocument()
    expect(ssoLogout).toHaveBeenCalled()
    expect(silentSsoCheck).toHaveBeenCalled()
    expect(logoutPending).toBe(false)
  })

  it('still signs in with a code from the URL while a logout is pending', async () => {
    logoutPending = true
    vi.mocked(ssoLogout).mockResolvedValue(false)
    vi.mocked(readAndStripCode).mockReturnValue('code')
    vi.mocked(exchangeCode).mockResolvedValue({
      token: 'jwt',
      user: { email: 'maria@example.com' }
    })
    renderSession()

    expect(await screen.findByText('logged in')).toBeInTheDocument()
    expect(logoutPending).toBe(false)
  })

  it.each([
    [true, false],
    [false, true]
  ])(
    'with the GMW session replaced = %s on sign-in, the pending logout stays = %s',
    async (gmwSessionReplaced, stillPending) => {
      logoutPending = true
      const SignIn = () => {
        const { isChecking, login } = useAuth()
        if (isChecking) return <span>checking</span>
        return (
          <button
            onClick={() => login('jwt', { email: 'maria@example.com' }, { gmwSessionReplaced })}>
            sign in
          </button>
        )
      }
      vi.mocked(ssoLogout).mockResolvedValue(false)
      render(
        <AuthProvider>
          <SignIn />
        </AuthProvider>
      )
      fireEvent.click(await screen.findByText('sign in'))

      await waitFor(() => expect(logoutPending).toBe(stillPending))
    }
  )

  it('stays logged out when the user logs out while reconnecting', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    vi.mocked(readProfile).mockResolvedValue({
      user: { email: 'maria@example.com' },
      signedInAt: Date.now()
    })
    let answerSso: (code: string | null) => void = () => {}
    vi.mocked(silentSsoCheck).mockImplementation(
      () => new Promise((resolve) => (answerSso = resolve))
    )
    vi.mocked(exchangeCode).mockResolvedValue({
      token: 'jwt',
      user: { email: 'maria@example.com' }
    })
    renderSession()
    await screen.findByText('logged in')

    // Back online: silent SSO starts, then the user logs out before it answers.
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(silentSsoCheck).toHaveBeenCalled())
    fireEvent.click(screen.getByText('log out'))
    await act(async () => answerSso('sso-code'))

    expect(screen.getByText('logged out')).toBeInTheDocument()
    expect(getAuthToken()).toBeNull()
  })
})
