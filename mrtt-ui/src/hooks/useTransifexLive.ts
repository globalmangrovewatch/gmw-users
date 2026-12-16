'use client'

import { useCallback, useEffect, useState } from 'react'

import {
  getTransifexLive,
  onTransifexLiveReady,
  readLanguageCode,
  type TransifexLanguage
} from '@/lib/transifexLive'

type UseTransifexLive = {
  languages: TransifexLanguage[]
  /** The language on the page; undefined until Live is ready. */
  currentLanguage?: TransifexLanguage
  translateTo: (code: string) => void
}

/**
 * Transifex Live's languages, for the language pickers. Starting Live is not done here:
 * TransifexLiveInit in the root layout does it, once and after hydration.
 */
export function useTransifexLive(): UseTransifexLive {
  const [languages, setLanguages] = useState<TransifexLanguage[]>([])
  const [currentCode, setCurrentCode] = useState<string>()

  useEffect(
    () =>
      onTransifexLiveReady((live) => {
        setLanguages(live.getAllLanguages() ?? [])
        setCurrentCode(readLanguageCode(live))
        // Live may apply the detected language after it reports ready, and other pickers
        // (header, mobile) can switch it too.
        live.onTranslatePage(() => setCurrentCode(readLanguageCode(live)))
      }),
    []
  )

  const translateTo = useCallback((code: string) => {
    getTransifexLive()?.translateTo(code)
    setCurrentCode(code)
  }, [])

  return {
    languages,
    currentLanguage: languages.find((language) => language.code === currentCode),
    translateTo
  }
}
