'use client'

import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { MdSettings } from 'react-icons/md'

import DownloadDataMenu from '@/components/DownloadDataMenu'
import ItemDoesntExist from '@/components/ItemDoesntExist'
import LoadingIndicator from '@/components/LoadingIndicator'
import { OfflineMessage, offlineLanguage } from '@/components/OfflineGuards'
import ProgressTracker from '@/components/ProgressTracker'
import {
  ButtonContainer,
  ContentWrapper,
  RowCenterCenter,
  TableAlternatingRows,
  TitleAndActionContainer,
  WideTh
} from '@/components/ui/layout'
import { toast } from '@/components/ui/toast'
import { ItemSubTitle, ItemTitle, Link, ButtonLinkOutline } from '@/components/ui/typography'
import { isNotFound, useLoadErrorToast } from '@/hooks/useLoadErrorToast'
import { useRequestsOnline } from '@/hooks/useOnlineStatus'
import language from '@/language'
import { saveBlob } from '@/lib/download'
import { landscapeQueries } from '@/queries/landscapes'
import { downloadSiteReport, siteKeys, siteQueries } from '@/queries/sites'
import type { MonitoringForm, Site } from '@/types/api'

import AddMonitoringSectionMenu from './AddMonitoringSectionMenu'
import ClearSiteResponses from './ClearSiteResponses'
import DeleteSite from './DeleteSite'
import MonitoringFormsList from './MonitoringFormsList'
import { useSiteId } from '@/lib/siteRoute'

const pageLanguage = language.pages.siteQuestionsOverview
const { formName } = pageLanguage

const registrationSections = [
  { path: 'project-details', label: formName.siteDetails },
  { path: 'site-background', label: formName.siteBackground },
  { path: 'restoration-aims', label: formName.restorationAims },
  { path: 'causes-of-decline', label: formName.causesOfDecline },
  { path: 'pre-restoration-assessment', label: formName.preRestorationAssessment }
]

const interventionSections = [
  { path: 'site-interventions', label: formName.siteInterventions },
  { path: 'costs', label: formName.costs }
]

// Browser h3 size (1.17em) without its margins: each heading sits right on its table.
const sectionHeaderClassName = 'm-0 text-[1.17rem] leading-normal font-light uppercase'

// Most recent first; forms without a date on top.
const sortByMonitoringDate = (forms: MonitoringForm[]) =>
  [...forms].sort((a, b) => {
    if (a.monitoring_date === b.monitoring_date) return 0
    if (!a.monitoring_date) return -1
    if (!b.monitoring_date) return 1
    return a.monitoring_date > b.monitoring_date ? -1 : 1
  })

// Still loading. A query paused offline with nothing on the device is not: the overview shows
// what it has, so a monitoring form can be added offline for any site in the sites list.
const isLoading = (query: UseQueryResult) => query.isPending && query.fetchStatus !== 'paused'

/** A site's overview: links to every registration, intervention and monitoring form. */
function SiteOverview() {
  const siteId = useSiteId()
  const queryClient = useQueryClient()
  const isOnline = useRequestsOnline()

  const siteQuery = useQuery({
    ...siteQueries.detail(siteId),
    // Offline, a site never opened is shown from its entry in the sites list.
    placeholderData: () =>
      queryClient.getQueryData<Site[]>(siteKeys.all)?.find(({ id }) => String(id) === siteId)
  })
  const landscapesQuery = useQuery(landscapeQueries.list())
  const monitorsQuery = useQuery(siteQueries.monitors(siteId))
  const registrationQuery = useQuery(siteQueries.registration(siteId))
  useLoadErrorToast(
    siteQuery.error,
    landscapesQuery.error,
    monitorsQuery.error,
    registrationQuery.error
  )

  const site = siteQuery.data
  const landscapeName =
    landscapesQuery.data?.find(({ id }) => id === site?.landscape_id)?.landscape_name ??
    site?.landscape_name
  const monitoringForms = sortByMonitoringDate(monitorsQuery.data ?? [])

  const handleDownload = (publicOnly: boolean) => {
    downloadSiteReport(siteId, publicOnly)
      .then((blob) => saveBlob(blob, `${site?.site_name ?? 'site'}.pdf`))
      .catch(() => toast.error(language.error.apiLoad))
  }

  const sectionLinks = (sections: { path: string; label: string }[]) => (
    // A table rather than a list, to leave room for a "questions answered" cell later.
    <TableAlternatingRows>
      <tbody>
        {sections.map(({ path, label }) => (
          <tr key={path}>
            <WideTh>
              <Link href={`/sites/${siteId}/form/${path}`}>{label}</Link>
            </WideTh>
          </tr>
        ))}
      </tbody>
    </TableAlternatingRows>
  )

  if ([siteQuery, landscapesQuery, monitorsQuery, registrationQuery].some(isLoading)) {
    return <LoadingIndicator />
  }
  if (isNotFound(siteQuery.error)) return <ItemDoesntExist item='site' />
  if (!site && !isOnline) {
    return (
      <OfflineMessage title={offlineLanguage.notOpenedTitle}>
        {offlineLanguage.notOpened}
      </OfflineMessage>
    )
  }

  return (
    <ContentWrapper>
      <TitleAndActionContainer>
        {/* min-w-0 lets a long site name shrink to the row and break instead of widening it. */}
        <div className='flex min-w-0 flex-col'>
          <ItemTitle render={<h2 />} className='leading-normal font-light wrap-break-word'>
            {site ? pageLanguage.getSiteTitle(site.site_name, siteId) : null}
          </ItemTitle>
          <ItemSubTitle>{landscapeName}</ItemSubTitle>
        </div>
        <ButtonContainer>
          <DownloadDataMenu label={pageLanguage.downloadSiteData} onSelect={handleDownload} />
          {site && isOnline ? <ClearSiteResponses site={site} /> : null}
          <ButtonLinkOutline href={`/sites/${siteId}/edit`}>
            <MdSettings className='size-6 shrink-0' aria-hidden='true' /> {pageLanguage.settings}
          </ButtonLinkOutline>
        </ButtonContainer>
      </TitleAndActionContainer>
      {registrationQuery.data ? (
        <ProgressTracker registrationAnswers={registrationQuery.data} />
      ) : null}
      <h3 className={sectionHeaderClassName}>{pageLanguage.formGroupTitle.registration}</h3>
      {sectionLinks(registrationSections)}
      <h3 className={sectionHeaderClassName}>{pageLanguage.formGroupTitle.intervention}</h3>
      {sectionLinks(interventionSections)}
      <h3 className={sectionHeaderClassName}>{pageLanguage.formGroupTitle.monitoring}</h3>
      <AddMonitoringSectionMenu siteId={siteId} />
      {monitorsQuery.data === undefined && !isOnline ? (
        <RowCenterCenter>{offlineLanguage.monitoringFormsNotOpened}</RowCenterCenter>
      ) : monitoringForms.length ? (
        <MonitoringFormsList monitoringFormsSortedByDate={monitoringForms} siteId={siteId} />
      ) : (
        <RowCenterCenter>{pageLanguage.noMonitoringSections}</RowCenterCenter>
      )}
      {site && isOnline ? (
        <div className='flex justify-end pt-10'>
          <DeleteSite site={site} />
        </div>
      ) : null}
    </ContentWrapper>
  )
}

export default SiteOverview
