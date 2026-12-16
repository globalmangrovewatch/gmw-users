import type { RequestParameters } from 'mapbox-gl'
import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'

import { planetTileUrl, type PlanetBasemap } from '@/lib/planet'

// Layer order, bottom to top: Planet, Mapbox satellite, mangrove extent, the style's labels, then
// the drawn site area. Only one basemap shows at a time, so Planet can sit under satellite.

type PlanetLayerProps = {
  basemap: PlanetBasemap
  month: string
}

/** A Planet monthly mosaic, through this app's tile proxy. */
export function PlanetLayer({ basemap, month }: PlanetLayerProps) {
  const tiles = useMemo(
    () => [planetTileUrl(basemap, month, window.location.origin)],
    [basemap, month]
  )
  return (
    <Source id='planet' type='raster' tiles={tiles} tileSize={256} minzoom={0} maxzoom={20}>
      <Layer id='planet' type='raster' beforeId='satellite' />
    </Source>
  )
}

const EXTENT_COLOR = '#005f73'
const GMW_TILESET_OWNER = 'globalmangrovewatch'

/**
 * The extent tileset belongs to the GMW Mapbox account, not this app's. Gives a Map's
 * `transformRequest` that sends requests for GMW tilesets with the GMW token instead.
 */
export function gmwTokenTransform(gmwToken: string) {
  return (url: string): RequestParameters => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return { url }
    }
    if (
      parsed.hostname.endsWith('mapbox.com') &&
      parsed.pathname.includes(`/${GMW_TILESET_OWNER}.`)
    ) {
      parsed.searchParams.set('access_token', gmwToken)
      return { url: parsed.toString() }
    }
    return { url }
  }
}

type MangroveExtentLayerProps = {
  visible: boolean
  beforeId: string
}

/** GMW high-resolution (10m) mangrove extent, as on the GMW map. */
export function MangroveExtentLayer({ visible, beforeId }: MangroveExtentLayerProps) {
  const visibility = visible ? 'visible' : 'none'
  return (
    <Source
      id='mangrove-extent'
      type='vector'
      url={`mapbox://${GMW_TILESET_OWNER}.gmw_v4019_sen2_mng_all_zooms`}>
      <Layer
        id='mangrove-extent-fill'
        type='fill'
        source-layer='gmw_v4019_sen2_mng'
        beforeId={beforeId}
        layout={{ visibility }}
        paint={{
          'fill-color': EXTENT_COLOR,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 12, 0.3]
        }}
      />
      <Layer
        id='mangrove-extent-line'
        type='line'
        source-layer='gmw_v4019_sen2_mng'
        beforeId={beforeId}
        layout={{ visibility }}
        paint={{
          'line-color': EXTENT_COLOR,
          'line-opacity': 0.8,
          'line-width': ['interpolate', ['linear'], ['zoom'], 0, 6, 12, 2],
          'line-blur': ['interpolate', ['linear'], ['zoom'], 0, 10, 12, 0]
        }}
      />
    </Source>
  )
}
