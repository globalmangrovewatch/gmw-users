import { del, get, set } from 'idb-keyval'

// Logging out also ends the GMW session, or silent SSO would sign the user straight back in.
// Offline that request cannot be sent, so the logout is marked pending on the device and
// finished before the next silent SSO check (see `AuthProvider`).
const KEY = 'mrtt-sso-logout-pending'

// If storage is unavailable the flag is lost, and silent SSO behaves as it did before.
export async function markLogoutPending(): Promise<void> {
  try {
    await set(KEY, true)
  } catch (error) {
    console.warn('Could not store the pending logout', error)
  }
}

export async function isLogoutPending(): Promise<boolean> {
  try {
    return (await get(KEY)) === true
  } catch (error) {
    console.warn('Could not read the pending logout', error)
    return false
  }
}

export async function clearLogoutPending(): Promise<void> {
  try {
    await del(KEY)
  } catch (error) {
    console.warn('Could not clear the pending logout', error)
  }
}
