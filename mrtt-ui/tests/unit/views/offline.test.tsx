import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

import { answersKeyFor, OfflineSectionGuard, OnlineOnly } from '@/components/OfflineGuards'
import { siteKeys } from '@/queries/sites'
import SiteQuestionsOverview from '@/views/SiteQuestionsOverview/SiteQuestionsOverview'
import Sites from '@/views/Sites'

let pathname = '/'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn<(href: string) => void>() }),
  usePathname: () => pathname
}))

const site = {
  id: 7,
  site_name: 'Mangrove bay',
  landscape_id: 3,
  landscape_name: 'North coast',
  training: false
}

const renderWithCache = (view: ReactNode, fill: (client: QueryClient) => void = () => {}) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  fill(queryClient)
  return render(<QueryClientProvider client={queryClient}>{view}</QueryClientProvider>)
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  pathname = '/'
  vi.stubGlobal('fetch', fetchMock)
  onlineManager.setOnline(false)
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('answersKeyFor', () => {
  it.each([
    ['/sites/7/form/project-details', undefined, siteKeys.registration('7')],
    ['/sites/7/form/costs', undefined, siteKeys.registration('7')],
    ['/sites/7/form/ecological-status-and-outcomes/3', '3', siteKeys.monitor('7', '3')],
    ['/sites/7/form/ecological-status-and-outcomes', undefined, null],
    [
      '/sites/7/form/management-status-and-effectiveness/local-0b6f1a52-5c5e-4a8e-9a0e-2f6f4f3c9d10',
      'local-0b6f1a52-5c5e-4a8e-9a0e-2f6f4f3c9d10',
      null
    ]
  ])('%s needs %j', (path, monitoringFormId, key) => {
    expect(answersKeyFor(path, '7', monitoringFormId)).toEqual(key)
  })
})

describe('OfflineSectionGuard', () => {
  const section = <OfflineSectionGuard>section form</OfflineSectionGuard>

  it('shows a message instead of a blank form for answers not on the device', () => {
    pathname = '/sites/7/form/project-details'
    renderWithCache(section)

    expect(
      screen.getByText('Open this site once while online to edit it offline.')
    ).toBeInTheDocument()
    expect(screen.queryByText('section form')).not.toBeInTheDocument()
  })

  it('shows the form when its answers are on the device', () => {
    pathname = '/sites/7/form/project-details'
    renderWithCache(section, (client) => client.setQueryData(siteKeys.registration('7'), []))

    expect(screen.getByText('section form')).toBeInTheDocument()
  })

  it('always shows a new monitoring form, which starts empty', () => {
    pathname = '/sites/7/form/ecological-status-and-outcomes'
    renderWithCache(section)

    expect(screen.getByText('section form')).toBeInTheDocument()
  })

  it('shows a saved monitoring form only when it is on the device', () => {
    pathname = '/sites/7/form/ecological-status-and-outcomes/3'
    renderWithCache(section)

    expect(screen.queryByText('section form')).not.toBeInTheDocument()
  })

  it('shows the form online', () => {
    onlineManager.setOnline(true)
    pathname = '/sites/7/form/project-details'
    renderWithCache(section)

    expect(screen.getByText('section form')).toBeInTheDocument()
  })
})

describe('OnlineOnly', () => {
  it('says the page is unavailable offline', () => {
    renderWithCache(<OnlineOnly>organizations</OnlineOnly>)

    expect(screen.getByText('Unavailable offline')).toBeInTheDocument()
    expect(screen.queryByText('organizations')).not.toBeInTheDocument()
  })

  it('shows the page online', () => {
    onlineManager.setOnline(true)
    renderWithCache(<OnlineOnly>organizations</OnlineOnly>)

    expect(screen.getByText('organizations')).toBeInTheDocument()
  })
})

describe('Sites offline', () => {
  it('lists the sites on the device and disables creating a site', async () => {
    renderWithCache(<Sites />, (client) => client.setQueryData(siteKeys.all, [site]))

    expect(await screen.findByText('Mangrove bay')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /new site/i })).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks to open the sites list online when it is not on the device', async () => {
    renderWithCache(<Sites />)

    expect(
      await screen.findByText('Open the sites list once while online to use it offline.')
    ).toBeInTheDocument()
  })
})

describe('Site overview offline', () => {
  beforeEach(() => {
    pathname = '/sites/7/overview'
  })

  it('shows a site never opened from the sites list, so a monitoring form can be added', async () => {
    renderWithCache(<SiteQuestionsOverview />, (client) =>
      client.setQueryData(siteKeys.all, [site])
    )

    expect(await screen.findByText('Mangrove bay - 7')).toBeInTheDocument()
    expect(screen.getByText('North coast')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Monitoring forms saved earlier are not on this device. You can still add a new one.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add monitoring/i })).toBeInTheDocument()
    // Deleting needs the API.
    expect(screen.queryByRole('button', { name: /delete site/i })).not.toBeInTheDocument()
  })

  it('asks to open a site that is not in the sites list on the device', async () => {
    renderWithCache(<SiteQuestionsOverview />)

    expect(
      await screen.findByText('Open this site once while online to edit it offline.')
    ).toBeInTheDocument()
  })
})
