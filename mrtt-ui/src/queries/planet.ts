import { queryOptions } from '@tanstack/react-query'

import type { PlanetBasemap } from '@/lib/planet'

export const planetQueries = {
  /** Whether the server has a Planet key; false when it cannot be asked. */
  availability: () =>
    queryOptions({
      queryKey: ['planet', 'availability'],
      queryFn: async () => {
        const response = await fetch('/api/planet')
        if (!response.ok) return false
        const { available } = (await response.json()) as { available: boolean }
        return available
      },
      staleTime: Infinity
    }),
  /** Months with a mosaic for a Planet basemap, newest first. */
  months: (basemap: PlanetBasemap) =>
    queryOptions({
      queryKey: ['planet', 'months', basemap],
      queryFn: async () => {
        const response = await fetch(`/api/planet/months/${basemap}`)
        if (!response.ok) throw new Error(`Planet months failed with ${response.status}`)
        const { months } = (await response.json()) as { months: string[] }
        return months
      },
      staleTime: 60 * 60 * 1000
    })
}
