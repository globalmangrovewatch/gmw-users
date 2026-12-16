import { env } from '@/lib/env'

/** GET /api/planet → `{ available: true }` when the server has a Planet key, so the map only offers Planet then. */
export function GET() {
  return Response.json(
    { available: !!env.PLANET_API_KEY },
    { headers: { 'Cache-Control': 'private, max-age=300' } }
  )
}
