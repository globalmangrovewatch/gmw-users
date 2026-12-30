'use client'

import { Progress } from '@base-ui/react/progress'
import { LuInfo } from 'react-icons/lu'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import language from '@/language'
import { cn } from '@/lib/cn'
import { getSiteProgress } from '@/library/siteProgress'
import type { RegistrationAnswer } from '@/types/api'

const componentLanguage = language.progressTracker

type ProgressTrackerProps = {
  registrationAnswers: RegistrationAnswer[]
  /** Smaller label, for the bar above a section form. */
  compact?: boolean
  className?: string
}

/**
 * Share of the site's required questions that are answered, with a note on how it is counted.
 * The note is a popover that also opens on hover: a tooltip would never open on touch screens.
 */
function ProgressTracker({
  registrationAnswers,
  compact = false,
  className
}: ProgressTrackerProps) {
  const { percent } = getSiteProgress(registrationAnswers)

  return (
    <Progress.Root value={percent} className={cn('flex w-full flex-col py-2', className)}>
      <div className='flex items-center gap-1'>
        <Progress.Label
          className={cn(
            compact ? 'text-sm' : 'text-[1.17rem]',
            // After the size: tailwind-merge drops a line height set before a font size.
            'leading-normal font-light text-text uppercase'
          )}>
          {componentLanguage.label} <Progress.Value className='text-brand-800' />
        </Progress.Label>
        <Popover>
          <PopoverTrigger
            openOnHover
            aria-label={componentLanguage.infoLabel}
            // 44px to tap, without making the row taller.
            className='-my-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-brand-800 hover:text-brand-900 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none'>
            <LuInfo className={compact ? 'size-4' : 'size-5'} aria-hidden='true' />
          </PopoverTrigger>
          <PopoverContent side='bottom' align='start' className='max-w-80 rounded-md'>
            {componentLanguage.info.map((paragraph) => (
              <p key={paragraph} className='m-0'>
                {paragraph}
              </p>
            ))}
          </PopoverContent>
        </Popover>
      </div>
      <Progress.Track className='box-content h-2 w-full overflow-hidden rounded border border-black/23'>
        <Progress.Indicator className='rounded-[3px] bg-brand-800 transition-[width]' />
      </Progress.Track>
    </Progress.Root>
  )
}

export default ProgressTracker
