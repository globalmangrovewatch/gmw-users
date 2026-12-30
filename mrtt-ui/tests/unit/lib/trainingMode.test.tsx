import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import SidebarSettings from '@/components/MobileFooter/SidebarSettings'
import TrainingEnvironmentFrame from '@/components/TrainingEnvironmentFrame'
import language from '@/language'
import { api } from '@/lib/api'
import { env } from '@/lib/env'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { getQueryClient } from '@/lib/queryClient'
import { isTrainingMode, setTrainingMode } from '@/lib/trainingMode'
import { siteQueries, useCreateSite } from '@/queries/sites'

// `env` is parsed once at import; make it writable so a test can drop the training API URL.
vi.mock('@/lib/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/env')>()
  return { env: { ...actual.env } }
})
const TRAINING_API_URL = env.NEXT_PUBLIC_TRAINING_API_URL
const setTrainingApiUrl = (url: string | undefined) => {
  ;(env as { NEXT_PUBLIC_TRAINING_API_URL?: string }).NEXT_PUBLIC_TRAINING_API_URL = url
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  setTrainingMode(false)
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  setTrainingApiUrl(TRAINING_API_URL)
  vi.unstubAllGlobals()
  getQueryClient().getMutationCache().clear()
})

// A form save that failed to sync: it stays until retried or discarded.
const addFailedSave = async () => {
  const client = getQueryClient()
  await act(() =>
    client
      .getMutationCache()
      .build(client, {
        mutationKey: [SAVE_SECTION_MUTATION_KEY, '1', 'costs'],
        mutationFn: () => Promise.reject(new Error('Server error')),
        retry: false
      })
      .execute(undefined)
      .catch(() => {})
  )
}

const renderSettings = () =>
  render(<SidebarSettings />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={getQueryClient()}>{children}</QueryClientProvider>
    )
  })

describe('training mode', () => {
  it('sends API requests to the training API while on', async () => {
    await api.get('/sites')
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(`${env.NEXT_PUBLIC_API_URL}/sites`)

    setTrainingMode(true)
    await api.get('/sites')
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(`${TRAINING_API_URL}/sites`)
  })

  it('remembers the choice and drops cached data from the other environment', () => {
    getQueryClient().setQueryData(['sites'], ['real site'])
    setTrainingMode(true)
    expect(window.localStorage.getItem('mrtt-training-mode')).toBe('true')
    expect(getQueryClient().getQueryData(['sites'])).toBeUndefined()
  })

  it('does not switch offline, where the cleared data could not be loaded again', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    setTrainingMode(true)
    expect(isTrainingMode()).toBe(false)
    vi.restoreAllMocks()
  })

  it('does not switch while form saves are not synced, which belong to this environment', async () => {
    await addFailedSave()
    setTrainingMode(true)
    expect(isTrainingMode()).toBe(false)
  })

  it('stays off and keeps the real API when no training API is configured', async () => {
    setTrainingApiUrl(undefined)
    setTrainingMode(true)
    expect(isTrainingMode()).toBe(false)
    await api.get('/sites')
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(`${env.NEXT_PUBLIC_API_URL}/sites`)
  })
})

describe('site list', () => {
  const sites = [
    { id: 1, site_name: 'Real bay', training: false },
    { id: 2, site_name: 'Old real bay' },
    { id: 3, site_name: 'Practice bay', training: true }
  ]
  const listSites = () => {
    fetchMock.mockResolvedValue(Response.json(sites))
    return getQueryClient().fetchQuery(siteQueries.list())
  }

  it('shows only real sites outside training mode', async () => {
    expect((await listSites()).map((site) => site.id)).toEqual([1, 2])
  })

  it('shows only training sites in training mode', async () => {
    setTrainingMode(true)
    expect((await listSites()).map((site) => site.id)).toEqual([3])
  })
})

describe('useCreateSite', () => {
  const createSite = async (site: { site_name: string }) => {
    const { result } = renderHook(() => useCreateSite(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={getQueryClient()}>{children}</QueryClientProvider>
      )
    })
    await act(() => result.current.mutateAsync(site))
    const [url, init] = fetchMock.mock.calls.at(-1)!
    return { url, body: JSON.parse(String(init?.body)) }
  }

  it('tells the API whether the site is created in training mode', async () => {
    expect(await createSite({ site_name: 'Real bay' })).toEqual({
      url: `${env.NEXT_PUBLIC_API_URL}/sites`,
      body: { site_name: 'Real bay', training: false }
    })

    setTrainingMode(true)
    expect(await createSite({ site_name: 'Practice bay' })).toEqual({
      url: `${TRAINING_API_URL}/sites`,
      body: { site_name: 'Practice bay', training: true }
    })
  })
})

describe('TrainingEnvironmentFrame', () => {
  it('frames the app with a banner only in training mode', async () => {
    const { rerender } = render(
      <TrainingEnvironmentFrame>
        <p>App</p>
      </TrainingEnvironmentFrame>
    )
    expect(screen.getByText('App')).toBeInTheDocument()
    expect(screen.queryByText(language.trainingEnvironment.title)).not.toBeInTheDocument()

    act(() => setTrainingMode(true))
    rerender(
      <TrainingEnvironmentFrame>
        <p>App</p>
      </TrainingEnvironmentFrame>
    )
    expect(screen.getByText('App')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByText(language.trainingEnvironment.title))
    expect(await screen.findByText(language.trainingEnvironment.description)).toBeInTheDocument()
  })
})

describe('SidebarSettings', () => {
  const dialog = language.trainingEnvironment.dialog

  it('disables the training switch offline and says why', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    renderSettings()

    const toggle = screen.getByRole('switch', { name: language.sidebar.trainingEnvironment })
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    expect(toggle).toHaveAccessibleDescription(language.sidebar.trainingUnavailableOffline)
    vi.restoreAllMocks()
  })

  it('disables the dialog button when the connection drops while it is open', async () => {
    const user = userEvent.setup()
    renderSettings()
    await user.click(screen.getByRole('switch', { name: language.sidebar.trainingEnvironment }))
    const dialogElement = await screen.findByRole('dialog')

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })

    expect(within(dialogElement).getByRole('button', { name: dialog.access })).toBeDisabled()
    vi.restoreAllMocks()
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
  })

  it('disables the training switch while changes are not synced and says why', async () => {
    await addFailedSave()
    renderSettings()

    const toggle = screen.getByRole('switch', { name: language.sidebar.trainingEnvironment })
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    expect(toggle).toHaveAccessibleDescription(language.sidebar.trainingUnavailableUnsynced)
  })

  it('hides the training switch when no training API is configured', () => {
    setTrainingApiUrl(undefined)
    renderSettings()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('opens the training dialog from the switch and only changes mode from its button', async () => {
    const user = userEvent.setup()
    renderSettings()
    const toggle = screen.getByRole('switch', { name: language.sidebar.trainingEnvironment })

    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    const dialogElement = await screen.findByRole('dialog', {
      name: language.trainingEnvironment.title
    })
    for (const paragraph of dialog.purpose) {
      expect(within(dialogElement).getByText(paragraph)).toBeInTheDocument()
    }
    expect(within(dialogElement).getByText(dialog.note)).toBeInTheDocument()
    const userGuideLink = within(dialogElement).getByRole('link', { name: dialog.userGuideButton })
    expect(userGuideLink).toHaveAttribute('target', '_blank')
    // Focus starts on the text, so the dialog opens scrolled to the top, not at the link.
    await waitFor(() =>
      expect(
        within(dialogElement).getByText(dialog.purpose[0]).parentElement?.parentElement
      ).toHaveFocus()
    )
    expect(userGuideLink).not.toHaveFocus()
    // The live-records warning is only for leaving training mode.
    expect(within(dialogElement).queryByText(dialog.leaveWarning)).not.toBeInTheDocument()
    // Opening the dialog doesn't switch yet.
    expect(isTrainingMode()).toBe(false)
    expect(toggle).not.toBeChecked()

    await user.click(within(dialogElement).getByRole('button', { name: dialog.access }))
    expect(isTrainingMode()).toBe(true)
    expect(toggle).toBeChecked()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('swaps to the about text from Learn more, in the same dialog, and back', async () => {
    const user = userEvent.setup()
    renderSettings()
    await user.click(screen.getByRole('switch', { name: language.sidebar.trainingEnvironment }))
    const dialogElement = await screen.findByRole('dialog', {
      name: language.trainingEnvironment.title
    })

    await user.click(within(dialogElement).getByRole('button', { name: dialog.aboutButton }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(dialogElement).getByText(/open-access resource/)).toBeInTheDocument()
    expect(within(dialogElement).queryByText(dialog.purpose[0])).not.toBeInTheDocument()
    expect(within(dialogElement).queryByText(dialog.documentationTitle)).not.toBeInTheDocument()
    expect(
      within(dialogElement).queryByRole('link', { name: dialog.userGuideButton })
    ).not.toBeInTheDocument()
    // Entering or leaving training mode stays available on the about text.
    expect(within(dialogElement).getByRole('button', { name: dialog.access })).toBeInTheDocument()

    await user.click(within(dialogElement).getByRole('button', { name: dialog.back }))
    expect(within(dialogElement).getByText(dialog.purpose[0])).toBeInTheDocument()
    expect(within(dialogElement).queryByText(/open-access resource/)).not.toBeInTheDocument()
  })

  it('leaves training mode from the dialog', async () => {
    const user = userEvent.setup()
    act(() => setTrainingMode(true))
    renderSettings()

    await user.click(screen.getByRole('switch', { name: language.sidebar.trainingEnvironment }))
    const dialogElement = await screen.findByRole('dialog', {
      name: language.trainingEnvironment.title
    })
    // Leaving swaps the sandbox purpose for a warning that the site being made will disappear.
    expect(dialogElement).toHaveAccessibleDescription(expect.stringContaining(dialog.leaveWarning))
    expect(within(dialogElement).getByText(dialog.leaveWarningTitle)).toBeInTheDocument()
    expect(within(dialogElement).queryByText(dialog.purposeTitle)).not.toBeInTheDocument()
    expect(within(dialogElement).queryByText(dialog.purpose[0])).not.toBeInTheDocument()
    expect(within(dialogElement).queryByText(dialog.documentationTitle)).not.toBeInTheDocument()
    expect(
      within(dialogElement).queryByRole('link', { name: dialog.userGuideButton })
    ).not.toBeInTheDocument()

    await user.click(within(dialogElement).getByRole('button', { name: dialog.leave }))
    expect(isTrainingMode()).toBe(false)
  })

  it('closes without changing mode', async () => {
    const user = userEvent.setup()
    renderSettings()

    await user.click(screen.getByRole('switch', { name: language.sidebar.trainingEnvironment }))
    await user.click(await screen.findByRole('button', { name: 'Close dialog' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(isTrainingMode()).toBe(false)
  })
})
