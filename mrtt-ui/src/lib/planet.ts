// Planet monthly basemaps (tropics). The browser never talks to Planet: tiles and the list of
// months go through this app's /api/planet routes, which add the API key on the server.

export const planetBasemaps = {
  'planet-visual': {
    seriesId: '45d01564-c099-42d8-b8f2-a0851accf3e7',
    mosaicPrefix: 'planet_medres_visual'
  },
  'planet-analytic': {
    seriesId: 'be1f8e5e-6a29-4d27-8542-1fdb664fd78e',
    mosaicPrefix: 'planet_medres_normalized_analytic'
  }
} as const

export type PlanetBasemap = keyof typeof planetBasemaps

export const isPlanetBasemap = (value: string): value is PlanetBasemap => value in planetBasemaps

/** A mosaic month, as Planet names it: `2024-01`. */
export const PLANET_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** The proxied tile URL template for one basemap and month. */
export const planetTileUrl = (basemap: PlanetBasemap, month: string, origin: string) =>
  `${origin}/api/planet/tiles/${planetBasemaps[basemap].mosaicPrefix}_${month}_mosaic/gmap/{z}/{x}/{y}`

const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
})

/** `2024-01` → `January 2024`. */
export const formatPlanetMonth = (month: string) =>
  monthFormat.format(new Date(`${month}-01T00:00:00Z`))
