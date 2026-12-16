import { env } from '@/lib/env'
import { fetchPlanetTile, isPlanetTilePath } from '@/lib/planet.server'

/** GET /api/planet/tiles/<mosaic>_<yyyy-mm>_mosaic/gmap/<z>/<x>/<y>: one Planet tile. */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  if (!isPlanetTilePath(path)) return new Response(null, { status: 404 })

  const apiKey = env.PLANET_API_KEY
  if (!apiKey) return new Response(null, { status: 503 })

  const tile = await fetchPlanetTile(path, apiKey)
  // Only the image goes back: Planet's error bodies are not passed on.
  if (!tile.ok) return new Response(null, { status: tile.status === 404 ? 404 : 502 })

  return new Response(tile.body, {
    headers: {
      'Content-Type': tile.headers.get('Content-Type') ?? 'image/png',
      // A month's mosaic does not change once published.
      'Cache-Control': 'public, max-age=86400, s-maxage=2592000, immutable'
    }
  })
}
