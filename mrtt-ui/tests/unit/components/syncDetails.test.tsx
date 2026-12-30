import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import ConnectionStatus from '@/components/ConnectionStatus'
import HeaderMenu from '@/components/header-menu'
import { syncDetailsLanguage } from '@/components/SyncDetails'
import language from '@/language'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { saveMutationOptions, type SaveVariables } from '@/lib/offline/saveQueue'

const logout = vi.fn<() => void>()
const push = vi.fn<(href: string) => void>()

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ currentUser: { email: 'maria@example.com' }, logout })
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/components/ui/toast', () => ({
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() }
}))

const DAY_MS = 24 * 60 * 60 * 1000

const variables = (overrides: Partial<SaveVariables> = {}): SaveVariables => ({
  saveId: crypto.randomUUID(),
  api: 'https://api.example',
  siteId: '1',
  section: 'costs',
  sectionTarget: 'interventions',
  payload: [],
  savedAt: Date.now(),
  sentInBackground: true,
  ...overrides
})

let client: QueryClient

// A save the API refused.
const addFailedSave = async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<() => Promise<Response>>(
      async () =>
        new Response(JSON.stringify({ error: 'Server down' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        })
    )
  )
  await act(() =>
    client
      .getMutationCache()
      .build(client, saveMutationOptions(client))
      .execute(variables({ section: 'siteBackground' }))
      .catch(() => {})
  )
}

// A save being sent, or waiting for the connection while offline (never finished here).
const addPendingSave = (overrides: Partial<SaveVariables> = {}) =>
  act(() => {
    void client
      .getMutationCache()
      .build(client, {
        mutationKey: [SAVE_SECTION_MUTATION_KEY],
        mutationFn: () => new Promise(() => {}),
        retry: false
      })
      .execute(variables(overrides))
      .catch(() => {})
  })

const renderWith = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)

beforeEach(() => {
  client = new QueryClient()
  client.setQueryData(['sites'], [{ id: 1, site_name: 'Mangrove bay' }])
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('sync details', () => {
  it('lists the saves not synced, with the reason a save failed', async () => {
    await addFailedSave()
    await addPendingSave()
    renderWith(<ConnectionStatus />)

    await userEvent.setup().click(screen.getByRole('button', { name: syncDetailsLanguage.button }))

    const items = within(await screen.findByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Site Background')
    expect(items[0]).toHaveTextContent('Mangrove bay (site 1)')
    expect(items[0]).toHaveTextContent(`${syncDetailsLanguage.failed}: Server down`)
    expect(items[1]).toHaveTextContent('Costs')
    expect(items[1]).toHaveTextContent(syncDetailsLanguage.syncing)
    expect(screen.getByText(syncDetailsLanguage.lastSaveWins)).toBeInTheDocument()
  })

  it('discards a failed save', async () => {
    await addFailedSave()
    renderWith(<ConnectionStatus />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: syncDetailsLanguage.button }))

    await user.click(await screen.findByRole('button', { name: syncDetailsLanguage.discard }))

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: syncDetailsLanguage.button })
      ).not.toBeInTheDocument()
    )
  })

  it('warns about a save waiting for more than 25 days', async () => {
    onlineManager.setOnline(false)
    await addPendingSave({ savedAt: Date.now() - 26 * DAY_MS })
    renderWith(<ConnectionStatus />)

    await userEvent.setup().click(screen.getByRole('button', { name: syncDetailsLanguage.button }))

    expect(await screen.findByText(syncDetailsLanguage.waiting)).toBeInTheDocument()
    expect(screen.getByText(syncDetailsLanguage.stale)).toBeInTheDocument()
  })
})

describe('logout', () => {
  const openMenuAndLogOut = async () => {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button'))
    await user.click(await screen.findByRole('button', { name: language.header.logout }))
    return user
  }

  it('logs out at once when every change is synced', async () => {
    renderWith(<HeaderMenu />)
    await openMenuAndLogOut()

    expect(logout).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/auth/login')
  })

  it('asks first when changes are not synced, as logging out deletes them', async () => {
    await addFailedSave()
    renderWith(<HeaderMenu />)
    const user = await openMenuAndLogOut()

    const prompt = await screen.findByRole('alertdialog')
    expect(prompt).toHaveTextContent(language.header.unsyncedLogoutPrompt.description)
    expect(logout).not.toHaveBeenCalled()

    await user.click(
      within(prompt).getByRole('button', { name: language.header.unsyncedLogoutPrompt.confirm })
    )
    expect(logout).toHaveBeenCalled()
  })

  it('stays logged in when cancelled', async () => {
    await addFailedSave()
    renderWith(<HeaderMenu />)
    const user = await openMenuAndLogOut()

    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: language.buttons.cancel
      })
    )
    expect(logout).not.toHaveBeenCalled()
  })
})
