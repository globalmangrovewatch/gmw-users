'use client'

import { useEffect } from 'react'

import { initTransifexLive } from '@/lib/transifexLive'

/** Starts Transifex Live once React has hydrated the page. Renders nothing. */
export default function TransifexLiveInit() {
  useEffect(() => initTransifexLive(), [])
  return null
}
