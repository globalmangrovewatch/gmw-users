import { parseSiteRoute } from '@/lib/parseSiteRoute'

// Runs in the service worker (src/sw.ts). Kept free of worker globals so it can be unit tested.

/** Where the page kept for "any site" is stored in the page cache. */
export const TEMPLATE_PREFIX = '/__page-template'

/**
 * Site pages render the same document whatever the site: the forms read the site from the URL
 * (see `useSiteRoute`). So the page kept for one site can open any other site offline.
 * Returns the cache path shared by every site, or null for pages that are not per site.
 */
export function pageTemplateFor(pathname: string): string | null {
  const { siteId, monitoringFormId } = parseSiteRoute(pathname)
  if (!siteId) return null

  const segments = pathname.split('/').filter(Boolean)
  segments[1] = ':site'
  if (monitoringFormId) segments[4] = ':form'
  return `/${segments.slice(0, monitoringFormId ? 5 : 4).join('/')}`
}

export const MONITORING_SECTIONS = [
  'ecological-status-and-outcomes',
  'management-status-and-effectiveness',
  'socioeconomic-and-governance-status'
]

/**
 * Every page under `/sites/<siteId>/`, as its template (kept in step with the routes by a test).
 * Their documents are the same for every site and user, so they are loaded when the service
 * worker installs: each section opens offline even if it was never opened online.
 */
export const SITE_PAGE_TEMPLATES = [
  '/sites/:site/overview',
  '/sites/:site/edit',
  ...[
    'project-details',
    'site-background',
    'restoration-aims',
    'causes-of-decline',
    'pre-restoration-assessment',
    'site-interventions',
    'costs'
  ].map((section) => `/sites/:site/form/${section}`),
  ...MONITORING_SECTIONS.flatMap((section) => [
    `/sites/:site/form/${section}`,
    `/sites/:site/form/${section}/:form`
  ])
]

// Any valid id loads the same document.
const PLACEHOLDER_ID = '0'

type WarmOptions = {
  cache: Pick<Cache, 'put'>
  fetch: (request: Request) => Promise<Response>
  origin: string
}

/**
 * Loads and keeps the document of every site page template. A page that fails is skipped: it is
 * kept later, the first time it loads online.
 */
export async function warmPageTemplates({ cache, fetch, origin }: WarmOptions) {
  await Promise.all(
    SITE_PAGE_TEMPLATES.map(async (template) => {
      const path = template.replace(':site', PLACEHOLDER_ID).replace(':form', PLACEHOLDER_ID)
      try {
        const response = await fetch(new Request(`${origin}${path}`, { credentials: 'omit' }))
        if (isHtml(response)) await cache.put(`${TEMPLATE_PREFIX}${template}`, response)
      } catch {
        // Offline or unreachable: nothing to keep.
      }
    })
  )
}

const isHtml = (response: Response) =>
  response.ok && Boolean(response.headers.get('Content-Type')?.includes('text/html'))

const FILE_PATH = /\.[a-z0-9]+$/i
const NOT_A_PAGE = /^\/(_next|api|serwist)\//

/** Whether the request loads one of the app's pages (not an asset, API call or RSC fetch). */
export function isPageRequest(request: Request, url: URL, origin: string) {
  return (
    request.method === 'GET' &&
    url.origin === origin &&
    !NOT_A_PAGE.test(url.pathname) &&
    !FILE_PATH.test(url.pathname) &&
    !url.searchParams.has('_rsc') &&
    !request.headers.has('RSC')
  )
}

/**
 * Requests the service worker must never cache: API responses belong to whoever is signed in,
 * and its caches are shared by every user of the device and survive logout. That covers other
 * origins (the MRTT API, the GMW session), the app's own API routes and anything sent with a token.
 */
export function isNeverCachedRequest(request: Request, url: URL, origin: string) {
  return (
    url.origin !== origin ||
    url.pathname.startsWith('/api/') ||
    request.headers.has('Authorization')
  )
}

type PageCache = Pick<Cache, 'match' | 'put'>

type HandlePageOptions = {
  cache: PageCache
  fetch: (request: Request) => Promise<Response>
  /** The precached offline page. */
  fallback: () => Promise<Response | undefined>
}

/**
 * Network first. Each page that loads is kept for its URL and, for site pages, for every site.
 * Offline: the page kept for this URL, else the one kept for another site, else the offline page.
 */
export async function handlePageRequest(
  request: Request,
  { cache, fetch, fallback }: HandlePageOptions
): Promise<Response> {
  const { pathname } = new URL(request.url)
  const template = pageTemplateFor(pathname)
  const templateKey = template && `${TEMPLATE_PREFIX}${template}`

  let response: Response
  try {
    response = await fetch(request)
  } catch {
    const kept =
      (await cache.match(pathname)) ?? (templateKey ? await cache.match(templateKey) : undefined)
    return kept ?? (await fallback()) ?? Response.error()
  }

  if (isHtml(response)) {
    await cache.put(pathname, response.clone())
    if (templateKey) await cache.put(templateKey, response.clone())
  }
  return response
}
