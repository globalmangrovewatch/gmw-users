import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'
import type { Country, GmaMembership, Id, JoinRequest, Organization, Page } from '@/types/api'
import { landscapeKeys } from './landscapes'

type OrganizationId = Id | string

/**
 * Filters /organizations accepts. All are case-insensitive; results are always A to Z.
 * `q` matches part of the name, `region` is an M49 region name (see /regions) and
 * `country` a country's ISO3 code.
 */
export type OrganizationFilters = { q?: string; region?: string; country?: string }

const FILTER_KEYS = ['q', 'region', 'country'] as const satisfies (keyof OrganizationFilters)[]

// Trimmed, without empty values, so '' and '  ' share the unfiltered cache entry.
export const cleanOrganizationFilters = (filters: OrganizationFilters = {}): OrganizationFilters =>
  Object.fromEntries(
    FILTER_KEYS.map((key) => [key, filters[key]?.trim()]).filter(([, value]) => value)
  )

export const organizationKeys = {
  all: ['organizations'] as const,
  list: (filters: OrganizationFilters = {}) =>
    ['organizations', 'list', cleanOrganizationFilters(filters)] as const,
  detail: (organizationId: OrganizationId) => ['organizations', String(organizationId)] as const,
  suggested: () => ['organizations', 'suggested'] as const
}

// /organizations is paginated; the app shows every matching organization at once, so it reads
// all pages.
const ORGANIZATIONS_PER_PAGE = 100

export const organizationsPath = (filters: OrganizationFilters, page: number) =>
  `/organizations?${new URLSearchParams({
    page: String(page),
    per_page: String(ORGANIZATIONS_PER_PAGE),
    ...cleanOrganizationFilters(filters)
  })}`

const getAllOrganizations = async (filters: OrganizationFilters, signal: AbortSignal) => {
  const organizations: Organization[] = []
  for (let page = 1; ; page++) {
    const { data, meta } = await api.get<Page<Organization>>(organizationsPath(filters, page), {
      signal
    })
    organizations.push(...data)
    if (!data.length || organizations.length >= meta.total) return organizations
  }
}

export const organizationQueries = {
  list: (filters: OrganizationFilters = {}) =>
    queryOptions({
      queryKey: organizationKeys.list(filters),
      queryFn: ({ signal }) => getAllOrganizations(filters, signal)
    }),
  // Up to 5 organizations whose members share the user's email domain, best match first. The API
  // does the matching (members' emails are never sent to the app) and returns none for public
  // providers such as gmail.com, or organizations the user already belongs to.
  suggested: () =>
    queryOptions({
      queryKey: organizationKeys.suggested(),
      queryFn: ({ signal }) => api.get<Organization[]>('/organizations/suggested', { signal })
    }),
  detail: (organizationId: OrganizationId) =>
    queryOptions({
      queryKey: organizationKeys.detail(organizationId),
      queryFn: ({ signal }) => api.get<Organization>(`/organizations/${organizationId}`, { signal })
    })
}

// The countries an organization can work in. They rarely change, so they're kept for the session.
export const countryQueries = {
  list: () =>
    queryOptions({
      queryKey: ['countries'] as const,
      queryFn: ({ signal }) => api.get<Country[]>('/countries', { signal }),
      staleTime: Infinity
    })
}

export type WorldCountry = { iso: string; name: string }

// Every country in the world (mledoze/countries), as ISO 3166-1 alpha-3 codes and English
// names, A to Z. The data is large, so it loads in its own chunk, once.
export const worldCountryQueries = {
  list: () =>
    queryOptions({
      queryKey: ['world-countries'] as const,
      queryFn: async (): Promise<WorldCountry[]> => {
        const { default: countries } = await import('world-countries')
        return countries
          .map(({ cca3, name }) => ({ iso: cca3, name: name.common }))
          .sort((a, b) => a.name.localeCompare(b.name))
      },
      staleTime: Infinity
    })
}

// The M49 regions organizations can be filtered by, e.g. 'Africa'.
export const regionQueries = {
  list: () =>
    queryOptions({
      queryKey: ['regions'] as const,
      queryFn: ({ signal }) => api.get<string[]>('/regions', { signal }),
      staleTime: Infinity
    })
}

export type OrganizationInput = {
  organization_name: string
  country_location_ids: string[]
  gma_membership: GmaMembership
  /** Kept by the API only for `national_chapter`. */
  gma_chapter_name?: string
}

/** Creating one also needs the creator's consent to be listed as its admin. */
export type NewOrganizationInput = OrganizationInput & {
  admin_name_acknowledged: boolean
  logo?: File
}

/** Logo changes go to their own endpoints, after the organization is saved. */
export type OrganizationUpdateInput = OrganizationInput & { logo?: File; removeLogo?: boolean }

// A logo has to go as a file, so an organization created with one is sent as multipart.
const organizationFormData = ({ logo, ...organization }: NewOrganizationInput) => {
  const formData = new FormData()
  Object.entries(organization).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => formData.append(`${key}[]`, item))
    else if (value !== undefined) formData.append(key, String(value))
  })
  if (logo) formData.append('logo', logo)
  return formData
}

const logoFormData = (logo: File) => {
  const formData = new FormData()
  formData.append('logo', logo)
  return formData
}

// Landscapes list their organizations by name, so organization changes refetch them too.
const useInvalidateOrganizations = () => {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: organizationKeys.all }),
      queryClient.invalidateQueries({ queryKey: landscapeKeys.all })
    ])
}

export function useCreateOrganization() {
  const invalidate = useInvalidateOrganizations()
  return useMutation({
    // With the logo in the same request, a rejected logo creates no organization.
    mutationFn: (organization: NewOrganizationInput) =>
      api.post<Organization>(
        '/organizations',
        organization.logo ? organizationFormData(organization) : organization
      ),
    onSuccess: invalidate
  })
}

export function useUpdateOrganization(organizationId: OrganizationId) {
  const invalidate = useInvalidateOrganizations()
  return useMutation({
    mutationFn: async ({ logo, removeLogo, ...organization }: OrganizationUpdateInput) => {
      const updated = await api.patch<Organization>(
        `/organizations/${organizationId}`,
        organization
      )
      if (logo) {
        return api.put<Organization>(`/organizations/${organizationId}/logo`, logoFormData(logo))
      }
      if (removeLogo) return api.delete<Organization>(`/organizations/${organizationId}/logo`)
      return updated
    },
    onSuccess: invalidate
  })
}

export const joinRequestKeys = {
  mine: () => ['join-requests', 'mine'] as const
}

// The user's own requests to join organizations, newest first. Admins review them without seeing
// the requester's contact details.
export const joinRequestQueries = {
  mine: () =>
    queryOptions({
      queryKey: joinRequestKeys.mine(),
      queryFn: ({ signal }) =>
        api.get<JoinRequest[]>('/users/current_user/join_requests', { signal })
    })
}

export function useRequestToJoinOrganization() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (organizationId: OrganizationId) =>
      api.post<JoinRequest>(`/organizations/${organizationId}/join_requests`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: joinRequestKeys.mine() })
  })
}

export const downloadOrganizationReport = (organizationId: OrganizationId, publicOnly: boolean) =>
  api.blob(`/report/answers_as_xlsx?organization_id=${organizationId}&public_only=${publicOnly}`)
