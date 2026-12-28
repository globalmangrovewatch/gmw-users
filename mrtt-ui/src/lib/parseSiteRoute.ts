// Pure, so the service worker (src/sw.ts) can use it too. Components use `useSiteRoute`.

// The site and monitoring form a `/sites/...` URL points at.
export type SiteRoute = { siteId?: string; monitoringFormId?: string }

// Ids end up in API paths, so only the exact id formats are accepted. Anything else (`new`,
// `..%2Fusers`, `%252e%252e`, `42%3F`) is refused, including the new-site page `/sites/new`.
// Site ids are numbers in the API.
const SITE_ID = /^\d+$/
// Monitoring form ids too, or `local-<uuid>` for a form created offline and not saved yet (GMW-1259).
const MONITORING_FORM_ID =
  /^(\d+|local-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

const match = (format: RegExp, segment: string | undefined) =>
  segment && format.test(segment) ? segment : undefined

/**
 * Reads the ids from a site URL:
 * `/sites/<siteId>/overview`, `/sites/<siteId>/edit`, `/sites/<siteId>/form/<section>` and
 * `/sites/<siteId>/form/<monitoring section>/<monitoringFormId>`.
 */
export function parseSiteRoute(pathname: string): SiteRoute {
  const [root, siteSegment, page, , monitoringSegment] = pathname.split('/').filter(Boolean)
  const siteId = match(SITE_ID, siteSegment)

  if (root !== 'sites' || !siteId) return {}

  const route: SiteRoute = { siteId }
  const monitoringFormId =
    page === 'form' ? match(MONITORING_FORM_ID, monitoringSegment) : undefined
  if (monitoringFormId) route.monitoringFormId = monitoringFormId
  return route
}
