import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { FormProvider, useForm } from 'react-hook-form'

import language from '@/language'
import { setTrainingMode } from '@/lib/trainingMode'
import LandscapeForm from '@/views/LandscapeForm'
import Landscapes from '@/views/Landscapes'
import ManageOrganizationUsers from '@/views/ManageOrganizationUsers'
import NewOrganizationUser from '@/views/NewOrganizationUser'
import OrganizationForm from '@/views/OrganizationForm'
import Organizations from '@/views/Organizations'
import SiteForm from '@/views/SiteForm'
import SiteQuestionsOverview from '@/views/SiteQuestionsOverview/SiteQuestionsOverview'
import Sites from '@/views/Sites'

const { router, saveBlob } = vi.hoisted(() => ({
  router: {
    push: vi.fn<(href: string) => void>(),
    back: vi.fn<() => void>()
  },
  saveBlob: vi.fn<(blob: Blob, name: string) => void>()
}))
let params: Record<string, string> = {}

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => params,
  usePathname: () => (params.siteId ? `/sites/${params.siteId}/overview` : '/')
}))
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ currentUser: { email: 'Me@Example.org' } })
}))
vi.mock('@/lib/download', () => ({ saveBlob }))

type Call = { method: string; path: string; body: unknown }
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
// GET responses by API path (query string included).
let responses: Record<string, unknown> = {}
const calls = (method: string) =>
  fetchMock.mock.calls
    .map(([url, init]): Call => ({
      method: init?.method ?? 'GET',
      path: new URL(url).pathname + new URL(url).search,
      // Multipart bodies (file uploads) are kept as FormData.
      body:
        init?.body instanceof FormData
          ? init.body
          : init?.body
            ? JSON.parse(String(init.body))
            : undefined
    }))
    .filter((call) => call.method === method)

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// /organizations is paginated: `{ data, meta }`.
const organizationsPage = (data: unknown[], page = 1, total = data.length) => ({
  data,
  meta: { page, per_page: 100, total }
})

const renderView = (view: ReactNode) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // SiteForm clears the registration form it lives in once a site is created.
  function RegistrationForm({ children }: { children: ReactNode }) {
    return <FormProvider {...useForm()}>{children}</FormProvider>
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <RegistrationForm>{view}</RegistrationForm>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  params = {}
  responses = {}
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname, search } = new URL(url)
    const method = init?.method ?? 'GET'
    if (pathname.startsWith('/report/')) return new Response('report')
    if (method !== 'GET') return jsonResponse(responses[`${method} ${pathname}`] ?? {})
    return jsonResponse(responses[pathname + search] ?? responses[pathname] ?? [])
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const openMenuAndPick = async (user: ReturnType<typeof userEvent.setup>, button: string) => {
  await user.click(screen.getByRole('button', { name: button }))
  await user.click(await screen.findByRole('menuitem', { name: language.pages.sites.publicData }))
}

describe('Sites', () => {
  it('lists never-updated sites first, then the most recently updated, and downloads public data', async () => {
    const user = userEvent.setup()
    responses['/sites'] = [
      { id: 1, site_name: 'Older', section_last_updated: '2026-01-01' },
      { id: 2, site_name: 'Newer', section_last_updated: '2026-06-01' },
      { id: 3, site_name: 'Blank', section_last_updated: null }
    ]
    renderView(<Sites />)

    const cards = await screen.findAllByRole('link', { name: /Older|Newer|Blank/ })
    expect(cards.map((card) => card.getAttribute('href'))).toEqual([
      '/sites/3/overview',
      '/sites/2/overview',
      '/sites/1/overview'
    ])

    await openMenuAndPick(user, language.pages.sites.downloadSites)
    await waitFor(() => expect(saveBlob).toHaveBeenCalled())
    expect(calls('GET').map(({ path }) => path)).toContain(
      '/report/answers_as_xlsx?public_only=true'
    )
  })

  it('says there are no sites when the list is empty', async () => {
    renderView(<Sites />)
    expect(await screen.findByText(language.pages.sites.noSites)).toBeInTheDocument()
  })

  it('says there are no training sites when training mode has none', async () => {
    setTrainingMode(true)
    try {
      // Real sites from the training API are filtered out in training mode.
      responses['/sites'] = [{ id: 1, site_name: 'Real', training: false }]
      renderView(<Sites />)
      expect(await screen.findByText(language.pages.sites.noTrainingSites)).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Real/ })).not.toBeInTheDocument()
    } finally {
      setTrainingMode(false)
    }
  })
})

describe('Organizations', () => {
  it('lists the organizations of every page', async () => {
    responses['/organizations?page=1&per_page=100'] = organizationsPage(
      [{ id: 4, organization_name: 'First page org', role: 'org-admin' }],
      1,
      2
    )
    responses['/organizations?page=2&per_page=100'] = organizationsPage(
      [{ id: 5, organization_name: 'Second page org', role: 'org-user' }],
      2,
      2
    )
    renderView(<Organizations />)

    expect(await screen.findByText('Second page org')).toBeInTheDocument()
    expect(screen.getByText('First page org')).toBeInTheDocument()
    expect(calls('GET').filter(({ path }) => path.startsWith('/organizations?'))).toHaveLength(2)
  })

  it('suggests organizations from the API, apart from the other organizations', async () => {
    responses['/organizations'] = organizationsPage([
      { id: 4, organization_name: 'Your org', role: 'org-user' },
      { id: 5, organization_name: 'Suggested org' },
      { id: 6, organization_name: 'Other org' }
    ])
    responses['/organizations/suggested'] = [{ id: 5, organization_name: 'Suggested org' }]
    renderView(<Organizations />)
    const pageLanguage = language.pages.organizations

    const suggested = await screen.findByRole('region', {
      name: pageLanguage.titleSuggestedOrganizations
    })
    expect(within(suggested).getByText('Suggested org')).toBeInTheDocument()
    // Listed once, under the suggestions.
    expect(screen.getAllByText('Suggested org')).toHaveLength(1)
    expect(screen.getByText('Other org')).toBeInTheDocument()
  })

  it('shows no suggestions section when the API suggests none', async () => {
    responses['/organizations'] = organizationsPage([{ id: 6, organization_name: 'Other org' }])
    renderView(<Organizations />)

    expect(await screen.findByText('Other org')).toBeInTheDocument()
    expect(
      screen.queryByText(language.pages.organizations.titleSuggestedOrganizations)
    ).not.toBeInTheDocument()
  })

  it('reads each organization’s admins from its details and counts all but the first', async () => {
    responses['/organizations'] = organizationsPage([
      { id: 4, organization_name: 'Your org', role: 'org-user' },
      { id: 6, organization_name: 'Other org' },
      { id: 7, organization_name: 'Small org' }
    ])
    responses['/organizations/6'] = {
      id: 6,
      organization_name: 'Other org',
      admins: [{ name: 'Ana' }, { name: 'Ben' }, { name: 'Cai' }, { name: 'Dee' }]
    }
    responses['/organizations/7'] = {
      id: 7,
      organization_name: 'Small org',
      admins: [{ name: 'Eva' }]
    }
    renderView(<Organizations />)

    const row = (await screen.findByText('Other org')).closest('li')!
    expect(await within(row).findByText('Ana')).toBeInTheDocument()
    expect(within(row).getByText('3 more')).toHaveAttribute('title', 'Ben, Cai, Dee')
    expect(within(row).queryByText('Ben')).not.toBeInTheDocument()

    const smallRow = screen.getByText('Small org').closest('li')!
    expect(await within(smallRow).findByText('Eva')).toBeInTheDocument()
    expect(within(smallRow).queryByText(/more$/)).not.toBeInTheDocument()

    // Only the organizations the user can ask to join, not their own.
    const detailPaths = calls('GET')
      .map(({ path }) => path)
      .filter((path) => /^\/organizations\/\d+$/.test(path))
    expect(detailPaths.sort()).toEqual(['/organizations/6', '/organizations/7'])
  })

  it('notes when an organization’s details have no admins, but not while they load', async () => {
    responses['/organizations'] = organizationsPage([
      { id: 6, organization_name: 'No admins org' },
      { id: 7, organization_name: 'Empty admins org' },
      { id: 9, organization_name: 'Loading org' }
    ])
    responses['/organizations/6'] = { id: 6, organization_name: 'No admins org', admins: null }
    responses['/organizations/7'] = { id: 7, organization_name: 'Empty admins org', admins: [] }
    // Organization 9's details never arrive.
    const respond = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, init) =>
      new URL(url).pathname === '/organizations/9' ? new Promise(() => {}) : respond(url, init)
    )
    renderView(<Organizations />)
    const { noAdmins } = language.pages.organizations

    const row = (await screen.findByText('No admins org')).closest('li')!
    expect(await within(row).findByText(noAdmins)).toBeInTheDocument()
    const emptyRow = screen.getByText('Empty admins org').closest('li')!
    expect(await within(emptyRow).findByText(noAdmins)).toBeInTheDocument()
    const loadingRow = screen.getByText('Loading org').closest('li')!
    expect(within(loadingRow).queryByText(noAdmins)).not.toBeInTheDocument()
  })

  it('shows the admins of suggested organizations from their details', async () => {
    responses['/organizations/suggested'] = [{ id: 8, organization_name: 'Suggested org' }]
    responses['/organizations/8'] = {
      id: 8,
      organization_name: 'Suggested org',
      admins: [{ name: 'Ana' }, { name: 'Ben' }]
    }
    renderView(<Organizations />)

    const section = await screen.findByRole('region', {
      name: language.pages.organizations.titleSuggestedOrganizations
    })
    const row = within(section).getByText('Suggested org').closest('li')!
    expect(await within(row).findByText('Ana')).toBeInTheDocument()
    expect(within(row).getByText('1 more')).toHaveAttribute('title', 'Ben')
  })

  it('asks to join an organization and then shows the request as pending', async () => {
    const user = userEvent.setup()
    const pageLanguage = language.pages.organizations
    responses['/organizations'] = organizationsPage([{ id: 6, organization_name: 'Other org' }])
    renderView(<Organizations />)

    const request = await screen.findByRole('button', {
      name: pageLanguage.requestToJoin('Other org')
    })
    expect(screen.queryByText(pageLanguage.joinRequested)).not.toBeInTheDocument()
    responses['/users/current_user/join_requests'] = [
      { id: 1, organization_id: 6, organization_name: 'Other org', status: 'pending' }
    ]
    await user.click(request)

    expect(await screen.findByText(pageLanguage.joinRequested)).toBeInTheDocument()
    expect(calls('POST').map(({ path }) => path)).toEqual(['/organizations/6/join_requests'])
    expect(
      screen.getByRole('button', { name: pageLanguage.joinRequestedLabel('Other org') })
    ).toBeDisabled()
  })

  it('lets the user ask again once a request was rejected', async () => {
    const pageLanguage = language.pages.organizations
    responses['/organizations'] = organizationsPage([
      { id: 5, organization_name: 'Pending org' },
      { id: 6, organization_name: 'Rejected org' }
    ])
    responses['/users/current_user/join_requests'] = [
      { id: 1, organization_id: 5, organization_name: 'Pending org', status: 'pending' },
      { id: 2, organization_id: 6, organization_name: 'Rejected org', status: 'rejected' }
    ]
    renderView(<Organizations />)

    expect(
      await screen.findByRole('button', { name: pageLanguage.joinRequestedLabel('Pending org') })
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: pageLanguage.requestToJoin('Rejected org') })
    ).toBeEnabled()
    expect(screen.getAllByText(pageLanguage.joinRequested)).toHaveLength(1)
  })

  it('downloads the picked organization’s data and lets only admins edit it and manage users', async () => {
    const user = userEvent.setup()
    responses['/organizations'] = organizationsPage([
      { id: 4, organization_name: 'Admin org', role: 'org-admin' },
      { id: 5, organization_name: 'Member org', role: 'org-user' },
      { id: 6, organization_name: 'Other org' }
    ])
    renderView(<Organizations />)

    const memberOrg = (await screen.findByText('Member org')).closest('li')!
    expect(
      within(memberOrg).queryByRole('link', { name: language.pages.organizations.manageUsers })
    ).not.toBeInTheDocument()
    const adminOrg = screen.getByText('Admin org').closest('li')!
    expect(
      within(adminOrg).getByRole('link', { name: language.pages.organizations.manageUsers })
    ).toHaveAttribute('href', '/organizations/4/users')
    expect(within(adminOrg).getByRole('link', { name: language.buttons.edit })).toHaveAttribute(
      'href',
      '/organizations/4/edit'
    )
    expect(
      within(memberOrg).queryByRole('link', { name: language.buttons.edit })
    ).not.toBeInTheDocument()

    await user.click(
      within(memberOrg).getByRole('button', {
        name: language.pages.organizations.downloadOrganizationSites
      })
    )
    await user.click(await screen.findByRole('menuitem', { name: language.pages.sites.publicData }))
    await waitFor(() =>
      expect(calls('GET').map(({ path }) => path)).toContain(
        '/report/answers_as_xlsx?organization_id=5&public_only=true'
      )
    )
    expect(screen.getByText('Other org')).toBeInTheDocument()
  })

  it('searches organizations by name and filters them by country', async () => {
    const user = userEvent.setup()
    responses['/countries'] = [
      { location_id: 'kenya', iso: 'KEN', name: 'Kenya', region: 'Africa' },
      { location_id: 'spain', iso: 'ESP', name: 'Spain', region: 'Europe' }
    ]
    responses['/organizations?page=1&per_page=100'] = organizationsPage([
      { id: 4, organization_name: 'Mangrove trust' },
      { id: 5, organization_name: 'Coastal org' }
    ])
    responses['/organizations?page=1&per_page=100&q=mang'] = organizationsPage([
      { id: 4, organization_name: 'Mangrove trust' }
    ])
    responses['/organizations?page=1&per_page=100&q=mang&country=ESP'] = organizationsPage([])
    renderView(<Organizations />)
    const pageLanguage = language.pages.organizations

    expect(await screen.findByText('Coastal org')).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: pageLanguage.searchPlaceholder }), 'mang')
    await waitFor(() => expect(screen.queryByText('Coastal org')).not.toBeInTheDocument())
    expect(screen.getByText('Mangrove trust')).toBeInTheDocument()
    // Debounced: one request for the whole word, not one per letter.
    expect(
      calls('GET').filter(({ path }) => path.startsWith('/organizations?page=1&per_page=100&q='))
    ).toHaveLength(1)

    await user.click(screen.getByRole('combobox', { name: pageLanguage.filterCountry }))
    await user.click(await screen.findByRole('option', { name: 'Spain' }))
    expect(await screen.findAllByText(pageLanguage.noMatches)).toHaveLength(2)
    expect(calls('GET').map(({ path }) => path)).toContain(
      '/organizations?page=1&per_page=100&q=mang&country=ESP'
    )
  })
})

describe('OrganizationForm', () => {
  const formLanguage = language.pages.organizationForm
  const png = () => new File(['png'], 'logo.png', { type: 'image/png' })

  beforeEach(() => {
    responses['/countries'] = [
      { location_id: 'kenya', iso: 'KEN', name: 'Kenya', region: 'Africa' },
      { location_id: 'ghana', iso: 'GHA', name: 'Ghana', region: 'Africa' },
      { location_id: 'spain', iso: 'ESP', name: 'Spain', region: 'Europe' }
    ]
    responses['/regions'] = ['Africa', 'Europe']
    // jsdom has no object URLs; the logo preview needs one.
    URL.createObjectURL = vi.fn<(file: Blob) => string>(() => 'blob:logo')
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
  })

  const pick = async (user: ReturnType<typeof userEvent.setup>, field: RegExp, option: string) => {
    await user.click(screen.getByRole('combobox', { name: field }))
    await user.click(await screen.findByRole('option', { name: option }))
    await user.keyboard('{Escape}')
  }

  const fillRequired = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(/^Organization name/), 'test organ2')
    await pick(user, /^Region/, 'Africa')
    await pick(user, /^Countries/, 'Kenya')
    await user.click(screen.getByRole('checkbox', { name: formLanguage.labelAdminAcknowledgement }))
  }

  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: language.buttons.submit }))

  it('creates an organization with its countries, GMA membership and the admin’s consent', async () => {
    const user = userEvent.setup()
    responses['POST /organizations'] = { id: 5, organization_name: 'test organ2' }
    renderView(<OrganizationForm />)

    await fillRequired(user)
    expect(
      screen.getByRole('radio', { name: formLanguage.gmaMembershipOptions.none })
    ).toBeChecked()
    await user.click(screen.getByRole('radio', { name: formLanguage.gmaMembershipOptions.member }))
    await submit(user)

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/organizations'))
    expect(calls('POST')).toEqual([
      {
        method: 'POST',
        path: '/organizations',
        body: {
          organization_name: 'test organ2',
          country_location_ids: ['kenya'],
          gma_membership: 'member',
          admin_name_acknowledged: true
        }
      }
    ])
  })

  it('offers only the countries of the picked regions, and drops them with their region', async () => {
    const user = userEvent.setup()
    renderView(<OrganizationForm />)

    expect(screen.getByRole('combobox', { name: /^Countries/ })).toBeDisabled()
    await pick(user, /^Region/, 'Africa')
    await user.click(screen.getByRole('combobox', { name: /^Countries/ }))
    expect(await screen.findByRole('option', { name: 'Ghana' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Spain' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Kenya' }))
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Remove Africa' }))
    expect(screen.queryByRole('button', { name: 'Remove Kenya' })).not.toBeInTheDocument()
  })

  it('asks for a region, a country and the admin’s consent before saving', async () => {
    const user = userEvent.setup()
    renderView(<OrganizationForm />)

    await user.type(screen.getByLabelText(/^Organization name/), 'test organ2')
    await submit(user)

    expect(await screen.findByText(formLanguage.validation.regionsRequired)).toBeInTheDocument()
    expect(screen.getByText(formLanguage.validation.countriesRequired)).toBeInTheDocument()
    expect(
      screen.getByText(formLanguage.validation.adminAcknowledgementRequired)
    ).toBeInTheDocument()
    expect(calls('POST')).toEqual([])
  })

  it('asks for the chapter name of a national chapter', async () => {
    const user = userEvent.setup()
    responses['POST /organizations'] = { id: 5, organization_name: 'test organ2' }
    renderView(<OrganizationForm />)

    expect(screen.queryByLabelText(formLanguage.labelChapterName)).not.toBeInTheDocument()
    await fillRequired(user)
    await user.click(
      screen.getByRole('radio', { name: formLanguage.gmaMembershipOptions.national_chapter })
    )
    await user.type(screen.getByLabelText(formLanguage.labelChapterName), 'GMA Kenya')
    await submit(user)

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/organizations'))
    expect(calls('POST')[0]?.body).toEqual(
      expect.objectContaining({ gma_membership: 'national_chapter', gma_chapter_name: 'GMA Kenya' })
    )
  })

  it('sends the logo with the new organization, after showing it', async () => {
    const user = userEvent.setup()
    responses['POST /organizations'] = { id: 5, organization_name: 'test organ2' }
    renderView(<OrganizationForm />)

    await fillRequired(user)
    await user.upload(screen.getByLabelText(formLanguage.labelLogo), png())
    expect(await screen.findByText('logo.png')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: formLanguage.logoPreview })).toHaveAttribute(
      'src',
      'blob:logo'
    )
    await submit(user)

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/organizations'))
    const [{ body }] = calls('POST')
    expect(body).toBeInstanceOf(FormData)
    const formData = body as FormData
    expect(formData.get('organization_name')).toBe('test organ2')
    expect(formData.getAll('country_location_ids[]')).toEqual(['kenya'])
    expect(formData.get('gma_membership')).toBe('none')
    expect(formData.get('admin_name_acknowledged')).toBe('true')
    expect((formData.get('logo') as File).name).toBe('logo.png')
  })

  it('refuses a logo in another format', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderView(<OrganizationForm />)

    await user.upload(
      screen.getByLabelText(formLanguage.labelLogo),
      new File(['gif'], 'logo.gif', { type: 'image/gif' })
    )

    expect(await screen.findByText(formLanguage.validation.logoType)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: formLanguage.logoPreview })).not.toBeInTheDocument()
  })

  describe('editing', () => {
    beforeEach(() => {
      params = { organizationId: '4' }
      responses['/organizations'] = organizationsPage([
        { id: 4, organization_name: 'Admin org', role: 'org-admin' }
      ])
      responses['/organizations/4'] = {
        id: 4,
        organization_name: 'Admin org',
        countries: [{ location_id: 'spain', iso: 'ESP', name: 'Spain' }],
        regions: ['Europe'],
        gma_membership: 'national_chapter',
        gma_chapter_name: 'GMA Spain',
        logo_url: 'https://api.example.org/logo.png'
      }
    })

    it('loads the organization, without asking for the admin’s consent again', async () => {
      renderView(<OrganizationForm />)

      expect(await screen.findByRole('button', { name: 'Remove Spain' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Remove Europe' })).toBeInTheDocument()
      expect(
        screen.getByRole('radio', { name: formLanguage.gmaMembershipOptions.national_chapter })
      ).toBeChecked()
      expect(screen.getByLabelText(formLanguage.labelChapterName)).toHaveValue('GMA Spain')
      expect(screen.getByRole('img', { name: formLanguage.logoPreview })).toHaveAttribute(
        'src',
        'https://api.example.org/logo.png'
      )
      expect(
        screen.queryByRole('checkbox', { name: formLanguage.labelAdminAcknowledgement })
      ).not.toBeInTheDocument()
    })

    it('only lets the organization’s admins edit it', async () => {
      responses['/organizations'] = organizationsPage([
        { id: 4, organization_name: 'Admin org', role: 'org-user' }
      ])
      renderView(<OrganizationForm />)

      expect(await screen.findByText(formLanguage.notAllowed)).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: language.buttons.submit })
      ).not.toBeInTheDocument()
    })

    it('uploads a new logo after saving the organization', async () => {
      const user = userEvent.setup()
      responses['PUT /organizations/4/logo'] = { id: 4, organization_name: 'Admin org' }
      renderView(<OrganizationForm />)

      await screen.findByRole('button', { name: 'Remove Spain' })
      await user.upload(screen.getByLabelText(formLanguage.labelLogo), png())
      await submit(user)

      await waitFor(() => expect(router.push).toHaveBeenCalledWith('/organizations'))
      expect(calls('PATCH')).toEqual([
        {
          method: 'PATCH',
          path: '/organizations/4',
          body: {
            organization_name: 'Admin org',
            country_location_ids: ['spain'],
            gma_membership: 'national_chapter',
            gma_chapter_name: 'GMA Spain'
          }
        }
      ])
      const [{ path, body }] = calls('PUT')
      expect(path).toBe('/organizations/4/logo')
      expect(((body as FormData).get('logo') as File).name).toBe('logo.png')
    })

    it('removes the logo on submit, not before', async () => {
      const user = userEvent.setup()
      responses['DELETE /organizations/4/logo'] = { id: 4, organization_name: 'Admin org' }
      renderView(<OrganizationForm />)

      await user.click(await screen.findByRole('button', { name: formLanguage.removeLogo }))
      expect(screen.queryByRole('img', { name: formLanguage.logoPreview })).not.toBeInTheDocument()
      expect(calls('DELETE')).toEqual([])
      await submit(user)

      await waitFor(() => expect(router.push).toHaveBeenCalledWith('/organizations'))
      expect(calls('DELETE').map(({ path }) => path)).toEqual(['/organizations/4/logo'])
    })
  })
})

describe('Landscapes', () => {
  it('lists landscapes alphabetically, ignoring case', async () => {
    responses['/landscapes'] = [
      { id: 1, landscape_name: 'delta', organizations: [], sites: [] },
      { id: 2, landscape_name: 'Bay', organizations: [], sites: [] },
      { id: 3, landscape_name: 'coast', organizations: [], sites: [] }
    ]
    renderView(<Landscapes />)

    const titles = await screen.findAllByRole('heading', { level: 3 })
    expect(titles.map((title) => title.textContent)).toEqual(['Bay', 'coast', 'delta'])
  })
})

describe('SiteForm', () => {
  beforeEach(() => {
    responses['/landscapes'] = [{ id: 7, landscape_name: 'Delta', organizations: [], sites: [] }]
  })

  it('creates a site in the picked landscape, with the default privacy for sections 2–10', async () => {
    const user = userEvent.setup()
    responses['POST /sites'] = { id: 9, site_name: 'Mangrove bay' }
    renderView(<SiteForm />)

    await user.type(await screen.findByLabelText(/^Site Name/), 'Mangrove bay')
    await user.click(screen.getByRole('combobox', { name: /^Landscape/ }))
    await user.click(await screen.findByRole('option', { name: 'Delta' }))
    await user.click(screen.getByRole('combobox', { name: /^Default Data Privacy/ }))
    await user.click(await screen.findByRole('option', { name: language.sectionPrivacy.private }))
    await user.click(screen.getByRole('button', { name: language.buttons.submit }))

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sites'))
    const [{ body }] = calls('POST')
    expect(body).toEqual({
      site_name: 'Mangrove bay',
      landscape_id: 7,
      training: false,
      section_data_visibility: {
        1: 'public',
        ...Object.fromEntries([2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, 'private']))
      }
    })
  })

  it('loads a saved site and asks for a landscape before saving', async () => {
    const user = userEvent.setup()
    params = { siteId: '9' }
    responses['/sites/9'] = { id: 9, site_name: 'Mangrove bay' }
    renderView(<SiteForm />)

    expect(await screen.findByLabelText(/^Site Name/)).toHaveValue('Mangrove bay')
    expect(screen.getByText(language.pages.siteform.titleEditSite)).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: /^Default Data Privacy/ })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: language.buttons.submit }))
    expect(
      await screen.findByText(language.pages.siteform.validation.landscapeRequired)
    ).toBeInTheDocument()
    expect(calls('PATCH')).toEqual([])
  })
})

describe('LandscapeForm', () => {
  it('keeps the landscape’s organizations and saves them as ids', async () => {
    const user = userEvent.setup()
    params = { landscapeId: '3' }
    responses['/organizations'] = organizationsPage([
      { id: 4, organization_name: 'Admin org', role: 'org-admin' }
    ])
    responses['/landscapes/3'] = {
      id: 3,
      landscape_name: 'Delta',
      organizations: [{ id: 8, organization_name: 'Partner org' }],
      sites: [{ site_id: 1, site_name: 'Bay' }]
    }
    responses['PATCH /landscapes/3'] = { id: 3, landscape_name: 'Delta' }
    renderView(<LandscapeForm />)

    expect(await screen.findByLabelText(/^Name/)).toHaveValue('Delta')
    expect(screen.getByText('Partner org')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: language.pages.landscapeForm.delete })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: language.buttons.submit }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/landscapes'))
    expect(calls('PATCH')[0]?.body).toEqual({ landscape_name: 'Delta', organizations: [8] })
  })
})

describe('ManageOrganizationUsers', () => {
  it('locks the signed-in user’s own row and names the user in the remove prompt', async () => {
    const user = userEvent.setup()
    params = { organizationId: '4' }
    responses['/organizations/4'] = { id: 4, organization_name: 'Admin org' }
    responses['/organizations/4/users'] = [
      { id: 1, name: 'Me', email: 'me@example.org', role: 'org-admin' },
      { id: 2, name: 'Ana', email: 'ana@example.org', role: 'org-user' }
    ]
    renderView(<ManageOrganizationUsers />)

    const remove = language.pages.manageOrganizationUsers.delete
    expect(await screen.findByRole('button', { name: `${remove}: Me` })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Me: Admin' })).toBeDisabled()

    await user.click(screen.getByRole('radio', { name: 'Ana: Admin' }))
    await waitFor(() =>
      expect(calls('PATCH')[0]?.body).toEqual(expect.objectContaining({ role: 'org-admin' }))
    )

    await user.click(screen.getByRole('button', { name: `${remove}: Ana` }))
    expect(
      await screen.findByText(
        language.pages.manageOrganizationUsers.deletePrompt.getPromptText({
          userName: 'Ana',
          organizationName: 'Admin org'
        })
      )
    ).toBeInTheDocument()
  })
})

describe('NewOrganizationUser', () => {
  it('explains when the email has no account', async () => {
    const user = userEvent.setup()
    params = { organizationId: '4' }
    responses['/organizations/4'] = { id: 4, organization_name: 'Admin org' }
    fetchMock.mockImplementationOnce(async () => jsonResponse(responses['/organizations/4']))
    renderView(<NewOrganizationUser />)

    await user.type(
      await screen.findByLabelText(new RegExp(language.pages.newOrganizationUser.email)),
      'nobody@example.org'
    )
    fetchMock.mockImplementationOnce(async () => jsonResponse({ error: 'Record not found' }, 404))
    await user.click(screen.getByRole('button', { name: language.buttons.submit }))

    expect(
      await screen.findByText(
        language.pages.newOrganizationUser.getUserDoesntExist('nobody@example.org')
      )
    ).toBeInTheDocument()
  })
})

describe('SiteQuestionsOverview', () => {
  it('links every section and lists monitoring forms newest first', async () => {
    params = { siteId: '9' }
    responses['/sites/9'] = { id: 9, site_name: 'Mangrove bay', landscape_id: 7 }
    responses['/landscapes'] = [{ id: 7, landscape_name: 'Delta', organizations: [], sites: [] }]
    responses['/sites/9/monitoring_answers'] = [
      { id: 1, form_type: 'managementStatusAndEffectiveness', monitoring_date: '2026-01-01' },
      { id: 2, form_type: 'ecologicalStatusAndOutcomes', monitoring_date: '2026-05-01' }
    ]
    renderView(<SiteQuestionsOverview />)

    expect(await screen.findByText('Delta')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mangrove bay - 9' })).toBeInTheDocument()
    const { formName } = language.pages.siteQuestionsOverview
    expect(screen.getByRole('link', { name: formName.costs })).toHaveAttribute(
      'href',
      '/sites/9/form/costs'
    )
    const monitoringLinks = screen.getAllByRole('link', {
      name: new RegExp(
        `${formName.ecologicalStatusOutcomes}|${formName.managementStatusAndEffectiveness}`
      )
    })
    expect(monitoringLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/sites/9/form/ecological-status-and-outcomes/2',
      '/sites/9/form/management-status-and-effectiveness/1'
    ])
  })

  it('shows the share of required questions answered', async () => {
    params = { siteId: '9' }
    responses['/sites/9'] = { id: 9, site_name: 'Mangrove bay', landscape_id: 7 }
    responses['/sites/9/registration_intervention_answers'] = [
      { question_id: '1.1a', answer_value: '2026-01-01' },
      { question_id: '1.1b', answer_value: false }
    ]
    renderView(<SiteQuestionsOverview />)

    const progress = await screen.findByRole('progressbar')
    expect(progress).toHaveAttribute('aria-valuenow', '25')
    expect(within(progress).getByText('25%')).toBeInTheDocument()
  })

  describe('Clear All Responses', () => {
    const { clearResponses, clearResponsesPrompt } = language.pages.siteQuestionsOverview

    beforeEach(() => {
      params = { siteId: '9' }
      responses['/sites/9'] = { id: 9, site_name: 'Mangrove bay', landscape_id: 7 }
      responses['/sites/9/registration_intervention_answers'] = [
        { question_id: '1.1a', answer_value: '2026-01-01' },
        { question_id: '1.1b', answer_value: false }
      ]
    })

    it('asks first, then clears the answers and refreshes the overview', async () => {
      const user = userEvent.setup()
      renderView(<SiteQuestionsOverview />)

      expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
      await user.click(screen.getByRole('button', { name: clearResponses }))
      const dialog = await screen.findByRole('alertdialog')
      expect(
        within(dialog).getByText(clearResponsesPrompt.getPromptText('Mangrove bay'))
      ).toBeInTheDocument()
      expect(calls('DELETE')).toEqual([])

      responses['/sites/9/registration_intervention_answers'] = []
      await user.click(
        within(dialog).getByRole('button', { name: clearResponsesPrompt.buttonText })
      )

      await waitFor(() =>
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
      )
      expect(calls('DELETE').map(({ path }) => path)).toEqual(['/sites/9/answers'])
      expect(router.push).not.toHaveBeenCalled()
    })

    it('clears nothing when cancelled', async () => {
      const user = userEvent.setup()
      renderView(<SiteQuestionsOverview />)

      await user.click(await screen.findByRole('button', { name: clearResponses }))
      const dialog = await screen.findByRole('alertdialog')
      await user.click(within(dialog).getByRole('button', { name: language.buttons.cancel }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(calls('DELETE')).toEqual([])
    })
  })

  describe('Delete Site', () => {
    const { deleteSite, deleteSitePrompt } = language.pages.siteQuestionsOverview

    beforeEach(() => {
      params = { siteId: '9' }
      responses['/sites/9'] = { id: 9, site_name: 'Mangrove bay', landscape_id: 7 }
    })

    it('asks first, then deletes the site and goes back to the sites list', async () => {
      const user = userEvent.setup()
      renderView(<SiteQuestionsOverview />)

      await user.click(await screen.findByRole('button', { name: deleteSite }))
      const dialog = await screen.findByRole('alertdialog')
      expect(
        within(dialog).getByText(deleteSitePrompt.getPromptText('Mangrove bay', '9'))
      ).toBeInTheDocument()
      expect(calls('DELETE')).toEqual([])

      await user.click(within(dialog).getByRole('button', { name: deleteSitePrompt.buttonText }))

      await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sites'))
      expect(calls('DELETE').map(({ path }) => path)).toEqual(['/sites/9'])
    })

    it('deletes nothing when cancelled', async () => {
      const user = userEvent.setup()
      renderView(<SiteQuestionsOverview />)

      await user.click(await screen.findByRole('button', { name: deleteSite }))
      const dialog = await screen.findByRole('alertdialog')
      await user.click(within(dialog).getByRole('button', { name: language.buttons.cancel }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(calls('DELETE')).toEqual([])
      expect(router.push).not.toHaveBeenCalled()
    })
  })
})
