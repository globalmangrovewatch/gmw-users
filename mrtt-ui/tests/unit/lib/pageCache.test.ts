// @vitest-environment node
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import {
  handlePageRequest,
  isNeverCachedRequest,
  isPageRequest,
  pageTemplateFor,
  SITE_PAGE_TEMPLATES,
  warmPageTemplates
} from '@/lib/offline/pageCache'

const ORIGIN = 'https://mrtt.test'

const page = (body: string, init: ResponseInit = {}) =>
  new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' }, ...init })

// The subset of the Cache API the handler uses, keyed by URL.
function fakeCache() {
  const entries = new Map<string, Response>()
  const key = (request: RequestInfo | URL) =>
    new URL(request instanceof Request ? request.url : String(request), ORIGIN).href
  return {
    entries,
    async match(request: RequestInfo | URL) {
      return entries.get(key(request))?.clone()
    },
    async put(request: RequestInfo | URL, response: Response) {
      entries.set(key(request), response)
    }
  }
}

const request = (path: string, init?: RequestInit) => new Request(`${ORIGIN}${path}`, init)

describe('pageTemplateFor', () => {
  it.each([
    ['/sites/42/form/costs', '/sites/:site/form/costs'],
    [
      '/sites/42/form/ecological-status-and-outcomes',
      '/sites/:site/form/ecological-status-and-outcomes'
    ],
    [
      '/sites/42/form/ecological-status-and-outcomes/7',
      '/sites/:site/form/ecological-status-and-outcomes/:form'
    ],
    ['/sites/42/overview', '/sites/:site/overview']
  ])('groups %s with every site', (pathname, template) => {
    expect(pageTemplateFor(pathname)).toBe(template)
  })

  it.each(['/sites', '/sites/new', '/organizations/4/edit', '/'])(
    'has no template for %s',
    (pathname) => {
      expect(pageTemplateFor(pathname)).toBeNull()
    }
  )
})

describe('isPageRequest', () => {
  it.each([
    ['a page', request('/sites/42/form/costs')],
    ['a navigation', request('/sites')]
  ])('handles %s', (_, req) => {
    expect(isPageRequest(req, new URL(req.url), ORIGIN)).toBe(true)
  })

  it.each([
    ['a build asset', request('/_next/static/chunks/main.js')],
    ['an API route', request('/api/planet')],
    ['a file', request('/favicon.ico')],
    ['an RSC fetch', request('/sites/42/overview?_rsc=abc')],
    ['an RSC header fetch', request('/sites/42/overview', { headers: { RSC: '1' } })],
    ['a POST', request('/sites', { method: 'POST' })],
    ['another origin', new Request('https://api.test/sites/42')]
  ])('leaves %s alone', (_, req) => {
    expect(isPageRequest(req, new URL(req.url), ORIGIN)).toBe(false)
  })
})

describe('isNeverCachedRequest', () => {
  // API responses belong to whoever is signed in; the service worker cache is shared by every
  // user of the device and survives logout.
  it.each([
    [
      'an MRTT API call',
      new Request('https://api.test/sites/42', { headers: { Authorization: 'Bearer t' } })
    ],
    ['another origin', new Request('https://gmw.test/api/auth/session')],
    ['an app API route', request('/api/planet/months/basemap')],
    ['a request with a token', request('/sites', { headers: { Authorization: 'Bearer t' } })]
  ])('bypasses the cache for %s', (_, req) => {
    expect(isNeverCachedRequest(req, new URL(req.url), ORIGIN)).toBe(true)
  })

  it.each([
    ['a build asset', request('/_next/static/chunks/main.js')],
    ['a page', request('/sites/42/overview')]
  ])('may cache %s', (_, req) => {
    expect(isNeverCachedRequest(req, new URL(req.url), ORIGIN)).toBe(false)
  })
})

describe('handlePageRequest', () => {
  const offline = () => Promise.reject(new TypeError('Failed to fetch'))
  const offlinePage = () => Promise.resolve(page('offline page'))

  it('returns the network page and keeps it for this URL and for every site', async () => {
    const cache = fakeCache()
    const response = await handlePageRequest(request('/sites/42/form/costs'), {
      cache,
      fetch: () => Promise.resolve(page('costs of site 42')),
      fallback: offlinePage
    })

    expect(await response.text()).toBe('costs of site 42')
    expect(await (await cache.match('/sites/42/form/costs'))?.text()).toBe('costs of site 42')
    expect(await (await cache.match(`/__page-template/sites/:site/form/costs`))?.text()).toBe(
      'costs of site 42'
    )
  })

  it('offline, returns the page kept for this URL', async () => {
    const cache = fakeCache()
    await cache.put('/sites/42/form/costs', page('costs of site 42'))
    await cache.put('/__page-template/sites/:site/form/costs', page('costs of site 9'))

    const response = await handlePageRequest(request('/sites/42/form/costs'), {
      cache,
      fetch: offline,
      fallback: offlinePage
    })

    expect(await response.text()).toBe('costs of site 42')
  })

  it('offline, serves a site never opened with the page kept for another site', async () => {
    const cache = fakeCache()
    await cache.put('/__page-template/sites/:site/form/costs', page('costs of site 9'))

    const response = await handlePageRequest(request('/sites/42/form/costs'), {
      cache,
      fetch: offline,
      fallback: offlinePage
    })

    expect(await response.text()).toBe('costs of site 9')
  })

  it('offline, shows the offline page when nothing was kept', async () => {
    const response = await handlePageRequest(request('/organizations/4/edit'), {
      cache: fakeCache(),
      fetch: offline,
      fallback: offlinePage
    })

    expect(await response.text()).toBe('offline page')
  })

  it('does not keep error pages', async () => {
    const cache = fakeCache()
    const response = await handlePageRequest(request('/sites/42/form/costs'), {
      cache,
      fetch: () => Promise.resolve(page('server error', { status: 500 })),
      fallback: offlinePage
    })

    expect(response.status).toBe(500)
    expect(cache.entries.size).toBe(0)
  })

  it('keeps pages without a template only for their URL', async () => {
    const cache = fakeCache()
    await handlePageRequest(request('/sites'), {
      cache,
      fetch: () => Promise.resolve(page('sites list')),
      fallback: offlinePage
    })

    expect([...cache.entries.keys()]).toEqual([`${ORIGIN}/sites`])
  })
})

describe('SITE_PAGE_TEMPLATES', () => {
  // Every page under /sites/[siteId], as a template: a page missing here would not open offline
  // until it has been visited online.
  function templatesOnDisk() {
    const root = join(process.cwd(), 'src/app/(protected)/sites/[siteId]')
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
          ? walk(join(dir, entry.name))
          : entry.name === 'page.tsx'
            ? [relative(root, dir).split(sep).join('/')]
            : []
      )
    return walk(root).flatMap((path) => {
      const base = `/sites/:site/${path.replace('/[[...monitoringFormId]]', '')}`
      return path.endsWith('[[...monitoringFormId]]') ? [base, `${base}/:form`] : [base]
    })
  }

  it('lists every site page', () => {
    expect([...SITE_PAGE_TEMPLATES].sort()).toEqual(templatesOnDisk().sort())
  })

  it.each([...SITE_PAGE_TEMPLATES])('%s is its own template', (template) => {
    expect(pageTemplateFor(template.replace(':site', '0').replace(':form', '0'))).toBe(template)
  })
})

describe('warmPageTemplates', () => {
  it('keeps the page of every site page template, loaded for a placeholder site', async () => {
    const cache = fakeCache()
    const fetched: string[] = []
    await warmPageTemplates({
      cache,
      fetch: (req) => {
        fetched.push(new URL(req.url).pathname)
        return Promise.resolve(page(`page for ${new URL(req.url).pathname}`))
      },
      origin: ORIGIN
    })

    expect(fetched).toContain('/sites/0/form/project-details')
    expect(fetched).toContain('/sites/0/form/ecological-status-and-outcomes/0')
    expect(
      await (await cache.match('/__page-template/sites/:site/form/project-details'))?.text()
    ).toBe('page for /sites/0/form/project-details')
    expect(cache.entries.size).toBe(SITE_PAGE_TEMPLATES.length)
  })

  it('skips pages that fail, keeping the rest', async () => {
    const cache = fakeCache()
    await warmPageTemplates({
      cache,
      fetch: (req) =>
        new URL(req.url).pathname.endsWith('/costs')
          ? Promise.reject(new TypeError('Failed to fetch'))
          : new URL(req.url).pathname.endsWith('/overview')
            ? Promise.resolve(page('server error', { status: 500 }))
            : Promise.resolve(page('ok')),
      origin: ORIGIN
    })

    expect(await cache.match('/__page-template/sites/:site/form/costs')).toBeUndefined()
    expect(await cache.match('/__page-template/sites/:site/overview')).toBeUndefined()
    expect(cache.entries.size).toBe(SITE_PAGE_TEMPLATES.length - 2)
  })
})
