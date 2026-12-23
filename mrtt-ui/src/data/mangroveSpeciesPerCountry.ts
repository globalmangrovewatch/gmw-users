// TEMPORARY (GMW-1247): species for the countries in question 1.2 that the GMW API has no species
// for yet. Mangrove species come from the API (`GET /species`); these lists are only used when the
// API returns none for a country. They come from the 2022 list the MRTT used to ship. Delete this
// file once the client has added these countries to the API.
//
// Keyed by ISO 3166-1 alpha-3 code, as in `mangrove_countries.json`.
export const fallbackSpeciesByIso: Readonly<Record<string, readonly string[]>> = {
  // Saint Barthélemy
  BLM: ['Avicennia germinans', 'Conocarpus erectus', 'Laguncularia racemosa', 'Rhizophora mangle'],
  // Christmas Island
  CXR: [
    'Bruguiera gymnorhiza',
    'Bruguiera sexangula',
    'Cynometra iripa',
    'Heritiera littoralis',
    'Pemphis acidula'
  ],
  // Hong Kong
  HKG: ['Acanthus ilicifolius'],
  // British Indian Ocean Territory
  IOT: ['Lumnitzera racemosa', 'Pemphis acidula'],
  // Macao
  MAC: ['Acanthus ilicifolius'],
  // Northern Mariana Islands
  MNP: [
    'Avicennia marina',
    'Bruguiera gymnorhiza',
    'Heritiera littoralis',
    'Lumnitzera littorea',
    'Nypa fruticans',
    'Pemphis acidula',
    'Rhizophora apiculata',
    'Rhizophora stylosa',
    'Xylocarpus granatum'
  ],
  // Montserrat
  MSR: [
    'Acrostichum aureum',
    'Acrostichum danaeifolium',
    'Avicennia germinans',
    'Avicennia schaueriana',
    'Conocarpus erectus',
    'Laguncularia racemosa',
    'Rhizophora mangle'
  ],
  // Niue
  NIU: ['Acrostichum speciosum', 'Excoecaria agallocha'],
  // Nauru
  NRU: [
    'Bruguiera gymnorhiza',
    'Lumnitzera littorea',
    'Rhizophora apiculata',
    'Rhizophora stylosa'
  ],
  // Sint Maarten
  SXM: [
    'Acrostichum danaeifolium',
    'Avicennia germinans',
    'Conocarpus erectus',
    'Laguncularia racemosa',
    'Rhizophora mangle'
  ]
}
