import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { isNetworkOnline, subscribeNetwork } from '@/lib/offline/connection'

/** Whether the browser has a network connection. Assumed online while rendering on the server. */
export function useOnlineStatus() {
  return useSyncExternalStore(subscribeNetwork, isNetworkOnline, () => true)
}

const subscribeRequests = (onChange: () => void) => onlineManager.subscribe(onChange)
const areRequestsOnline = () => onlineManager.isOnline()

/**
 * Whether requests to the API go out: there is a network and a session with a token (see
 * connection.ts). Offline, or while signing back in, they wait.
 */
export function useRequestsOnline() {
  return useSyncExternalStore(subscribeRequests, areRequestsOnline, () => true)
}
