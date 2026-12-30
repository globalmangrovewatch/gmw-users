import { useCallback, useState } from 'react'

import { toast } from '@/components/ui/toast'
import language from '@/language'

export type DeviceLocation = { longitude: number; latitude: number }

// High accuracy asks for GPS, which finds the device without a connection on phones and tablets.
const POSITION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 20_000,
  maximumAge: 60_000
}

const locationErrors = language.projectAreaMap.locationErrors

const errorMessage = (error: GeolocationPositionError) => {
  if (error.code === error.PERMISSION_DENIED) return locationErrors.denied
  if (error.code === error.TIMEOUT) return locationErrors.timeout
  return locationErrors.unavailable
}

/**
 * The device position, found when `locate` is called. A failure shows a toast saying why, so the
 * button never fails silently.
 */
export function useDeviceLocation() {
  const [location, setLocation] = useState<DeviceLocation>()
  const [isLocating, setIsLocating] = useState(false)

  const locate = useCallback((onFound?: (location: DeviceLocation) => void) => {
    if (!('geolocation' in navigator)) {
      toast.error(locationErrors.unsupported)
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const found = { longitude: coords.longitude, latitude: coords.latitude }
        setLocation(found)
        setIsLocating(false)
        onFound?.(found)
      },
      (error) => {
        setIsLocating(false)
        toast.error(errorMessage(error))
      },
      POSITION_OPTIONS
    )
  }, [])

  return { location, isLocating, locate }
}
