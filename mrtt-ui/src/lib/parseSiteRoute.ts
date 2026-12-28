// Pure, so the service worker (src/sw.ts) can use it too. Components use `useSiteRoute`.

// The site and monitoring form a `/sites/...` URL points at.
export type SiteRoute = { siteId?: string; monitoringFormId?: string }

// `/sites/new` is the new-site page, not a site.
const NOT_A_SITE = new Set(['new'])

/**
 * A URL segment as an id, or undefined when it is not one. Ids end up in API paths, so a segment
 * that decodes to a path (`..%2Fusers`), a dot segment or malformed escapes is refused.
 */
function toId(segment: string | undefined): string | undefined {
  if (!segment) return undefined
  try {
    const id = decodeURIComponent(segment)
    return /[/\\]/.test(id) || id === '.' || id === '..' ? undefined : id
  } catch {
    return undefined
  }
}

/**
 * Reads the ids from a site URL:
 * `/sites/<siteId>/overview`, `/sites/<siteId>/edit`, `/sites/<siteId>/form/<section>` and
 * `/sites/<siteId>/form/<monitoring section>/<monitoringFormId>`.
 */
export function parseSiteRoute(pathname: string): SiteRoute {
  const [root, siteSegment, page, , monitoringSegment] = pathname.split('/').filter(Boolean)
  const siteId = toId(siteSegment)

  if (root !== 'sites' || !siteId || NOT_A_SITE.has(siteId)) return {}

  const route: SiteRoute = { siteId }
  const monitoringFormId = page === 'form' ? toId(monitoringSegment) : undefined
  if (monitoringFormId) route.monitoringFormId = monitoringFormId
  return route
}
