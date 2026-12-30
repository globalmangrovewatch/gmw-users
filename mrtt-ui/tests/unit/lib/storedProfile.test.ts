import { del, get, set, update } from 'idb-keyval'

import {
  clearProfile,
  markProfileRejected,
  PROFILE_MAX_AGE_MS,
  readProfile,
  saveProfile
} from '@/lib/auth/storedProfile'

const store = new Map<string, unknown>()

vi.mock('idb-keyval', () => ({
  get: vi.fn<(key: string) => Promise<unknown>>(async (key) => store.get(key)),
  set: vi.fn<(key: string, value: unknown) => Promise<void>>(async (key, value) => {
    store.set(key, value)
  }),
  del: vi.fn<(key: string) => Promise<void>>(async (key) => {
    store.delete(key)
  }),
  update: vi.fn<(key: string, updater: (old: unknown) => unknown) => Promise<void>>(
    async (key, updater) => {
      store.set(key, updater(store.get(key)))
    }
  )
}))

const NOW = Date.UTC(2026, 11, 28)

describe('stored profile', () => {
  beforeEach(() => {
    store.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stores the profile and the sign-in time', async () => {
    await saveProfile({ email: 'maria@example.com', name: 'María', organization: 'GMW' }, NOW)

    expect(await readProfile(NOW)).toEqual({
      user: { email: 'maria@example.com', name: 'María', organization: 'GMW' },
      signedInAt: NOW
    })
  })

  it('never stores anything but the profile fields, such as a token', async () => {
    const user = { email: 'maria@example.com', token: 'jwt', accessToken: 'jwt' }
    await saveProfile(user, NOW)

    expect(JSON.stringify([...store.values()])).not.toContain('jwt')
  })

  it('ignores a profile older than the maximum age', async () => {
    await saveProfile({ email: 'maria@example.com' }, NOW)

    expect(await readProfile(NOW + PROFILE_MAX_AGE_MS)).not.toBeNull()
    expect(await readProfile(NOW + PROFILE_MAX_AGE_MS + 1)).toBeNull()
  })

  it.each([
    ['nothing stored', undefined],
    ['no email', { user: {}, signedInAt: NOW }],
    ['no sign-in time', { user: { email: 'maria@example.com' } }],
    ['not an object', 'maria@example.com']
  ])('reads %s as no profile', async (_, value) => {
    vi.mocked(get).mockResolvedValueOnce(value)

    expect(await readProfile(NOW)).toBeNull()
  })

  it('marks the profile rejected until the user signs in again', async () => {
    await saveProfile({ email: 'maria@example.com' }, NOW)
    await markProfileRejected()

    expect(await readProfile(NOW)).toEqual({
      user: { email: 'maria@example.com' },
      signedInAt: NOW,
      rejected: true
    })

    await saveProfile({ email: 'maria@example.com' }, NOW)
    expect((await readProfile(NOW))?.rejected).toBeUndefined()
  })

  it('marks nothing when no profile is stored', async () => {
    await markProfileRejected()

    expect(await readProfile(NOW)).toBeNull()
    vi.mocked(update).mockRejectedValueOnce(new Error('IndexedDB blocked'))
    await expect(markProfileRejected()).resolves.toBeUndefined()
  })

  it('clears the profile', async () => {
    await saveProfile({ email: 'maria@example.com' }, NOW)
    await clearProfile()

    expect(await readProfile(NOW)).toBeNull()
  })

  it('treats storage that fails (e.g. private browsing) as no profile', async () => {
    vi.mocked(get).mockRejectedValueOnce(new Error('IndexedDB blocked'))
    vi.mocked(set).mockRejectedValueOnce(new Error('IndexedDB blocked'))
    vi.mocked(del).mockRejectedValueOnce(new Error('IndexedDB blocked'))

    await expect(saveProfile({ email: 'maria@example.com' }, NOW)).resolves.toBeUndefined()
    await expect(readProfile(NOW)).resolves.toBeNull()
    await expect(clearProfile()).resolves.toBeUndefined()
  })
})
