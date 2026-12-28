import { QueryClient, useIsRestoring } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import PersistedQueryClientProvider from '@/components/PersistedQueryClientProvider'
import { restoreQueries, subscribeToQueries } from '@/lib/offline/queryPersistence'

vi.mock('@/lib/offline/queryPersistence', () => ({
  restoreQueries: vi.fn<typeof restoreQueries>(async () => {}),
  subscribeToQueries: vi.fn<typeof subscribeToQueries>(() => () => {})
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

  it('restores the data on the device when starting offline, then keeps it up to date', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const client = new QueryClient()
    renderProvider(client)

    expect(screen.getByText('restoring')).toBeInTheDocument()
    expect(await screen.findByText('ready')).toBeInTheDocument()
    expect(restoreQueries).toHaveBeenCalledWith(client)
    expect(subscribeToQueries).toHaveBeenCalledWith(client)
  })

  it('does not restore it when starting online, where data comes from the API', async () => {
    renderProvider()

    expect(await screen.findByText('ready')).toBeInTheDocument()
    expect(restoreQueries).not.toHaveBeenCalled()
    expect(subscribeToQueries).toHaveBeenCalled()
  })
})
