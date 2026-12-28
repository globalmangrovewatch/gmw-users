'use client'

import type { ComponentProps } from 'react'

import Info from '@/components/svgs/Info'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import language from '@/language'
import { cn } from '@/lib/cn'
import { useTrainingMode } from '@/lib/trainingMode'

const pageLanguage = language.trainingEnvironment

/**
 * In training mode, frames the app in yellow with a "Training environment" banner, so it
 * can't be mistaken for the real one. Otherwise renders its children as they are.
 */
function TrainingEnvironmentFrame({ children, className, ...props }: ComponentProps<'div'>) {
  const isTraining = useTrainingMode()

  if (!isTraining) return children

  return (
    <div
      className={cn(
        'fixed inset-0 flex flex-col items-center gap-2 bg-training-300 p-2',
        className
      )}
      {...props}>
      <Popover>
        <PopoverTrigger className='flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-[13px] font-bold text-black/85 uppercase'>
          {pageLanguage.title}
          <Info className='size-7.5 shrink-0' />
        </PopoverTrigger>
        <PopoverContent className='max-w-xs p-3 text-sm'>{pageLanguage.description}</PopoverContent>
      </Popover>
      {/* The transform makes this card the containing block of the app's fixed header and
          sidebar, so they sit inside the frame instead of over it. The scroll area is a size
          container, so the sidebar's 100cqh is the frame's height, not the screen's. */}
      <div className='relative w-full flex-1 transform-gpu overflow-hidden rounded-2xl bg-white'>
        <div className='h-full overflow-y-auto [container-type:size]'>{children}</div>
      </div>
    </div>
  )
}

export default TrainingEnvironmentFrame
