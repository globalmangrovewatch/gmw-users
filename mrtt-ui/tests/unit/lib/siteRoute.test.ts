import { parseSiteRoute } from '@/lib/siteRoute'

describe('parseSiteRoute', () => {
  it.each([
    ['/sites/42/form/costs', { siteId: '42' }],
    ['/sites/42/form/ecological-status-and-outcomes', { siteId: '42' }],
    ['/sites/42/form/ecological-status-and-outcomes/7', { siteId: '42', monitoringFormId: '7' }],
    [
      '/sites/42/form/management-status-and-effectiveness/7/8',
      { siteId: '42', monitoringFormId: '7' }
    ],
    ['/sites/42/overview', { siteId: '42' }],
    ['/sites/42/edit', { siteId: '42' }],
    ['/sites/42/', { siteId: '42' }]
  ])('reads the ids from %s', (pathname, expected) => {
    expect(parseSiteRoute(pathname)).toEqual(expected)
  })

  it.each(['/sites', '/sites/new', '/', '/organizations/4/edit', '/landscapes/3/edit', ''])(
    'has no site in %s',
    (pathname) => {
      expect(parseSiteRoute(pathname)).toEqual({})
    }
  )

  // Ids end up in API paths, so anything but an id is refused instead of reaching the API.
  it.each([
    ['/sites/..%2Fusers/overview', {}],
    ['/sites/42%2F..%2F7/overview', {}],
    ['/sites/42/form/ecological-status-and-outcomes/..%2F..%2Fusers', { siteId: '42' }],
    ['/sites/%E0%A4%A/overview', {}],
    ['/sites/%252e%252e/overview', {}],
    ['/sites/42%3F/overview', {}],
    ['/sites/42%23/overview', {}],
    ['/sites/.%09./overview', {}],
    ['/sites/a%20b/overview', {}],
    ['/sites/42/form/ecological-status-and-outcomes/7%3Fx', { siteId: '42' }]
  ])('refuses ids that are not ids in %s', (pathname, expected) => {
    expect(parseSiteRoute(pathname)).toEqual(expected)
  })
})
