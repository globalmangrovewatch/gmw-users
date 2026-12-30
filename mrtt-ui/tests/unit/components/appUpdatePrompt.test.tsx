import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'

import AppUpdatePrompt from '@/components/AppUpdatePrompt'

type Listener = () => void

const { serwist, toast } = vi.hoisted(() => ({
  // Stands in for @serwist/window's Serwist: the app only listens to it and asks it to activate.
  serwist: {
    listeners: new Map<string, Set<Listener>>(),
    addEventListener(type: string, listener: Listener) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set())
      this.listeners.get(type)?.add(listener)
    },
    removeEventListener(type: string, listener: Listener) {
      this.listeners.get(type)?.delete(listener)
    },
    emit(type: string) {
      this.listeners.get(type)?.forEach((listener) => listener())
    },
    messageSkipWaiting: vi.fn<() => void>()
  },
  toast: Object.assign(vi.fn<(message: string, options?: unknown) => string>(), {
    dismiss: vi.fn<(id?: string) => void>()
  })
}))

vi.mock('@serwist/next/react', () => ({ useSerwist: () => ({ serwist }) }))
vi.mock('@/components/ui/toast', () => ({ toast }))

const reload = vi.fn<() => void>()

type ToastOptions = { action: { label: string; onClick: () => void } }
const lastToastOptions = () => toast.mock.lastCall?.[1] as ToastOptions

const renderPrompt = (queryClient = new QueryClient()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <AppUpdatePrompt reload={reload} />
    </QueryClientProvider>
  )

describe('AppUpdatePrompt', () => {
  afterEach(() => {
    serwist.listeners.clear()
    serwist.messageSkipWaiting.mockReset()
    toast.mockReset()
    toast.dismiss.mockReset()
    reload.mockReset()
    act(() => onlineManager.setOnline(true))
  })

  it('offers a reload when a new version is waiting, and reloads only once it is accepted', () => {
    renderPrompt()
    act(() => serwist.emit('waiting'))

    expect(toast).toHaveBeenCalledWith('New version available', expect.anything())
    expect(serwist.messageSkipWaiting).not.toHaveBeenCalled()

    act(() => lastToastOptions().action.onClick())
    expect(serwist.messageSkipWaiting).toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()

    act(() => serwist.emit('controlling'))
    expect(reload).toHaveBeenCalled()
  })

  it('waits until the app is back online before offering it', () => {
    act(() => onlineManager.setOnline(false))
    renderPrompt()
    act(() => serwist.emit('waiting'))

    expect(toast).not.toHaveBeenCalled()

    act(() => onlineManager.setOnline(true))
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('waits while saves are still being sent', async () => {
    const queryClient = new QueryClient()
    let finishSave: () => void = () => {}
    const sending = new Promise<void>((resolve) => (finishSave = resolve))
    renderPrompt(queryClient)

    const save = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => sending })
      .execute(undefined)
    act(() => serwist.emit('waiting'))
    expect(toast).not.toHaveBeenCalled()

    await act(async () => {
      finishSave()
      await save
    })
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
  })
})
