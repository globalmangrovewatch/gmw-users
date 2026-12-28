import { useSyncExternalStore } from 'react'

import { isNetworkOnline, subscribeNetwork } from '@/lib/offline/connection'

/** Whether the browser has a network connection. Assumed online while rendering on the server. */
export function useOnlineStatus() {
  return useSyncExternalStore(subscribeNetwork, isNetworkOnline, () => true)
}
