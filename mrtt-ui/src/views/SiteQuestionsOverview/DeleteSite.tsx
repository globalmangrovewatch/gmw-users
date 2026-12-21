'use client'

import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { LuX } from 'react-icons/lu'

import ButtonSecondaryWithLoader from '@/components/ButtonSecondaryWithLoader'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import language from '@/language'
import { useDeleteSite } from '@/queries/sites'
import type { Site } from '@/types/api'

const pageLanguage = language.pages.siteQuestionsOverview
const { deleteSitePrompt } = pageLanguage

type DeleteSiteProps = {
  site: Pick<Site, 'id' | 'site_name'>
}

/** The site overview's Delete Site button: asks first, then goes back to the sites list. */
function DeleteSite({ site }: DeleteSiteProps) {
  const router = useRouter()
  const deleteSite = useDeleteSite(site.id)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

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
    <div className='flex justify-end pt-10'>
      <ButtonSecondaryWithLoader
        type='button'
        variant='outlineDestructive'
        onClick={() => setIsConfirmOpen(true)}
        isHolding={deleteSite.isPending}
        holdingContent={language.buttons.deleting}>
        {pageLanguage.deleteSite}
      </ButtonSecondaryWithLoader>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent className='gap-2 rounded-none p-7.5'>
          <AlertDialogTitle className='text-3xl leading-11.25 font-normal tracking-[2px] text-text uppercase'>
            {deleteSitePrompt.title}
          </AlertDialogTitle>
          <AlertDialogDescription className='text-sm leading-5 text-text'>
            {deleteSitePrompt.getPromptText(site.site_name, String(site.id))}
          </AlertDialogDescription>
          <AlertDialogFooter className='flex-row justify-between pt-5 sm:justify-between'>
            <AlertDialogCancel>{language.buttons.cancel}</AlertDialogCancel>
            <AlertDialogPrimitive.Close
              render={<Button variant='outlineDestructive' />}
              onClick={handleConfirm}>
              {deleteSitePrompt.buttonText}
            </AlertDialogPrimitive.Close>
          </AlertDialogFooter>
          <AlertDialogPrimitive.Close
            aria-label='Close dialog'
            className='absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-text focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none'>
            <LuX className='size-4 shrink-0' aria-hidden='true' />
          </AlertDialogPrimitive.Close>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default DeleteSite
