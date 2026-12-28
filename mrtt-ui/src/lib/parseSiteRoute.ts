// Pure, so the service worker (src/sw.ts) can use it too. Components use `useSiteRoute`.

// The site and monitoring form a `/sites/...` URL points at.
export type SiteRoute = { siteId?: string; monitoringFormId?: string }

// Site and monitoring form ids are numbers in the API. They end up in API paths, so a segment is
// an id only when it is all digits: anything else (`new`, `..%2Fusers`, `%252e%252e`, `42%3F`) is
// refused, including the new-site page `/sites/new`.
const ID = /^\d+$/

const toId = (segment: string | undefined) => (segment && ID.test(segment) ? segment : undefined)

/**
 * Reads the ids from a site URL:
 * `/sites/<siteId>/overview`, `/sites/<siteId>/edit`, `/sites/<siteId>/form/<section>` and
 * `/sites/<siteId>/form/<monitoring section>/<monitoringFormId>`.
 */
export function parseSiteRoute(pathname: string): SiteRoute {
  const [root, siteSegment, page, , monitoringSegment] = pathname.split('/').filter(Boolean)
  const siteId = toId(siteSegment)

  if (root !== 'sites' || !siteId) return {}

  const route: SiteRoute = { siteId }
  const monitoringFormId = page === 'form' ? toId(monitoringSegment) : undefined
  if (monitoringFormId) route.monitoringFormId = monitoringFormId
  return route
}
