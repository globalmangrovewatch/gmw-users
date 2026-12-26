import { useSiteRoute } from '@/lib/siteRoute'

/** The monitoring form in the URL, or undefined for a new form. */
const useMonitoringFormId = (): string | undefined => useSiteRoute().monitoringFormId

export default useMonitoringFormId
