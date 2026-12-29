import {
  isMapContentRequest,
  isMapDescriptionRequest,
  MAP_CACHE_MAX_AGE_SECONDS,
  mapCacheKey
} from '@/lib/offline/mapCache'

const get = (url: string) => [new Request(url), new URL(url)] as const

const STYLE = 'https://api.mapbox.com/styles/v1/mapbox/light-v11?sdk=js-3.37.1&access_token=pk.a'
const SPRITE_INDEX =
  'https://api.mapbox.com/styles/v1/mapbox/light-v11/sprite@2x.json?access_token=pk.a'
const SPRITE_IMAGE =
  'https://api.mapbox.com/styles/v1/mapbox/light-v11/sprite@2x.png?access_token=pk.a'
const GLYPHS =
  'https://api.mapbox.com/fonts/v1/mapbox/DIN%20Pro%20Regular/0-255.pbf?access_token=pk.a'
const TILEJSON = 'https://api.mapbox.com/v4/mapbox.satellite.json?secure&access_token=pk.a'
const SATELLITE_TILE =
  'https://api.mapbox.com/v4/mapbox.satellite/14/8186/7643@2x.webp?sku=101abc&access_token=pk.a'
const VECTOR_TILE =
  'https://api.mapbox.com/v4/mapbox.mapbox-streets-v8,mapbox.mapbox-terrain-v2/14/8186/7643.vector.pbf?sku=101abc&access_token=pk.a'

describe('isMapContentRequest', () => {
  it.each([STYLE, SPRITE_INDEX, SPRITE_IMAGE, GLYPHS, TILEJSON, SATELLITE_TILE, VECTOR_TILE])(
    'keeps map content: %s',
    (url) => {
      expect(isMapContentRequest(...get(url))).toBe(true)
    }
  )

  it.each([
    // Mapbox counts map loads with these: they must always reach Mapbox.
    'https://api.mapbox.com/map-sessions/v1?sku=101abc&access_token=pk.a',
    'https://events.mapbox.com/events/v2?access_token=pk.a',
    // Not map content, or not Mapbox.
    'https://api.mapbox.com/geocoding/v5/mapbox.places/lisbon.json?access_token=pk.a',
    'https://tile.openstreetmap.org/1/1/1.png',
    'http://api.mapbox.com/v4/mapbox.satellite/1/1/1.webp',
    'https://mrtt.example.org/api/planet/tiles/1/1/1'
  ])('never keeps %s', (url) => {
    expect(isMapContentRequest(...get(url))).toBe(false)
  })

  it('never keeps a request that is not a GET', () => {
    const request = new Request(SATELLITE_TILE, { method: 'POST' })
    expect(isMapContentRequest(request, new URL(SATELLITE_TILE))).toBe(false)
  })
})

describe('isMapDescriptionRequest', () => {
  it.each([STYLE, SPRITE_INDEX, TILEJSON])('refreshes %s from the network first', (url) => {
    expect(isMapDescriptionRequest(new URL(url))).toBe(true)
  })

  it.each([SPRITE_IMAGE, GLYPHS, SATELLITE_TILE, VECTOR_TILE])(
    'serves %s from the cache first',
    (url) => {
      expect(isMapDescriptionRequest(new URL(url))).toBe(false)
    }
  )
})

describe('mapCacheKey', () => {
  it('drops the access token and the billing token, and keeps the rest', () => {
    expect(mapCacheKey(SATELLITE_TILE)).toBe(
      'https://api.mapbox.com/v4/mapbox.satellite/14/8186/7643@2x.webp'
    )
    expect(mapCacheKey(STYLE)).toBe(
      'https://api.mapbox.com/styles/v1/mapbox/light-v11?sdk=js-3.37.1'
    )
  })

  it('finds a tile kept in another session, with another token', () => {
    const nextSession = SATELLITE_TILE.replace('sku=101abc', 'sku=101xyz').replace('pk.a', 'pk.b')
    expect(mapCacheKey(nextSession)).toBe(mapCacheKey(SATELLITE_TILE))
  })

  it('keeps different tiles apart', () => {
    expect(mapCacheKey(SATELLITE_TILE.replace('/14/', '/15/'))).not.toBe(
      mapCacheKey(SATELLITE_TILE)
    )
  })
})

it('keeps map content for 30 days at most (Mapbox Product Terms §2.8.1)', () => {
  expect(MAP_CACHE_MAX_AGE_SECONDS).toBe(30 * 24 * 60 * 60)
})
