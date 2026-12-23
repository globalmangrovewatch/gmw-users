import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api'
import type { ApiSpecies } from '@/library/organizeMangroveSpeciesList'

type Location = { id: number; iso: string; location_type: string }

// Species and locations are reference data: fetched once per session (the cache is cleared when
// training mode changes, see `setTrainingMode`).
const referenceData = { staleTime: Infinity, gcTime: Infinity } as const

export const speciesKeys = {
  all: ['species'] as const,
  countryLocationIds: ['locations', 'country-ids'] as const
}

export const speciesQueries = {
  all: () =>
    queryOptions({
      queryKey: speciesKeys.all,
      queryFn: async ({ signal }) =>
        (await api.get<{ data: ApiSpecies[] }>('/species', { signal })).data,
      ...referenceData
    }),
  // `/species` links species to locations by id, so each country's id is looked up by ISO code.
  // TODO: drop this call once `/species` returns the ISO codes itself: `/locations` returns every
  // location, protected areas included (~1.6 MB).
  countryLocationIds: () =>
    queryOptions({
      queryKey: speciesKeys.countryLocationIds,
      queryFn: async ({ signal }) => {
        const { data } = await api.get<{ data: Location[] }>('/locations', { signal })
        return Object.fromEntries(
          data
            .filter((location) => location.location_type === 'country')
            .map((location) => [location.iso, location.id])
        ) as Record<string, number>
      },
      ...referenceData
    })
}
