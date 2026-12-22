'use client'

import { useId, useState } from 'react'

import LanguagePicker from '@/components/language-selector'
import Play from '@/components/svgs/Play'
import TrainingEnvironmentDialog from '@/components/TrainingEnvironmentDialog'
import { Switch } from '@/components/ui/switch'
import language from '@/language'
import { isTrainingAvailable, useTrainingMode } from '@/lib/trainingMode'

const labelClassName = 'text-xs leading-6 font-bold tracking-[1px] text-black/85 uppercase'

/** The sidebar's footer: training environment switch and language. Desktop only. */
function SidebarSettings() {
  const isTraining = useTrainingMode()
  const switchId = useId()
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  return (
    <div className='hidden w-full flex-col gap-2 min-[599px]:flex'>
      {isTrainingAvailable() ? (
        <div className='flex items-center justify-between gap-3 pr-2 pl-4'>
          <label htmlFor={switchId} className={`${labelClassName} cursor-pointer`}>
            {language.sidebar.trainingEnvironment}
          </label>
          {/* The switch opens the explanation; the mode changes from the dialog's button. */}
          <Switch
            id={switchId}
            checked={isTraining}
            onCheckedChange={() => setIsDialogOpen(true)}
          />
        </div>
      ) : null}
      <LanguagePicker
        className={`${labelClassName} h-auto min-w-0 rounded-none border-0 bg-transparent pr-2 pl-4 hover:border-0 focus:shadow-none data-popup-open:shadow-none`}
        icon={<Play className='shrink-0' />}
      />
      {isTrainingAvailable() ? (
        <TrainingEnvironmentDialog isOpen={isDialogOpen} setIsOpen={setIsDialogOpen} />
      ) : null}
    </div>
  )
}

export default SidebarSettings
