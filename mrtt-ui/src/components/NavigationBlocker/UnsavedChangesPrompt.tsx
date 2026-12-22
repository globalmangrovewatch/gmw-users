'use client'

import ButtonSave from '@/components/ButtonSave'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import language from '@/language'

type UnsavedChangesPromptProps = {
  isOpen: boolean
  isSaving: boolean
  /** Closing (Esc, outside click, X) keeps the user on the page. */
  onClose: () => void
  onSave: () => void
  onDiscard: () => void
}

/** Asked before leaving a form with unsaved changes: save and leave, or leave without saving. */
function UnsavedChangesPrompt({
  isOpen,
  isSaving,
  onClose,
  onSave,
  onDiscard
}: UnsavedChangesPromptProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // A save in progress decides what happens next: the dialog can't be closed meanwhile.
        if (!open && !isSaving) onClose()
      }}>
      <DialogContent showClose={!isSaving}>
        <DialogHeader>
          <DialogTitle>{language.unsavedChanges.title}</DialogTitle>
          <DialogDescription>{language.unsavedChanges.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant='outline' disabled={isSaving} onClick={onDiscard}>
            {language.unsavedChanges.discard}
          </Button>
          <ButtonSave isSaving={isSaving} onClick={onSave} />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default UnsavedChangesPrompt
