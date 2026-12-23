import mangroveCountries from '@/data/mangrove_countries.json'
import { fallbackSpeciesByIso } from '@/data/mangroveSpeciesPerCountry'
import organizeMangroveSpeciesList, {
  countryNames,
  isoForCountry,
  speciesForCountries,
  type ApiSpecies
} from '@/library/organizeMangroveSpeciesList'

const countries = mangroveCountries.features.map(({ properties }) => properties)

describe('mangrove_countries.json', () => {
  it('gives every country offered in 1.2 its own ISO 3166-1 alpha-3 code', () => {
    expect(countries.filter(({ iso }) => !/^[A-Z]{3}$/.test(iso))).toEqual([])
    expect(new Set(countries.map(({ iso }) => iso)).size).toBe(countries.length)
  })

  it('has every fallback country among the countries offered in 1.2', () => {
    const isos = new Set(countries.map(({ iso }) => iso))
    Object.keys(fallbackSpeciesByIso).forEach((iso) => expect(isos).toContain(iso))
  })
})

describe('isoForCountry', () => {
  it('finds a 1.2 country by the name the answer stores', () => {
    expect(isoForCountry('United States of America')).toBe('USA')
    expect(isoForCountry('Viet Nam')).toBe('VNM')
  })

  it('returns undefined for a name 1.2 does not offer', () => {
    expect(isoForCountry('Atlantis')).toBeUndefined()
  })
})

describe('countryNames', () => {
  it('reads the country names from a 1.2 answer', () => {
    const answer = [{ properties: { country: 'Angola' } }, { properties: { country: 'India' } }]
    expect(countryNames(answer)).toEqual(['Angola', 'India'])
  })

  it('skips features without a country, and anything that is not a list', () => {
    expect(countryNames([{ properties: {} }, null, { properties: { country: '' } }])).toEqual([])
    expect(countryNames(undefined)).toEqual([])
    expect(countryNames('Angola')).toEqual([])
  })
})

describe('speciesForCountries', () => {
  // Location ids as the API numbers them; 1.2 names differ from the API's ("United States").
  const locationIdByIso = { USA: 1, IND: 2, MNP: 3, ABW: 4 }
  const apiSpecies: ApiSpecies[] = [
    { scientific_name: 'Rhizophora mangle', location_ids: [1] },
    { scientific_name: 'Avicennia marina ', location_ids: [2] },
    { scientific_name: 'Nypa fruticans', location_ids: [2] }
  ]
  const forCountries = (...names: string[]) =>
    speciesForCountries(names, apiSpecies, locationIdByIso).countrySpecies

  it('takes a country’s species from the API, matched by ISO code', () => {
    expect(forCountries('United States of America')).toEqual(['Rhizophora mangle'])
    expect(forCountries('India')).toEqual(['Avicennia marina', 'Nypa fruticans'])
  })

  it('uses the fallback list while the API has no species for the country', () => {
    // In the API with no species, and not in the API at all.
    expect(forCountries('Northern Mariana Islands')).toEqual(fallbackSpeciesByIso.MNP)
    expect(forCountries('Hong Kong')).toEqual(fallbackSpeciesByIso.HKG)
  })

  it('has no species for a country with none in the API or the fallback list', () => {
    expect(forCountries('Aruba')).toEqual([])
    expect(forCountries('Atlantis')).toEqual([])
  })

  it('offers every species from the API and the fallback list', () => {
    const { allSpecies } = speciesForCountries([], apiSpecies, locationIdByIso)
    expect(allSpecies).toEqual(expect.arrayContaining(['Avicennia marina', 'Acanthus ilicifolius']))
  })
})

describe('organizeMangroveSpeciesList', () => {
  const all = ['Sonneratia alba', 'Avicennia marina', 'Rhizophora mangle', 'Nypa fruticans']

  it('lists the site’s species first, sorted, then every other species, sorted', () => {
    expect(organizeMangroveSpeciesList(['Sonneratia alba', 'Nypa fruticans'], all)).toEqual([
      'Nypa fruticans',
      'Sonneratia alba',
      'Avicennia marina',
      'Rhizophora mangle'
    ])
  })

  it('lists each species once', () => {
    const result = organizeMangroveSpeciesList(
      ['Nypa fruticans', 'Nypa fruticans'],
      [...all, ...all]
    )
    expect(result).toHaveLength(all.length)
  })

  it('lists every species, sorted, when the site’s countries have none', () => {
    expect(organizeMangroveSpeciesList([], all)).toEqual([...all].sort())
  })
})
