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
import { clearProfile, readProfile, saveProfile } from '@/lib/auth/storedProfile'
import { setAuthToken } from '@/lib/auth/token'
import { isNetworkOnline, setWaitingForSession, subscribeNetwork } from '@/lib/offline/connection'
import { getQueryClient } from '@/lib/queryClient'
import { exchangeCode, readAndStripCode, silentSsoCheck, type SSOUser } from '@/hooks/sso'

export type AuthUser = SSOUser

type AuthContextValue = {
  token: string | null
  currentUser: AuthUser | null
  isLoggedIn: boolean
  /** Signed in offline from the profile stored on this device, without a token. */
  isOfflineSession: boolean
  isChecking: boolean
  login: (token: string, user?: AuthUser | null) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setTokenState] = useState<string | null>(null)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [isOfflineSession, setIsOfflineSession] = useState(false)
  const [isChecking, setIsChecking] = useState(true)
  const bootstrappedRef = useRef(false)
  const reconnectingRef = useRef(false)
  // The email of the user whose data the query cache holds. It survives a session that ends
  // without logging out (silent SSO failing after reconnecting), so that user signing back in
  // still has their saves that were not sent yet.
  const cacheOwnerRef = useRef<string | null>(null)

  const applySession = useCallback((nextToken: string, nextUser?: AuthUser | null) => {
    // Cached API data belongs to whoever was signed in. It is dropped when someone else signs
    // in, so they never see the previous user's sites and answers, and kept for the same user.
    if (!nextUser || nextUser.email !== cacheOwnerRef.current) getQueryClient().clear()
    cacheOwnerRef.current = nextUser?.email ?? null
    setAuthToken(nextToken)
    setTokenState(nextToken)
    setCurrentUser(nextUser ?? null)
    setIsOfflineSession(false)
    // The profile (never the token) lets the next offline start sign in.
    void (nextUser ? saveProfile(nextUser) : clearProfile())
    // Requests held until there was a token can be sent now.
    setWaitingForSession(false)
  }, [])

  // Logging out, or the API rejecting the token: forget everything about this user.
  const clearSession = useCallback(() => {
    getQueryClient().clear()
    cacheOwnerRef.current = null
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
    setCurrentUser(user)
    setIsOfflineSession(true)
    setWaitingForSession(true)
  }, [])

  // Back online, but silent SSO did not sign the user in: the protected routes send them to the
  // login form. Their cached data and unsent saves stay, and requests stay held, until they
  // sign in again.
  const endOfflineSession = useCallback(() => {
    setCurrentUser(null)
    setIsOfflineSession(false)
  }, [])

  // The API rejected the token (e.g. it expired): sign out so the protected routes send the
  // user back to the login page.
  useEffect(() => onUnauthorized(clearSession), [clearSession])

  useEffect(() => {
    // Run the bootstrap exactly once for the lifetime of the provider.
    // React 18 StrictMode mounts, unmounts and re-mounts effects in dev; the
    // ref guard makes the second run a no-op. The first run must therefore
    // always be allowed to finish and clear `isChecking`, which is why there
    // is deliberately no "cancelled" flag here (a previous version had one and
    // left the app on the loading spinner forever in development).
    if (bootstrappedRef.current) return
    bootstrappedRef.current = true

    const tryExchange = async (code: string) => {
      try {
        const data = await exchangeCode(code)
        applySession(data.token, data.user)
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

        // Offline nothing can reach GMW: sign in from the stored profile, if there is one.
        if (!isNetworkOnline()) {
          if (profile) startOfflineSession(profile.user)
          return
        }

        if (codeFromUrl) {
          await tryExchange(codeFromUrl)
        } else {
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
      try {
        const code = await silentSsoCheck()
        const data = code ? await exchangeCode(code) : null
        if (data) applySession(data.token, data.user)
        else endOfflineSession()
      } catch (error) {
        console.warn('Signing back in after reconnecting failed', error)
        endOfflineSession()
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
      logout: clearSession
    }),
    [token, currentUser, isOfflineSession, isChecking, applySession, clearSession]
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
