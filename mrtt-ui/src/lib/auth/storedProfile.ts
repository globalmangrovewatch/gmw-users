import { del, get, set, update } from 'idb-keyval'

import type { SSOUser } from '@/hooks/sso'

// The signed-in user's profile, kept on the device so the app can start signed in while
// offline. Only the profile and the sign-in time are stored, never the bearer token: offline
// the app makes no API calls, and back online the SSO check gets a fresh token.
// `rejected`: the API refused this user's token, so the profile no longer starts an offline
// session; it is kept only to restore their saves not synced yet once they sign in online again.
export type StoredProfile = { user: SSOUser; signedInAt: number; rejected?: boolean }

const KEY = 'mrtt-signed-in-profile'

// After this long without signing in online, the profile no longer starts an offline session.
export const PROFILE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

const isString = (value: unknown): value is string => typeof value === 'string'

// Copies only the known profile fields, so nothing else on the user object reaches the device.
const toProfileUser = ({ name, email, organization }: SSOUser): SSOUser => ({
  email,
  ...(name === undefined ? {} : { name }),
  ...(organization === undefined ? {} : { organization })
})

const parse = (value: unknown): StoredProfile | null => {
  if (!value || typeof value !== 'object') return null
  const { user, signedInAt, rejected } = value as Partial<StoredProfile>
  if (!user || !isString(user.email) || typeof signedInAt !== 'number') return null
  return { user: toProfileUser(user), signedInAt, ...(rejected === true ? { rejected } : {}) }
}

// Storage can be unavailable (private browsing, blocked IndexedDB). Losing the profile only
// means the user signs in again, so failures are logged and ignored.
export async function saveProfile(user: SSOUser, now = Date.now()): Promise<void> {
  try {
    await set(KEY, { user: toProfileUser(user), signedInAt: now } satisfies StoredProfile)
  } catch (error) {
    console.warn('Could not store the signed-in profile', error)
  }
}

export async function readProfile(now = Date.now()): Promise<StoredProfile | null> {
  try {
    const profile = parse(await get(KEY))
    if (!profile || now - profile.signedInAt > PROFILE_MAX_AGE_MS) return null
    return profile
  } catch (error) {
    console.warn('Could not read the signed-in profile', error)
    return null
  }
}

/** The API refused the token: the profile stops starting offline sessions until a new sign-in. */
export async function markProfileRejected(): Promise<void> {
  try {
    await update(KEY, (value) => {
      const profile = parse(value)
      return profile ? ({ ...profile, rejected: true } satisfies StoredProfile) : value
    })
  } catch (error) {
    console.warn('Could not update the signed-in profile', error)
  }
}

export async function clearProfile(): Promise<void> {
  try {
    await del(KEY)
  } catch (error) {
    console.warn('Could not clear the signed-in profile', error)
  }
}
