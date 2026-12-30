'use client'

import { useRef, useState, type ComponentProps } from 'react'

import { LuArrowLeft, LuTriangleAlert } from 'react-icons/lu'

import { AboutContent, USER_GUIDE_URL } from '@/components/about'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import language from '@/language'
import { useTrainingSwitchBlocked } from '@/hooks/useTrainingSwitchBlocked'
import { cn } from '@/lib/cn'
import { setTrainingMode, useTrainingMode } from '@/lib/trainingMode'

const dialogLanguage = language.trainingEnvironment.dialog

type TrainingEnvironmentDialogProps = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
}

function SectionTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      className={cn(
        'border-b border-brand-700 py-3.75 text-base leading-[23px] font-bold text-text',
        className
      )}
      {...props}
    />
  )
}

/**
 * Explains the training environment and lets the user enter or leave it. Opened from the
 * sidebar's training switch, so the mode only changes once the user confirms here.
 */
function TrainingEnvironmentDialog({ isOpen, setIsOpen }: TrainingEnvironmentDialogProps) {
  const isTraining = useTrainingMode()
  const blockedReason = useTrainingSwitchBlocked()
  // "Learn more" swaps the dialog's text for the about text instead of opening a second dialog.
  const [view, setView] = useState<'training' | 'about'>('training')
  // Focus the text, not its first link: that link sits below the fold and focusing it
  // would open the dialog scrolled to the bottom.
  const contentRef = useRef<HTMLDivElement>(null)

  const showView = (next: typeof view) => {
    setView(next)
    // The clicked button goes away with the swap: keep focus in the dialog, at the top.
    if (contentRef.current) {
      contentRef.current.scrollTop = 0
      contentRef.current.focus()
    }
  }

  const handleToggle = () => {
    setTrainingMode(!isTraining)
    setIsOpen(false)
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      // Reopening starts on the training text; reset once closed so it doesn't flash.
      onOpenChangeComplete={(open) => {
        if (!open) setView('training')
      }}>
      <DialogContent className='max-w-130 gap-2 p-7.5 sm:p-7.5' initialFocus={contentRef}>
        <DialogTitle className='pr-8 text-3xl leading-[45px] font-normal tracking-[2px] text-text uppercase'>
          {language.trainingEnvironment.title}
        </DialogTitle>

        <div className='relative min-h-0'>
          <div
            ref={contentRef}
            tabIndex={-1}
            className={cn(
              'flex max-h-89 flex-col gap-2 overflow-y-auto text-sm leading-[20.02px] text-text outline-none',
              // Room for the fade below; the leave warning alone is short and needs neither.
              !isTraining && 'pb-15.5'
            )}>
            {/* Entering explains the sandbox and links its docs; leaving only warns that the
                site being made there will be lost. */}
            {view === 'about' ? (
              <>
                <Button
                  variant='outline'
                  className='self-start'
                  onClick={() => showView('training')}>
                  <LuArrowLeft className='size-4 shrink-0' aria-hidden='true' />
                  {dialogLanguage.back}
                </Button>
                <SectionTitle>{dialogLanguage.aboutTitle}</SectionTitle>
                <AboutContent />
              </>
            ) : isTraining ? (
              <DialogDescription
                render={<div />}
                className='flex gap-3 rounded-xl border border-training-500 bg-training-300/30 p-3 text-sm leading-[20.02px] text-text'>
                <LuTriangleAlert
                  className='mt-0.5 size-5 shrink-0 text-training-700'
                  aria-hidden='true'
                />
                <span className='flex flex-col gap-1'>
                  <strong>{dialogLanguage.leaveWarningTitle}</strong>
                  <span>{dialogLanguage.leaveWarning}</span>
                </span>
              </DialogDescription>
            ) : (
              <>
                <SectionTitle>{dialogLanguage.purposeTitle}</SectionTitle>
                <DialogDescription
                  render={<div />}
                  className='flex flex-col gap-2 text-sm leading-[20.02px] text-text'>
                  {dialogLanguage.purpose.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  <p>
                    <strong>{dialogLanguage.noteLabel}</strong> {dialogLanguage.note}
                  </p>
                </DialogDescription>

                <SectionTitle>{dialogLanguage.documentationTitle}</SectionTitle>
                <div className='flex flex-col items-start gap-4'>
                  <p>
                    <strong>{dialogLanguage.userGuidesTitle}</strong> {dialogLanguage.userGuides}
                  </p>
                  <Button
                    variant='outline'
                    render={<a href={USER_GUIDE_URL} target='_blank' rel='noreferrer' />}>
                    {dialogLanguage.userGuideButton}
                  </Button>
                  <p>
                    <strong>{dialogLanguage.aboutTitle}</strong> {dialogLanguage.about}
                  </p>
                  <Button variant='outline' onClick={() => showView('about')}>
                    {dialogLanguage.aboutButton}
                  </Button>
                </div>
              </>
            )}
          </div>
          {/* Fades the list out above the button, hinting there is more to scroll. */}
          {!isTraining && (
            <div
              aria-hidden='true'
              className='pointer-events-none absolute inset-x-0 bottom-0 h-15.5 bg-linear-to-t from-white to-white/0'
            />
          )}
        </div>

        {/* Disabled if the connection drops, or a save fails, while the dialog is open. */}
        <Button
          className='self-start py-3 pr-4 pl-3'
          disabled={!!blockedReason}
          onClick={handleToggle}>
          {/* Shows the mode the button switches from; the button itself is the control. */}
          <Switch
            checked={isTraining}
            readOnly
            tabIndex={-1}
            aria-hidden='true'
            className='pointer-events-none border-2 border-white data-checked:bg-white/40 data-unchecked:bg-transparent [&>[data-slot=switch-thumb]]:size-4.5'
          />
          {isTraining ? dialogLanguage.leave : dialogLanguage.access}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

export default TrainingEnvironmentDialog
