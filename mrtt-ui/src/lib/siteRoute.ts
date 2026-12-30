'use client'

import { usePathname } from 'next/navigation'
import { useMemo } from 'react'

import { parseSiteRoute, type SiteRoute } from '@/lib/parseSiteRoute'

export { parseSiteRoute, type SiteRoute }

/**
 * The site and monitoring form of the current page, read from the URL.
 *
 * Use this instead of `useParams()` for these ids. Offline, the service worker serves the page
 * cached for one site at another site's URL, and the page keeps the params it was rendered with,
 * so `useParams()` would return the wrong site. `usePathname()` follows the address bar.
 */
export function useSiteRoute(): SiteRoute {
  const pathname = usePathname()
  return useMemo(() => parseSiteRoute(pathname ?? ''), [pathname])
}

/** The site of a page under `/sites/<siteId>/`, read from the URL (see `useSiteRoute`). */
export const useSiteId = (): string => useSiteRoute().siteId ?? ''
