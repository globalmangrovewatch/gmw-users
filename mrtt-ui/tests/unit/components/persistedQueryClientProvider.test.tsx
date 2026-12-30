import { QueryClient, useIsRestoring } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import PersistedQueryClientProvider from '@/components/PersistedQueryClientProvider'
import {
  restoreQueries,
  setClearedElsewhereHandler,
  setEnvironmentSource,
  setQueriesDroppedElsewhereHandler,
  subscribeToQueries
} from '@/lib/offline/queryPersistence'

vi.mock('@/lib/offline/queryPersistence', () => ({
  restoreQueries: vi.fn<typeof restoreQueries>(async () => {}),
  subscribeToQueries: vi.fn<typeof subscribeToQueries>(() => () => {}),
  setEnvironmentSource: vi.fn<typeof setEnvironmentSource>(),
  setClearedElsewhereHandler: vi.fn<typeof setClearedElsewhereHandler>(),
  setQueriesDroppedElsewhereHandler: vi.fn<typeof setQueriesDroppedElsewhereHandler>()
}))

const Restoring = () => <span>{useIsRestoring() ? 'restoring' : 'ready'}</span>

const renderProvider = (client = new QueryClient()) =>
  render(
    <PersistedQueryClientProvider client={client}>
      <Restoring />
    </PersistedQueryClientProvider>
  )

describe('PersistedQueryClientProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('restores the API data and saves on the device when starting offline, then keeps them up to date', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const client = new QueryClient()
    renderProvider(client)

    expect(screen.getByText('restoring')).toBeInTheDocument()
    expect(await screen.findByText('ready')).toBeInTheDocument()
    expect(restoreQueries).toHaveBeenCalledWith(client, { includeQueries: true })
    expect(subscribeToQueries).toHaveBeenCalledWith(client)
  })

  it('restores only the saves when starting online, where data comes from the API, and sends them', async () => {
    const client = new QueryClient()
    const resume = vi.spyOn(client, 'resumePausedMutations')
    renderProvider(client)

    expect(await screen.findByText('ready')).toBeInTheDocument()
    expect(restoreQueries).toHaveBeenCalledWith(client, { includeQueries: false })
    expect(subscribeToQueries).toHaveBeenCalled()
    expect(resume).toHaveBeenCalled()
  })

  it('tells restored saves how to send themselves', async () => {
    const client = new QueryClient()
    renderProvider(client)
    await screen.findByText('ready')

    expect(client.getMutationDefaults(['save-registration-section']).mutationFn).toEqual(
      expect.any(Function)
    )
  })

  it('stores data under the current environment and drops it when another tab clears it', async () => {
    const client = new QueryClient()
    client.setQueryData(['sites'], [])
    renderProvider(client)
    await screen.findByText('ready')

    expect(vi.mocked(setEnvironmentSource).mock.calls[0]?.[0]()).toBe('live')
    vi.mocked(setClearedElsewhereHandler).mock.calls[0]?.[0]()
    expect(client.getQueryData(['sites'])).toBeUndefined()
  })
  it('drops the API data but keeps the saves when another tab’s token is refused', async () => {
    const client = new QueryClient()
    client.setQueryData(['sites'], [])
    const save = client
      .getMutationCache()
      .build(client, { mutationKey: ['save-registration-section'] })
    renderProvider(client)
    await screen.findByText('ready')

    vi.mocked(setQueriesDroppedElsewhereHandler).mock.calls[0]?.[0]()

    expect(client.getQueryData(['sites'])).toBeUndefined()
    expect(client.getMutationCache().getAll()).toEqual([save])
  })
})
