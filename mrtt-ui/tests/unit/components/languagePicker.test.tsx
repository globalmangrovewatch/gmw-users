import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import LanguagePicker from '@/components/language-selector'
import type { TransifexLive } from '@/lib/transifexLive'

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'pt_BR', name: 'Português (Brasil)' }
]

/** A stand-in for Transifex Live that remembers the language and calls its listeners. */
function fakeLive(): TransifexLive {
  let selected = ''
  const listeners: (() => void)[] = []
  return {
    init: vi.fn<() => void>(),
    detectLanguage: () => 'en',
    getAllLanguages: () => LANGUAGES,
    getSelectedLanguageCode: () => selected,
    translateTo: vi.fn<(code: string) => void>((code) => {
      selected = code
      listeners.forEach((listener) => listener())
    }),
    onTranslatePage: (listener) => {
      listeners.push(listener)
    }
  }
}

afterEach(() => {
  delete window.Transifex
  vi.useRealTimers()
})

describe('LanguagePicker', () => {
  it('waits for Transifex Live, then shows its languages', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<LanguagePicker />)
    expect(screen.queryByRole('combobox', { name: 'Language' })).not.toBeInTheDocument()

    window.Transifex = { live: fakeLive() }
    await act(() => vi.advanceTimersByTimeAsync(100))

    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent('English')
  })

  it('translates the page into the picked language', async () => {
    const live = fakeLive()
    window.Transifex = { live }
    const user = userEvent.setup()
    render(<LanguagePicker />)

    await user.click(await screen.findByRole('combobox', { name: 'Language' }))
    await user.click(await screen.findByRole('option', { name: 'Español' }))

    expect(live.translateTo).toHaveBeenCalledWith('es')
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent('Español')
  })

  it('follows a language switched elsewhere', async () => {
    const live = fakeLive()
    window.Transifex = { live }
    render(<LanguagePicker />)
    await screen.findByRole('combobox', { name: 'Language' })

    act(() => live.translateTo('pt_BR'))

    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent(
      'Português (Brasil)'
    )
  })
})
