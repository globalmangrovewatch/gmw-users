'use client'

import { useSerwist } from '@serwist/next/react'
import { onlineManager, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { toast } from '@/components/ui/toast'

const subscribeOnline = (onChange: () => void) => onlineManager.subscribe(onChange)
const isOnline = () => onlineManager.isOnline()

type Props = {
  /** Reloads the page once the new version controls it. Swappable in tests. */
  reload?: () => void
}

/**
 * When a new version of the app is deployed, its service worker waits instead of taking over
 * (`skipWaiting: false` in src/sw.ts). This offers a reload, but only while online and with no
 * save still being sent, so it never interrupts work. The app never reloads on its own.
 */
export default function AppUpdatePrompt({ reload = () => window.location.reload() }: Props) {
  const { serwist } = useSerwist()
  const [isWaiting, setIsWaiting] = useState(false)
  const online = useSyncExternalStore(subscribeOnline, isOnline, () => true)
  const savesInFlight = useIsMutating()

  useEffect(() => {
    if (!serwist) return
    const onWaiting = () => setIsWaiting(true)
    serwist.addEventListener('waiting', onWaiting)
    return () => serwist.removeEventListener('waiting', onWaiting)
  }, [serwist])

  const canOffer = isWaiting && online && savesInFlight === 0

  useEffect(() => {
    if (!serwist || !canOffer) return
    const id = toast('New version available', {
      duration: Infinity,
      action: {
        label: 'Reload',
        onClick: () => {
          serwist.addEventListener('controlling', reload)
          serwist.messageSkipWaiting()
        }
      }
    })
    return () => {
      toast.dismiss(id)
    }
  }, [serwist, canOffer, reload])

  return null
}
