// Pure, so the service worker (src/sw.ts) can use it too. Components use `useSiteRoute`.

// The site and monitoring form a `/sites/...` URL points at.
export type SiteRoute = { siteId?: string; monitoringFormId?: string }

// `/sites/new` is the new-site page, not a site.
const NOT_A_SITE = new Set(['new'])

/**
 * Reads the ids from a site URL:
 * `/sites/<siteId>/overview`, `/sites/<siteId>/edit`, `/sites/<siteId>/form/<section>` and
 * `/sites/<siteId>/form/<monitoring section>/<monitoringFormId>`.
 */
export function parseSiteRoute(pathname: string): SiteRoute {
  const [root, siteSegment, page, , monitoringSegment] = pathname
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent)

  if (root !== 'sites' || !siteSegment || NOT_A_SITE.has(siteSegment)) return {}

  const route: SiteRoute = { siteId: siteSegment }
  if (page === 'form' && monitoringSegment) route.monitoringFormId = monitoringSegment
  return route
}
