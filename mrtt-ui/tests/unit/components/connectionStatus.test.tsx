import { onlineManager, QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

import ConnectionStatus from '@/components/ConnectionStatus'
import { countSaves, SAVE_SECTION_MUTATION_KEY, useSyncStatus } from '@/lib/offline/syncStatus'

const setNetwork = (online: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  onlineManager.setOnline(online)
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

// A save whose request finishes when the test says so.
function controlledSave() {
  let finish: (ok: boolean) => void = () => {}
  const mutationFn = () =>
    new Promise<void>((resolve, reject) => {
      finish = (ok) => (ok ? resolve() : reject(new Error('Refused')))
    })
  return { mutationFn, finish: (ok: boolean) => finish(ok) }
}

const renderWithSave = (mutationFn: () => Promise<void>) => {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  // Every status the hook rendered, in order.
  const seen: string[] = []
  const hook = renderHook(
    () => {
      const status = useSyncStatus()
      if (seen.at(-1) !== status.state) seen.push(status.state)
      return {
        status,
        save: useMutation({ mutationKey: [SAVE_SECTION_MUTATION_KEY, '1', 'costs'], mutationFn })
      }
    },
    { wrapper }
  )
  return { ...hook, seen, client }
}

describe('countSaves', () => {
  it('counts waiting, syncing and failed saves', () => {
    expect(
      countSaves([
        { status: 'pending', isPaused: true },
        { status: 'pending', isPaused: true },
        { status: 'pending', isPaused: false },
        { status: 'error', isPaused: false },
        { status: 'success', isPaused: false },
        { status: 'idle', isPaused: false }
      ])
    ).toEqual({ waiting: 2, syncing: 1, failed: 1 })
  })
})

describe('useSyncStatus', () => {
  afterEach(() => {
    setNetwork(true)
    vi.restoreAllMocks()
  })

  it('shows nothing for a save sent straight away while online', async () => {
    const { mutationFn, finish } = controlledSave()
    const { result, seen, client } = renderWithSave(mutationFn)

    await act(async () => result.current.save.mutate())
    await waitFor(() => expect(client.isMutating()).toBe(1))
    await act(async () => finish(true))
    await waitFor(() => expect(client.isMutating()).toBe(0))

    expect(seen).toEqual(['idle'])
  })

  it('goes from waiting to syncing to synced for a save made offline', async () => {
    const { mutationFn, finish } = controlledSave()
    const { result } = renderWithSave(mutationFn)

    act(() => setNetwork(false))
    await act(async () => result.current.save.mutate())
    await waitFor(() => expect(result.current.status).toEqual({ state: 'waiting', count: 1 }))

    await act(async () => setNetwork(true))
    await waitFor(() => expect(result.current.status).toEqual({ state: 'syncing' }))

    await act(async () => finish(true))
    await waitFor(() => expect(result.current.status).toEqual({ state: 'synced' }))
  })

  it('reports a save that failed to sync', async () => {
    const { mutationFn, finish } = controlledSave()
    const { result } = renderWithSave(mutationFn)

    act(() => setNetwork(false))
    await act(async () => result.current.save.mutate())
    await act(async () => setNetwork(true))
    await act(async () => finish(false))

    await waitFor(() => expect(result.current.status).toEqual({ state: 'failed', count: 1 }))
  })
})

describe('ConnectionStatus', () => {
  const renderStatus = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ConnectionStatus />
      </QueryClientProvider>
    )

  afterEach(() => {
    setNetwork(true)
    vi.restoreAllMocks()
  })

  it('is empty while online with nothing to sync', () => {
    renderStatus()

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('says when the device is offline, and when it is back', () => {
    renderStatus()

    act(() => setNetwork(false))
    expect(screen.getByRole('status')).toHaveTextContent('You’re offline.')

    act(() => setNetwork(true))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('counts the changes waiting to sync', async () => {
    const client = new QueryClient()
    const Save = () => {
      const save = useMutation({
        mutationKey: [SAVE_SECTION_MUTATION_KEY, '1', 'costs'],
        mutationFn: async () => {}
      })
      return <button onClick={() => save.mutate()}>save</button>
    }
    render(
      <QueryClientProvider client={client}>
        <ConnectionStatus />
        <Save />
      </QueryClientProvider>
    )

    act(() => setNetwork(false))
    fireEvent.click(screen.getByText('save'))
    fireEvent.click(screen.getByText('save'))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'You’re offline. 2 changes waiting to sync.'
      )
    )
  })
})
