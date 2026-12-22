'use client'

import { toast } from '@/components/ui/toast'
import language from '@/language'
import { useClearSiteAnswers } from '@/queries/sites'
import type { Site } from '@/types/api'

import ConfirmActionButton from './ConfirmActionButton'

const pageLanguage = language.pages.siteQuestionsOverview
const { clearResponsesPrompt } = pageLanguage

type ClearSiteResponsesProps = {
  site: Pick<Site, 'id' | 'site_name'>
}

/** The site overview's Clear All Responses button: asks first, then empties every form. */
function ClearSiteResponses({ site }: ClearSiteResponsesProps) {
  const clearAnswers = useClearSiteAnswers(site.id)

  const handleConfirm = () => {
    clearAnswers.mutate(undefined, {
      onSuccess: () => toast.success(clearResponsesPrompt.getSuccessMessage(site.site_name)),
      onError: () => toast.error(clearResponsesPrompt.error)
    })
  }

  return (
    <ConfirmActionButton
      variant='outline'
      title={clearResponsesPrompt.title}
      description={clearResponsesPrompt.getPromptText(site.site_name)}
      confirmText={clearResponsesPrompt.buttonText}
      onConfirm={handleConfirm}
      isPending={clearAnswers.isPending}
      pendingContent={language.buttons.clearing}>
      {pageLanguage.clearResponses}
    </ConfirmActionButton>
  )
}

export default ClearSiteResponses
