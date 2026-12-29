import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useLoadErrorToast } from '@/hooks/useLoadErrorToast'
import organizeMangroveSpeciesList, {
  speciesForCountries
} from '@/library/organizeMangroveSpeciesList'
import { speciesQueries } from '@/queries/species'

/**
 * The mangrove species to offer for a site in the given 1.2 countries (5.3e, 6.2b): their species
 * first, then every other species. Empty while no country is selected.
 */
export function useCountrySpecies(countries: readonly string[]) {
  const enabled = countries.length > 0
  const speciesQuery = useQuery({ ...speciesQueries.all(), enabled })
  const locationsQuery = useQuery({ ...speciesQueries.countryLocationIds(), enabled })
  useLoadErrorToast(speciesQuery.error, locationsQuery.error)

  const species = useMemo(() => {
    if (!enabled || !speciesQuery.data || !locationsQuery.data) return []
    const { countrySpecies, allSpecies } = speciesForCountries(
      countries,
      speciesQuery.data,
      locationsQuery.data
    )
    return organizeMangroveSpeciesList(countrySpecies, allSpecies)
  }, [enabled, countries, speciesQuery.data, locationsQuery.data])

  return {
    species,
    isLoading: speciesQuery.isLoading || locationsQuery.isLoading,
    isError: speciesQuery.isError || locationsQuery.isError
  }
}
