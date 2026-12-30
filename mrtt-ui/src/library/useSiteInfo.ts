import { useQuery } from '@tanstack/react-query'

import type { Site } from '@/types/api'
import { siteQueries } from '@/queries/sites'
import { useSiteId } from '@/lib/siteRoute'

const emptySite: Partial<Site> = {}

const useSiteInfo = (): Partial<Site> => {
  const siteId = useSiteId()
  const { data } = useQuery({ ...siteQueries.detail(siteId ?? ''), enabled: !!siteId })
  return data ?? emptySite
}

export default useSiteInfo
