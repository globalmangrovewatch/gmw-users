import type { TransifexLive } from '@/lib/transifexLive'

afterEach(() => {
  delete window.Transifex
  document.documentElement.lang = 'en'
  vi.useRealTimers()
  vi.resetModules()
})

const fakeLive = (selected = '') =>
  ({
    init: vi.fn<() => void>(),
    detectLanguage: () => 'pt_BR',
    getAllLanguages: () => [],
    getSelectedLanguageCode: () => selected,
    translateTo: vi.fn<(code: string) => void>(),
    onTranslatePage: vi.fn<(callback: () => void) => void>()
  }) satisfies TransifexLive

describe('initTransifexLive', () => {
  it('starts Live once it loads, once only, and sets <html lang>', async () => {
    vi.useFakeTimers()
    const { initTransifexLive } = await import('@/lib/transifexLive')
    initTransifexLive()

    const live = fakeLive()
    window.Transifex = { live }
    vi.advanceTimersByTime(100)
    initTransifexLive()

    expect(live.init).toHaveBeenCalledOnce()
    expect(document.documentElement.lang).toBe('pt-BR')
  })

  it('stops waiting when cancelled', async () => {
    vi.useFakeTimers()
    const { initTransifexLive } = await import('@/lib/transifexLive')
    const stop = initTransifexLive()
    stop()

    const live = fakeLive()
    window.Transifex = { live }
    vi.advanceTimersByTime(100)

    expect(live.init).not.toHaveBeenCalled()
  })
})
