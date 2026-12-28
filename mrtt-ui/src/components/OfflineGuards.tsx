'use client'

import { useIsRestoring, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { useCallback, useSyncExternalStore, type ReactNode } from 'react'

import LoadingIndicator from '@/components/LoadingIndicator'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ContentWrapper } from '@/components/ui/layout'
import { Link } from '@/components/ui/typography'
import { useRequestsOnline } from '@/hooks/useOnlineStatus'
import { MONITORING_SECTIONS } from '@/lib/offline/pageCache'
import { useSiteRoute } from '@/lib/siteRoute'
import { siteKeys } from '@/queries/sites'

export const offlineLanguage = {
  unavailableTitle: 'Unavailable offline',
  unavailable: 'This page needs a connection. It will be available when you are back online.',
  notOpenedTitle: 'Not available offline yet',
  notOpened: 'Open this site once while online to edit it offline.',
  sitesNotOpened: 'Open the sites list once while online to use it offline.',
  monitoringFormsNotOpened:
    'Monitoring forms saved earlier are not on this device. You can still add a new one.',
  backToSites: 'Back to sites'
} as const

export function OfflineMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ContentWrapper>
      <Alert variant='info'>
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          {children}
          <Link href='/sites'>{offlineLanguage.backToSites}</Link>
        </AlertDescription>
      </Alert>
    </ContentWrapper>
  )
}

/** Shows its children only while requests can reach the API; otherwise "Unavailable offline". */
export function OnlineOnly({ children }: { children: ReactNode }) {
  const isOnline = useRequestsOnline()
  if (isOnline) return children
  return (
    <OfflineMessage title={offlineLanguage.unavailableTitle}>
      {offlineLanguage.unavailable}
    </OfflineMessage>
  )
}

// Whether the query cache holds data for `queryKey` (none needed when it is null).
function useHasCachedData(queryKey: QueryKey | null) {
  const queryClient = useQueryClient()
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient]
  )
  const hasData = () => queryKey === null || queryClient.getQueryData(queryKey) !== undefined
  return useSyncExternalStore(subscribe, hasData, () => true)
}

/**
 * The answers a form section starts from: the site's registration answers, or the opened
 * monitoring form's. A new monitoring form starts empty and needs none, nor does one created
 * offline (`local-` id, GMW-1259).
 */
export function answersKeyFor(pathname: string, siteId: string, monitoringFormId?: string) {
  const section = pathname.split('/').filter(Boolean)[3] ?? ''
  if (!MONITORING_SECTIONS.includes(section)) return siteKeys.registration(siteId)
  if (!monitoringFormId || monitoringFormId.startsWith('local-')) return null
  return siteKeys.monitor(siteId, monitoringFormId)
}

/**
 * Offline, a form section whose answers are not on the device shows a message instead of an
 * empty form: saving sends every question of the section, so saving a blank form would erase
 * the answers on the server when it syncs.
 */
export function OfflineSectionGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const { siteId, monitoringFormId } = useSiteRoute()
  const isOnline = useRequestsOnline()
  const isRestoring = useIsRestoring()
  const answersKey = siteId ? answersKeyFor(pathname, siteId, monitoringFormId) : null
  const hasAnswers = useHasCachedData(answersKey)

  if (isOnline || hasAnswers) return children
  if (isRestoring) return <LoadingIndicator />
  return (
    <OfflineMessage title={offlineLanguage.notOpenedTitle}>
      {offlineLanguage.notOpened}
    </OfflineMessage>
  )
}
