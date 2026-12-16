// @vitest-environment node
import { GET as getAvailability } from '@/app/api/planet/route'
import { GET as getMonths } from '@/app/api/planet/months/[basemap]/route'
import { GET as getTile } from '@/app/api/planet/tiles/[...path]/route'
import { env } from '@/lib/env'
import { formatPlanetMonth, planetTileUrl } from '@/lib/planet'
import { fetchPlanetMonths, isPlanetTilePath } from '@/lib/planet.server'

const API_KEY = 'planet-secret-key'

vi.mock('@/lib/env', () => ({ env: { PLANET_API_KEY: 'planet-secret-key' } }))
const setApiKey = (value: string | undefined) => {
  ;(env as { PLANET_API_KEY?: string }).PLANET_API_KEY = value
}

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

const monthsRequest = (basemap: string) =>
  getMonths(new Request(`http://app.test/api/planet/months/${basemap}`), {
    params: Promise.resolve({ basemap })
  })
const tileRequest = (path: string) =>
  getTile(new Request(`http://app.test/api/planet/tiles/${path}`), {
    params: Promise.resolve({ path: path.split('/') })
  })

const VISUAL_TILE = 'planet_medres_visual_2024-01_mosaic/gmap/3/4/5'

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  setApiKey(API_KEY)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('planet helpers', () => {
  it('builds proxied tile URLs and month labels', () => {
    expect(planetTileUrl('planet-analytic', '2024-01', 'https://mrtt.test')).toBe(
      'https://mrtt.test/api/planet/tiles/planet_medres_normalized_analytic_2024-01_mosaic/gmap/{z}/{x}/{y}'
    )
    expect(formatPlanetMonth('2024-01')).toBe('January 2024')
  })

  it('accepts only tiles of the two series', () => {
    expect(isPlanetTilePath(VISUAL_TILE)).toBe(true)
    expect(isPlanetTilePath('planet_medres_normalized_analytic_2023-12_mosaic/gmap/0/0/0')).toBe(
      true
    )
    expect(isPlanetTilePath('other_mosaic_2024-01_mosaic/gmap/3/4/5')).toBe(false)
    expect(isPlanetTilePath('planet_medres_visual_2024-13_mosaic/gmap/3/4/5')).toBe(false)
    expect(isPlanetTilePath(`${VISUAL_TILE}/../../x`)).toBe(false)
  })
})

describe('fetchPlanetMonths', () => {
  it('follows Planet pages and returns unique months, newest first', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          mosaics: [
            { first_acquired: '2024-01-01T00:00:00.000Z' },
            { first_acquired: '2024-01-15T00:00:00.000Z' }
          ],
          _links: { _next: 'https://api.planet.com/basemaps/v1/series/x/mosaics?page=2' }
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          mosaics: [{ first_acquired: '2024-03-01T00:00:00.000Z' }],
          // Never followed: not Planet's API.
          _links: { _next: 'https://elsewhere.test/steal' }
        })
      )

    expect(await fetchPlanetMonths('planet-visual', API_KEY)).toEqual(['2024-03', '2024-01'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://api.planet.com/basemaps/v1/series/45d01564-c099-42d8-b8f2-a0851accf3e7/mosaics?api_key=${API_KEY}`
    )
  })
})

describe('GET /api/planet', () => {
  it('says whether Planet is available, without the key', async () => {
    const response = getAvailability()
    const text = await response.text()
    expect(JSON.parse(text)).toEqual({ available: true })
    expect(text).not.toContain(API_KEY)

    setApiKey(undefined)
    expect(await getAvailability().json()).toEqual({ available: false })
  })
})

describe('GET /api/planet/months/[basemap]', () => {
  it('returns only the months, without Planet links or the key', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        mosaics: [
          {
            first_acquired: '2024-02-01T00:00:00.000Z',
            _links: { tiles: `https://tiles.planet.com/x/{z}/{x}/{y}.png?api_key=${API_KEY}` }
          }
        ]
      })
    )

    const response = await monthsRequest('planet-visual')
    const text = await response.text()
    expect(response.status).toBe(200)
    expect(JSON.parse(text)).toEqual({ months: ['2024-02'] })
    expect(text).not.toContain(API_KEY)
  })

  it('rejects unknown basemaps and reports a missing key', async () => {
    expect((await monthsRequest('satellite')).status).toBe(404)
    setApiKey(undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect((await monthsRequest('planet-visual')).status).toBe(503)
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('PLANET_API_KEY'))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hides Planet errors behind a 502', async () => {
    fetchMock.mockResolvedValueOnce(new Response(`bad key ${API_KEY}`, { status: 401 }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const response = await monthsRequest('planet-analytic')
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain(API_KEY)
  })
})

describe('GET /api/planet/tiles/[...path]', () => {
  it('streams the tile with the key added on the server', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('png-bytes', { headers: { 'Content-Type': 'image/png' } })
    )

    const response = await tileRequest(VISUAL_TILE)
    expect(fetchMock).toHaveBeenCalledWith(
      `https://tiles.planet.com/basemaps/v1/planet-tiles/${VISUAL_TILE}?api_key=${API_KEY}`,
      expect.anything()
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(response.headers.get('Cache-Control')).toContain('max-age')
    expect(await response.text()).toBe('png-bytes')
  })

  it('refuses other paths without calling Planet', async () => {
    expect((await tileRequest('basemaps/v1/mosaics')).status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not pass Planet error bodies on', async () => {
    fetchMock.mockResolvedValueOnce(new Response(`denied ${API_KEY}`, { status: 403 }))

    const response = await tileRequest(VISUAL_TILE)
    expect(response.status).toBe(502)
    expect(await response.text()).toBe('')
  })
})
