import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { onUnauthorized } from '@/lib/api'
import { clearLogoutPending, isLogoutPending, markLogoutPending } from '@/lib/auth/pendingLogout'
import {
  clearProfile,
  markProfileRejected,
  readProfile,
  saveProfile
} from '@/lib/auth/storedProfile'
import { setAuthToken } from '@/lib/auth/token'
import { clearMapCache } from '@/lib/offline/clearMapCache'
import { isNetworkOnline, setWaitingForSession, subscribeNetwork } from '@/lib/offline/connection'
import {
  dropQueriesKeepSaves,
  requestPersistentStorage,
  setCacheOwner
} from '@/lib/offline/queryPersistence'
import { hasUnsyncedSaves } from '@/lib/offline/syncStatus'
import { clearQueryCache, getQueryClient } from '@/lib/queryClient'
import {
  exchangeCode,
  readAndStripCode,
  silentSsoCheck,
  ssoLogout,
  type SSOUser
} from '@/hooks/sso'

export type AuthUser = SSOUser

type SignInOptions = {
  /**
   * The GMW session now belongs to this user: they signed in through GMW, or the GMW session
   * was opened for their token. Only then is a pending logout of the previous GMW session
   * dropped; otherwise it is still ended before the next silent SSO check.
   */
  gmwSessionReplaced?: boolean
}

type AuthContextValue = {
  token: string | null
  currentUser: AuthUser | null
  isLoggedIn: boolean
  /** Signed in offline from the profile stored on this device, without a token. */
  isOfflineSession: boolean
  isChecking: boolean
  login: (token: string, user?: AuthUser | null, options?: SignInOptions) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Ends the GMW session so silent SSO does not sign the user back in. Marked pending first, so a
// logout made offline (or a closed tab) is finished before the next silent SSO check.
async function endSsoSession() {
  await markLogoutPending()
  if (await ssoLogout()) await clearLogoutPending()
}

// Finishes a logout left pending. Resolves to whether silent SSO may run: not while the GMW
// session from before the logout may still be open.
async function finishPendingLogout() {
  if (!(await isLogoutPending())) return true
  if (!(await ssoLogout())) return false
  await clearLogoutPending()
  return true
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setTokenState] = useState<string | null>(null)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [isOfflineSession, setIsOfflineSession] = useState(false)
  const [isChecking, setIsChecking] = useState(true)
  const bootstrappedRef = useRef(false)
  const reconnectingRef = useRef(false)
  // Counts every time a session starts or ends. A sign-in that was waiting on SSO is dropped if
  // the count changed meanwhile, so logging out during it is never undone.
  const sessionChangeCountRef = useRef(0)
  // The email of the user whose data the query cache holds. It survives a session that ends
  // without logging out (silent SSO failing after reconnecting), so that user signing back in
  // still has their saves that were not sent yet.
  const cacheOwnerRef = useRef<string | null>(null)

  const applySession = useCallback(
    (
      nextToken: string,
      nextUser?: AuthUser | null,
      { gmwSessionReplaced = false }: SignInOptions = {}
    ) => {
      sessionChangeCountRef.current += 1
      // Cached API data and map areas belong to whoever was signed in. They are dropped when
      // someone else signs in, so they never see the previous user's sites, answers or the
      // places they looked at, and kept for the same user.
      if (!nextUser || nextUser.email !== cacheOwnerRef.current) {
        clearQueryCache()
        void clearMapCache()
      }
      cacheOwnerRef.current = nextUser?.email ?? null
      setCacheOwner(cacheOwnerRef.current)
      setAuthToken(nextToken)
      setTokenState(nextToken)
      setCurrentUser(nextUser ?? null)
      setIsOfflineSession(false)
      // The profile (never the token) lets the next offline start sign in.
      void (nextUser ? saveProfile(nextUser) : clearProfile())
      if (gmwSessionReplaced) void clearLogoutPending()
      // Requests held until there was a token can be sent now.
      setWaitingForSession(false)
      requestPersistentStorage()
    },
    []
  )

  // Logging out: forget everything about this user.
  const clearSession = useCallback(() => {
    sessionChangeCountRef.current += 1
    clearQueryCache()
    void clearMapCache()
    cacheOwnerRef.current = null
    setCacheOwner(null)
    setAuthToken(null)
    setTokenState(null)
    setCurrentUser(null)
    setIsOfflineSession(false)
    void clearProfile()
    setWaitingForSession(false)
  }, [])

  // Offline with a profile stored on this device: signed in without a token. Requests are held
  // (they would fail without a token) until the connection returns and silent SSO gets one.
  const startOfflineSession = useCallback((user: AuthUser) => {
    cacheOwnerRef.current = user.email
    setCacheOwner(user.email)
    setCurrentUser(user)
    setIsOfflineSession(true)
    setWaitingForSession(true)
    requestPersistentStorage()
  }, [])

  // Back online, but silent SSO did not sign the user in: the protected routes send them to the
  // login form. Their cached data and unsent saves stay, and requests stay held, until they
  // sign in again.
  const endOfflineSession = useCallback(() => {
    setCurrentUser(null)
    setIsOfflineSession(false)
  }, [])

  // The user logged out: also end their GMW session.
  const logout = useCallback(() => {
    clearSession()
    void endSsoSession()
  }, [clearSession])

  // The API rejected the token (e.g. it expired or was revoked): sign out so the protected routes
  // send the user back to the login page. With nothing waiting to sync, everything is forgotten,
  // as on logout. Saves not synced yet must survive it, so only they stay on the device, with
  // their owner and the profile (marked rejected, so it no longer starts an offline session), and
  // requests are held until a new sign-in: the same user signing back in sends the saves; anyone
  // else clears them (see applySession).
  const expireSession = useCallback(() => {
    const queryClient = getQueryClient()
    if (!hasUnsyncedSaves(queryClient)) {
      clearSession()
      return
    }
    sessionChangeCountRef.current += 1
    void dropQueriesKeepSaves(queryClient)
    void markProfileRejected()
    setAuthToken(null)
    setTokenState(null)
    setCurrentUser(null)
    setIsOfflineSession(false)
    setWaitingForSession(true)
  }, [clearSession])

  useEffect(() => onUnauthorized(expireSession), [expireSession])

  useEffect(() => {
    // Run the bootstrap exactly once for the lifetime of the provider.
    // React 18 StrictMode mounts, unmounts and re-mounts effects in dev; the
    // ref guard makes the second run a no-op. The first run must therefore
    // always be allowed to finish and clear `isChecking`, which is why there
    // is deliberately no "cancelled" flag here (a previous version had one and
    // left the app on the loading spinner forever in development).
    if (bootstrappedRef.current) return
    bootstrappedRef.current = true

    const changeCountAtStart = sessionChangeCountRef.current
    const tryExchange = async (code: string) => {
      try {
        const data = await exchangeCode(code)
        if (sessionChangeCountRef.current === changeCountAtStart) {
          applySession(data.token, data.user, { gmwSessionReplaced: true })
        }
      } catch (error) {
        console.warn('SSO code exchange failed', error)
      }
    }

    const bootstrap = async () => {
      try {
        // Inside the silent-SSO iframe, skip bootstrap entirely (the callback
        // page only needs to postMessage to its parent window).
        if (window.top !== window.self) return

        const profile = await readProfile()
        cacheOwnerRef.current = profile?.user.email ?? null
        const codeFromUrl = readAndStripCode()

        // Offline nothing can reach GMW: sign in from the stored profile, if there is one and
        // the API has not refused that user's token since.
        if (!isNetworkOnline()) {
          if (profile && !profile.rejected) startOfflineSession(profile.user)
          return
        }

        // A code in the URL is the user signing in on purpose; silent SSO waits for a pending
        // logout to finish.
        if (codeFromUrl) {
          await tryExchange(codeFromUrl)
        } else if (await finishPendingLogout()) {
          const silentCode = await silentSsoCheck()
          if (silentCode) await tryExchange(silentCode)
        }
      } catch (error) {
        // e.g. NEXT_PUBLIC_GMW_URL missing: fall back to the regular login form.
        console.warn('SSO bootstrap failed', error)
      } finally {
        setIsChecking(false)
      }
    }

    bootstrap()
  }, [applySession, startOfflineSession])

  // During an offline session, sign back in with silent SSO as soon as the connection returns.
  useEffect(() => {
    if (!isOfflineSession) return

    const reconnect = async () => {
      if (reconnectingRef.current || !isNetworkOnline()) return
      reconnectingRef.current = true
      const changeCountAtStart = sessionChangeCountRef.current
      try {
        const code = (await finishPendingLogout()) ? await silentSsoCheck() : null
        const data = code ? await exchangeCode(code) : null
        // The user logged out (or signed in another way) while this was waiting.
        if (sessionChangeCountRef.current !== changeCountAtStart) return
        if (data) applySession(data.token, data.user, { gmwSessionReplaced: true })
        else endOfflineSession()
      } catch (error) {
        console.warn('Signing back in after reconnecting failed', error)
        if (sessionChangeCountRef.current === changeCountAtStart) endOfflineSession()
      } finally {
        reconnectingRef.current = false
      }
    }

    // The connection may already be back by the time this runs.
    void reconnect()
    return subscribeNetwork(() => void reconnect())
  }, [isOfflineSession, applySession, endOfflineSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      currentUser,
      isLoggedIn: Boolean(token) || isOfflineSession,
      isOfflineSession,
      isChecking,
      login: applySession,
      logout
    }),
    [token, currentUser, isOfflineSession, isChecking, applySession, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
