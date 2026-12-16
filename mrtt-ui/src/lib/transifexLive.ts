/**
 * Typed access to Transifex Live (`window.Transifex.live`), loaded by the `cdn.transifex.com/live.js`
 * script in the root layout.
 *
 * Live translates by rewriting the DOM outside React. The script is set up with `manual_init: true`
 * and started from here once React has hydrated; started earlier, it rewrites the server HTML while
 * React is hydrating it and every translated text becomes a hydration mismatch.
 *
 * @see https://help.transifex.com/en/articles/6370718-javascript-api
 */

export type TransifexLanguage = { code: string; name: string }

export type TransifexLive = {
  init: () => void
  detectLanguage: () => string
  getAllLanguages: () => TransifexLanguage[] | undefined
  getSelectedLanguageCode: () => string
  translateTo: (code: string) => void
  /** Fires after Live applies a language. Read the getters again: its payload is unreliable. */
  onTranslatePage: (callback: () => void) => void
}

declare global {
  interface Window {
    Transifex?: { live?: TransifexLive }
  }
}

/** The script loads asynchronously, so Live may not be there yet. */
export function getTransifexLive(): TransifexLive | undefined {
  if (typeof window === 'undefined') return undefined
  return window.Transifex?.live
}

const POLL_INTERVAL_MS = 50
const POLL_TIMEOUT_MS = 15_000

/**
 * Run `attempt` now and keep retrying until it returns true or the time runs out (script blocked,
 * offline…). Live has no load event to listen to. Returns a function that stops the retries.
 */
function pollUntil(attempt: () => boolean): () => void {
  if (typeof window === 'undefined' || attempt()) return () => undefined

  let elapsed = 0
  const intervalId = window.setInterval(() => {
    elapsed += POLL_INTERVAL_MS
    if (attempt() || elapsed >= POLL_TIMEOUT_MS) window.clearInterval(intervalId)
  }, POLL_INTERVAL_MS)

  return () => window.clearInterval(intervalId)
}

/** The selected language is an empty string until Live commits one, so fall back to the detected one. */
export function readLanguageCode(live: TransifexLive): string {
  return live.getSelectedLanguageCode() || live.detectLanguage()
}

/**
 * Live never updates `<html lang>`, which stays at the server's `en`. Screen readers pick their voice
 * from it, so keep it in step. Transifex codes look like `pt_BR`; `lang` wants `pt-BR`.
 */
function syncDocumentLanguage(code: string) {
  if (code) document.documentElement.lang = code.replace(/_/g, '-')
}

let isInitialized = false

/** Start Live once per page load; later calls do nothing. Returns a function that stops waiting for it. */
export function initTransifexLive(): () => void {
  return pollUntil(() => {
    const live = getTransifexLive()
    if (!live) return false
    if (!isInitialized) {
      isInitialized = true
      // Subscribed before init() so the language Live picks itself (detectlang) is caught too.
      live.onTranslatePage(() => syncDocumentLanguage(readLanguageCode(live)))
      live.init()
      // onTranslatePage does not fire when the detected language is the page's own.
      syncDocumentLanguage(readLanguageCode(live))
    }
    return true
  })
}

/** Run `callback` once Live has loaded and knows its languages. Returns a function that stops waiting. */
export function onTransifexLiveReady(callback: (live: TransifexLive) => void): () => void {
  return pollUntil(() => {
    const live = getTransifexLive()
    if (!live?.getAllLanguages()?.length) return false
    callback(live)
    return true
  })
}
