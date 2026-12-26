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
    ['/sites/42/', { siteId: '42' }],
    ['/sites/a%20b/overview', { siteId: 'a b' }]
  ])('reads the ids from %s', (pathname, expected) => {
    expect(parseSiteRoute(pathname)).toEqual(expected)
  })

  it.each(['/sites', '/sites/new', '/', '/organizations/4/edit', '/landscapes/3/edit', ''])(
    'has no site in %s',
    (pathname) => {
      expect(parseSiteRoute(pathname)).toEqual({})
    }
  )
})
