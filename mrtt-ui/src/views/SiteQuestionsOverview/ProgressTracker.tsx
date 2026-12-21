'use client'

import { Progress } from '@base-ui/react/progress'

import language from '@/language'
import { getSiteProgress } from '@/library/siteProgress'
import type { RegistrationAnswer } from '@/types/api'

const pageLanguage = language.pages.siteQuestionsOverview

type ProgressTrackerProps = {
  registrationAnswers: RegistrationAnswer[]
}

/** Share of the site's required questions that are answered. */
function ProgressTracker({ registrationAnswers }: ProgressTrackerProps) {
  const { percent } = getSiteProgress(registrationAnswers)

  return (
    <Progress.Root value={percent} className='flex w-full flex-col py-2'>
      <Progress.Label className='text-[1.17rem] leading-normal font-light text-text uppercase'>
        {pageLanguage.progressTracker} <Progress.Value className='text-brand-800' />
      </Progress.Label>
      {/* The height goes on the track: Base UI gives the indicator an inline `height: inherit`,
          which beats any height class on it. `box-content` keeps the border outside the 8px. */}
      <Progress.Track className='box-content h-2 w-full overflow-hidden rounded border border-black/23'>
        <Progress.Indicator className='rounded-[3px] bg-brand-800 transition-[width]' />
      </Progress.Track>
    </Progress.Root>
  )
}

export default ProgressTracker
