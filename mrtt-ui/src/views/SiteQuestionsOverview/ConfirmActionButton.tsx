'use client'

import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog'
import { useState, type ReactNode } from 'react'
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
import { Button, type ButtonProps } from '@/components/ui/button'
import language from '@/language'

type ConfirmActionButtonProps = {
  /** The button's label, e.g. "Delete Site". */
  children: ReactNode
  /** The style of the button that opens the dialog. The confirm button is always destructive. */
  variant?: ButtonProps['variant']
  title: ReactNode
  description: ReactNode
  confirmText: ReactNode
  onConfirm: () => void
  isPending: boolean
  pendingContent: ReactNode
}

/** A button on the site overview that asks for confirmation before a destructive action. */
function ConfirmActionButton({
  children,
  variant = 'outlineDestructive',
  title,
  description,
  confirmText,
  onConfirm,
  isPending,
  pendingContent
}: ConfirmActionButtonProps) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

  return (
    <>
      <ButtonSecondaryWithLoader
        type='button'
        variant={variant}
        onClick={() => setIsConfirmOpen(true)}
        isHolding={isPending}
        holdingContent={pendingContent}>
        {children}
      </ButtonSecondaryWithLoader>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent className='gap-2 rounded-none p-7.5'>
          <AlertDialogTitle className='text-3xl leading-11.25 font-normal tracking-[2px] text-text uppercase'>
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className='text-sm leading-5 text-text'>
            {description}
          </AlertDialogDescription>
          <AlertDialogFooter className='flex-row justify-between pt-5 sm:justify-between'>
            <AlertDialogCancel>{language.buttons.cancel}</AlertDialogCancel>
            <AlertDialogPrimitive.Close
              render={<Button variant='outlineDestructive' />}
              onClick={onConfirm}>
              {confirmText}
            </AlertDialogPrimitive.Close>
          </AlertDialogFooter>
          <AlertDialogPrimitive.Close
            aria-label='Close dialog'
            className='absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-text focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none'>
            <LuX className='size-4 shrink-0' aria-hidden='true' />
          </AlertDialogPrimitive.Close>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default ConfirmActionButton
