'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type ComponentProps, useEffect, useState } from 'react'

import DownloadDataMenu from '@/components/DownloadDataMenu'
import LoadingIndicator from '@/components/LoadingIndicator'
import OrganizationListRow from '@/components/OrganizationListRow'
import { Combobox } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import {
  ButtonContainer,
  Card,
  ContentWrapper,
  PaddedSection,
  RowSpaceBetween,
  TitleAndActionContainer,
  UlAlternating,
  UlUndecorated
} from '@/components/ui/layout'
import { toast } from '@/components/ui/toast'
import { H2, ButtonLink, ButtonLinkOutline, PageTitle } from '@/components/ui/typography'
import USER_ROLES from '@/constants/userRoles'
import { useLoadErrorToast } from '@/hooks/useLoadErrorToast'
import language from '@/language'
import { saveBlob } from '@/lib/download'
import {
  countryQueries,
  downloadOrganizationReport,
  joinRequestQueries,
  organizationQueries,
  useRequestToJoinOrganization
} from '@/queries/organizations'
import type { Id, Organization } from '@/types/api'

const pageLanguage = language.pages.organizations

const handleDownload = (organizationId: Id) => (publicOnly: boolean) => {
  downloadOrganizationReport(organizationId, publicOnly)
    .then((blob) => saveBlob(blob, 'organization-data.xlsx'))
    .catch(() => toast.error(language.error.apiLoad))
}

// Wait for a pause in typing before searching, so each keystroke doesn't send a request.
const SEARCH_DELAY_MS = 300

const useDebouncedValue = <T,>(value: T, delay: number) => {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timeout)
  }, [value, delay])
  return debounced
}

type OrganizationRowProps = Omit<ComponentProps<typeof OrganizationListRow>, 'organization'> & {
  organization: Organization
}

// The organization lists don't include the admins, so each row reads them from the
// organization's details. Until those arrive (or if they fail) the row shows without them; once
// they arrive with no admins, the row says so.
function OrganizationRow({ organization, ...props }: OrganizationRowProps) {
  const { data: details } = useQuery(organizationQueries.detail(organization.id))
  const admins = details ? (details.admins ?? organization.admins ?? null) : organization.admins
  return <OrganizationListRow organization={{ ...organization, admins }} {...props} />
}

function Organizations() {
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState<string | null>(null)
  const q = useDebouncedValue(search, SEARCH_DELAY_MS)
  const isFiltered = Boolean(q.trim() || country)

  const {
    data: organizations = [],
    isPending,
    error
  } = useQuery({
    ...organizationQueries.list({ q, country: country ?? undefined }),
    // Keep showing the last results while the next filter loads, instead of a blank page.
    placeholderData: keepPreviousData
  })
  useLoadErrorToast(error)
  const { data: suggestedOrganizations = [] } = useQuery(organizationQueries.suggested())
  const { data: countries = [] } = useQuery(countryQueries.list())
  const { data: joinRequests = [] } = useQuery(joinRequestQueries.mine())
  const requestToJoin = useRequestToJoinOrganization()
  const requestedIds = new Set(
    joinRequests
      .filter(({ status }) => status === 'pending')
      .map(({ organization_id }) => organization_id)
  )
  const yourOrganizations = organizations.filter((organization) => organization.role)
  // Suggestions are for browsing, so they hide while searching or filtering. Shown, they are left
  // out of the other organizations, so none is listed twice.
  const suggestions = isFiltered ? [] : suggestedOrganizations
  const suggestedIds = new Set(suggestions.map(({ id }) => id))
  const otherOrganizations = organizations.filter(
    (organization) => !organization.role && !suggestedIds.has(organization.id)
  )

  const renderOrganizationRow = (organization: Organization) => (
    <OrganizationRow
      key={organization.id}
      organization={organization}
      isJoinRequested={requestedIds.has(organization.id)}
      isRequesting={requestToJoin.isPending && requestToJoin.variables === organization.id}
      onRequestToJoin={() =>
        requestToJoin.mutate(organization.id, {
          onError: () => toast.error(language.error.submit)
        })
      }
    />
  )

  if (isPending) return <LoadingIndicator />

  return (
    <ContentWrapper>
      <TitleAndActionContainer>
        <PageTitle>{pageLanguage.title}</PageTitle>
        <ButtonLink href='/organizations/new'>{pageLanguage.newOrganizationButton}</ButtonLink>
      </TitleAndActionContainer>
      <PaddedSection>
        <div className='grid gap-4 sm:grid-cols-3'>
          <Input
            type='search'
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={pageLanguage.searchPlaceholder}
            aria-label={pageLanguage.searchPlaceholder}
          />
          <Combobox
            options={countries.map(({ name, iso }) => ({ label: name, value: iso }))}
            value={country}
            onChange={setCountry}
            placeholder={pageLanguage.filterCountry}
            aria-label={pageLanguage.filterCountry}
          />
        </div>

        <H2>{pageLanguage.titleYourOrganizations}</H2>
        {yourOrganizations.length ? (
          <UlUndecorated>
            {yourOrganizations.map(({ id, organization_name, role }) => (
              <Card render={<li />} key={id}>
                <RowSpaceBetween className='items-center gap-2.5'>
                  {organization_name}
                  <ButtonContainer>
                    <DownloadDataMenu
                      label={pageLanguage.downloadOrganizationSites}
                      onSelect={handleDownload(id)}
                    />
                    {role === USER_ROLES.orgAdmin ? (
                      <>
                        <ButtonLinkOutline href={`/organizations/${id}/edit`}>
                          {language.buttons.edit}
                        </ButtonLinkOutline>
                        <ButtonLinkOutline href={`/organizations/${id}/users`}>
                          {pageLanguage.manageUsers}
                        </ButtonLinkOutline>
                      </>
                    ) : null}
                  </ButtonContainer>
                </RowSpaceBetween>
              </Card>
            ))}
          </UlUndecorated>
        ) : (
          <p>{isFiltered ? pageLanguage.noMatches : pageLanguage.noYourOrganizations}</p>
        )}

        {suggestions.length ? (
          <section aria-labelledby='suggested-organizations'>
            <H2 id='suggested-organizations'>{pageLanguage.titleSuggestedOrganizations}</H2>
            <UlAlternating>{suggestions.map(renderOrganizationRow)}</UlAlternating>
          </section>
        ) : null}

        <H2>{pageLanguage.titleOtherOrganizations}</H2>
        {otherOrganizations.length ? (
          <UlAlternating>{otherOrganizations.map(renderOrganizationRow)}</UlAlternating>
        ) : (
          <p>{isFiltered ? pageLanguage.noMatches : pageLanguage.noOtherOrganizations}</p>
        )}
      </PaddedSection>
    </ContentWrapper>
  )
}

export default Organizations
