import { env } from '@/lib/env'
import { isPlanetBasemap } from '@/lib/planet'
import { fetchPlanetMonths, PlanetError } from '@/lib/planet.server'

/** GET /api/planet/months/planet-visual → `{ months: ['2024-02', '2024-01', …] }`, newest first. */
export async function GET(_request: Request, { params }: { params: Promise<{ basemap: string }> }) {
  const { basemap } = await params
  if (!isPlanetBasemap(basemap)) return Response.json({ error: 'Unknown basemap' }, { status: 404 })

  const apiKey = env.PLANET_API_KEY
  if (!apiKey) {
    console.warn('PLANET_API_KEY is not set: Planet basemaps are off')
    return Response.json({ error: 'Planet is not configured' }, { status: 503 })
  }

  try {
    const months = await fetchPlanetMonths(basemap, apiKey)
    return Response.json({ months }, { headers: { 'Cache-Control': 'public, max-age=3600' } })
  } catch (error) {
    const status = error instanceof PlanetError ? error.status : 500
    console.error(`Planet months for ${basemap} failed with ${status}`)
    return Response.json({ error: 'Could not load Planet months' }, { status: 502 })
  }
}
