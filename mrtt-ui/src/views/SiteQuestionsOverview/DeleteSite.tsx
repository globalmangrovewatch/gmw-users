'use client'

import { useRouter } from 'next/navigation'

import { toast } from '@/components/ui/toast'
import language from '@/language'
import { useDeleteSite } from '@/queries/sites'
import type { Site } from '@/types/api'

import ConfirmActionButton from './ConfirmActionButton'

const pageLanguage = language.pages.siteQuestionsOverview
const { deleteSitePrompt } = pageLanguage

type DeleteSiteProps = {
  site: Pick<Site, 'id' | 'site_name'>
}

/** The site overview's Delete Site button: asks first, then goes back to the sites list. */
function DeleteSite({ site }: DeleteSiteProps) {
  const router = useRouter()
  const deleteSite = useDeleteSite(site.id)

  const handleConfirm = () => {
    deleteSite.mutate(undefined, {
      onSuccess: () => {
        toast.success(language.success.getDeleteThingSuccessMessage(site.site_name))
        router.push('/sites')
      },
      onError: () => toast.error(language.error.delete)
    })
  }

  return (
    <ConfirmActionButton
      title={deleteSitePrompt.title}
      description={deleteSitePrompt.getPromptText(site.site_name, String(site.id))}
      confirmText={deleteSitePrompt.buttonText}
      onConfirm={handleConfirm}
      isPending={deleteSite.isPending}
      pendingContent={language.buttons.deleting}>
      {pageLanguage.deleteSite}
    </ConfirmActionButton>
  )
}

export default DeleteSite
