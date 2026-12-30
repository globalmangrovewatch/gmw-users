'use client'

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/cn'

// Base UI shows tooltips on mouse hover and keyboard focus only, never on touch: a tooltip must
// not carry anything the user can't do without.
const TooltipProvider = TooltipPrimitive.Provider
const Tooltip = TooltipPrimitive.Root
const TooltipTrigger = TooltipPrimitive.Trigger

type TooltipContentProps = ComponentProps<typeof TooltipPrimitive.Popup> &
  Pick<
    ComponentProps<typeof TooltipPrimitive.Positioner>,
    'align' | 'alignOffset' | 'side' | 'sideOffset'
  >

function TooltipContent({
  className,
  align = 'center',
  alignOffset = 0,
  side = 'top',
  sideOffset = 6,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        className='z-50'
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}>
        <TooltipPrimitive.Popup
          data-slot='tooltip-content'
          // className goes last so consumers can override defaults.
          className={cn(
            'w-fit origin-(--transform-origin) rounded-md bg-grey-dark px-2 py-1 text-xs text-white shadow-md',
            'data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0',
            className
          )}
          {...props}
        />
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
