import { onlineManager } from '@tanstack/react-query'

// Whether the browser has a network connection. `navigator.onLine` is false only when there is
// certainly none; true can still be a network without internet, where requests fail as usual.
export const isNetworkOnline = () => typeof navigator === 'undefined' || navigator.onLine

export function subscribeNetwork(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

// TanStack Query sends requests only while `onlineManager` is online: offline, queries and saves
// pause, and they resume when it goes back online. The app reports it online only when there is
// a network AND no session is being waited for. A session started offline has no token, so
// requests must stay paused until a token arrives (silent SSO or the login form); otherwise they
// would go out unauthenticated, fail with 401 and sign the user out.
let waitingForSession = false
let setOnline: ((online: boolean) => void) | null = null

const update = () => setOnline?.(isNetworkOnline() && !waitingForSession)

export function connectOnlineManager() {
  if (setOnline) return
  // TanStack's own listener starts online whatever the network says; this one reads it.
  onlineManager.setEventListener((next) => {
    setOnline = next
    update()
    const unsubscribe = subscribeNetwork(update)
    return () => {
      unsubscribe()
      setOnline = null
    }
  })
}

export function setWaitingForSession(waiting: boolean) {
  waitingForSession = waiting
  connectOnlineManager()
  update()
}
