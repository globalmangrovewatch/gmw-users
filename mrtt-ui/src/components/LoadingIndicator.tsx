import type { ComponentProps } from 'react'

import { Loading } from '@/components/ui/loading'
import { cn } from '@/lib/cn'

/** Spinner centred in the space below the header, for a page or section still loading. */
function LoadingIndicator({ className, ...props }: Omit<ComponentProps<'div'>, 'children'>) {
  return (
    <div
      className={cn('grid h-[calc(100dvh-var(--spacing-header))] place-items-center', className)}
      {...props}>
      <Loading iconClassName='size-10' />
    </div>
  )
}

export default LoadingIndicator
