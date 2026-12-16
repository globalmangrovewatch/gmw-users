import { PLANET_MONTH, planetBasemaps, type PlanetBasemap } from '@/lib/planet'

// Server only: these build URLs that carry the Planet API key. Never return Planet's own
// responses to the browser as they are; its mosaic list links to tiles with the key in them.

const PLANET_API = 'https://api.planet.com/basemaps/v1'
const PLANET_TILES = 'https://tiles.planet.com/basemaps/v1/planet-tiles'
// A series holds one mosaic a month since 2020; this is enough pages for decades of them.
const MAX_PAGES = 20

const mosaicPrefixes = Object.values(planetBasemaps)
  .map(({ mosaicPrefix }) => mosaicPrefix)
  .join('|')

/** `<mosaic>_<yyyy-mm>_mosaic/gmap/<z>/<x>/<y>`, for the series this app shows and nothing else. */
const TILE_PATH = new RegExp(
  `^(${mosaicPrefixes})_\\d{4}-(0[1-9]|1[0-2])_mosaic/gmap/\\d{1,2}/\\d{1,7}/\\d{1,7}$`
)

export const isPlanetTilePath = (path: string) => TILE_PATH.test(path)

export class PlanetError extends Error {
  constructor(readonly status: number) {
    super(`Planet responded with ${status}`)
  }
}

type MosaicsPage = {
  mosaics?: { first_acquired?: string }[]
  _links?: { _next?: string }
}

/** The months a series has mosaics for, newest first: `['2024-02', '2024-01', …]`. */
export async function fetchPlanetMonths(basemap: PlanetBasemap, apiKey: string) {
  const months = new Set<string>()
  let url: string | undefined =
    `${PLANET_API}/series/${planetBasemaps[basemap].seriesId}/mosaics?api_key=${encodeURIComponent(apiKey)}`

  for (let page = 0; url && page < MAX_PAGES; page++) {
    const response: Response = await fetch(url, { next: { revalidate: 60 * 60 } })
    if (!response.ok) throw new PlanetError(response.status)
    const body = (await response.json()) as MosaicsPage
    for (const { first_acquired } of body.mosaics ?? []) {
      const month = first_acquired?.slice(0, 7)
      if (month && PLANET_MONTH.test(month)) months.add(month)
    }
    // Only follow links back to Planet's API.
    const next = body._links?._next
    url = next?.startsWith(`${PLANET_API}/`) ? next : undefined
  }

  return [...months].sort().reverse()
}

/** One tile from Planet; `path` must pass `isPlanetTilePath`. */
export function fetchPlanetTile(path: string, apiKey: string) {
  return fetch(`${PLANET_TILES}/${path}?api_key=${encodeURIComponent(apiKey)}`, {
    cache: 'no-store'
  })
}
