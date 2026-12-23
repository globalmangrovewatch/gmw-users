import mangroveCountries from '@/data/mangrove_countries.json'
import { fallbackSpeciesByIso } from '@/data/mangroveSpeciesPerCountry'

/** A species as `GET /species` returns it: the ids of the locations (countries) it occurs in. */
export type ApiSpecies = { scientific_name: string; location_ids: number[] }

// Answers to 1.2 store the country's name, so the ISO code is looked up from the same list 1.2
// offers. Names differ between that list and the API (e.g. "Mexico" and "México"); codes don't.
const isoByCountry = new Map(
  mangroveCountries.features.map(({ properties }) => [properties.country, properties.iso])
)

export const isoForCountry = (country: string) => isoByCountry.get(country)

/** The country names in a 1.2 answer (a list of country features). */
export const countryNames = (countries: unknown): string[] =>
  Array.isArray(countries)
    ? countries.flatMap((feature: { properties?: { country?: unknown } } | null) => {
        const country = feature?.properties?.country
        return typeof country === 'string' && country ? [country] : []
      })
    : []

/**
 * The species of the given 1.2 countries, and every species on offer. A country's species come
 * from the API; while the API has none for it, from the temporary fallback list.
 */
export function speciesForCountries(
  countries: readonly string[],
  apiSpecies: readonly ApiSpecies[],
  locationIdByIso: Readonly<Record<string, number>>
) {
  const fromApi = (iso: string) => {
    const locationId = locationIdByIso[iso]
    if (locationId === undefined) return []
    return apiSpecies
      .filter((species) => species.location_ids.includes(locationId))
      .map((species) => species.scientific_name.trim())
  }

  const countrySpecies = countries.flatMap((country) => {
    const iso = isoForCountry(country)
    if (!iso) return []
    const species = fromApi(iso)
    return species.length ? species : (fallbackSpeciesByIso[iso] ?? [])
  })

  const allSpecies = [
    ...apiSpecies.map((species) => species.scientific_name.trim()),
    ...Object.values(fallbackSpeciesByIso).flat()
  ]

  return { countrySpecies, allSpecies }
}

/**
 * The species list for 5.3e and 6.2b: the site's countries' species first, then every other
 * species. Each part sorted, with no duplicates.
 */
const organizeMangroveSpeciesList = (
  countrySpecies: readonly string[],
  allSpecies: readonly string[]
): string[] => {
  const first = [...new Set(countrySpecies)].sort()
  const inFirst = new Set(first)
  const rest = [...new Set(allSpecies)].filter((species) => !inFirst.has(species)).sort()
  return [...first, ...rest]
}

export default organizeMangroveSpeciesList
