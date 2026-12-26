'use client'

import type { ReactNode } from 'react'

import { FormPageHeader } from '@/components/form/layout'
import { PageSubtitle, PageTitle } from '@/components/ui/typography'
import useSiteInfo from '@/library/useSiteInfo'
import { useSiteId } from '@/lib/siteRoute'

type SiteFormHeaderProps = {
  /** The section name, e.g. "Site details and location". */
  title: ReactNode
}

/** Section title above a site form, with the site's name and id under it: "Name - 12". */
function SiteFormHeader({ title }: SiteFormHeaderProps) {
  const siteId = useSiteId()
  const { site_name } = useSiteInfo()
  const siteLabel = [site_name, siteId].filter(Boolean).join(' - ')

  return (
    <FormPageHeader>
      <PageTitle className='leading-[45px]'>{title}</PageTitle>
      {siteLabel ? (
        <PageSubtitle className='text-2xl leading-9 font-light'>{siteLabel}</PageSubtitle>
      ) : null}
    </FormPageHeader>
  )
}

export { SiteFormHeader }
