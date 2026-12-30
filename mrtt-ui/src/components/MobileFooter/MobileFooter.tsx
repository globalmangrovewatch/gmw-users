'use client'

import { usePathname } from 'next/navigation'
import type { ComponentProps } from 'react'
import type { IconType } from 'react-icons'
import { LuGlobe, LuMap, LuUsers } from 'react-icons/lu'

import { GuardedLink } from '@/components/NavigationBlocker/NavigationBlocker'
import SidebarSettings from '@/components/MobileFooter/SidebarSettings'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

const links: { href: string; label: string; Icon: IconType }[] = [
  { href: '/sites', label: 'Sites', Icon: LuMap },
  { href: '/landscapes', label: 'Landscapes', Icon: LuGlobe },
  { href: '/organizations', label: 'Organizations', Icon: LuUsers }
]

/**
 * Main navigation: a bottom bar on mobile, a left sidebar from 599px up. The sidebar is the first
 * column of GlobalLayout's grid, so it grows to fit its labels (e.g. translated) and the content
 * moves over with it. It sticks under the header, as tall as the screen (or training frame) below it.
 * On mobile the links show only their icons, each link an equal share of the screen's width and 56px
 * tall, so the bar fits any width and long (translated) labels; the label stays the link's
 * accessible name and shows in a tooltip on hover or focus.
 */
function MobileFooter({ className, ...props }: Omit<ComponentProps<'footer'>, 'children'>) {
  const pathname = usePathname()

  return (
    <footer
      className={cn(
        'fixed bottom-0 z-2 flex w-full border-t border-brand-700 bg-white uppercase min-[599px]:sticky min-[599px]:top-header min-[599px]:bottom-auto min-[599px]:col-start-1 min-[599px]:row-start-1 min-[599px]:mt-header min-[599px]:h-[calc(100cqh-var(--spacing-header))] min-[599px]:w-auto min-[599px]:min-w-nav min-[599px]:flex-col min-[599px]:justify-between min-[599px]:border-t-0 min-[599px]:border-r min-[599px]:py-2',
        className
      )}
      {...props}>
      <nav aria-label='Main' className='contents min-[599px]:flex min-[599px]:flex-col'>
        <TooltipProvider>
          {links.map(({ href, label, Icon }) => {
            const isActive = pathname.startsWith(href)
            return (
              <Tooltip key={href}>
                <TooltipTrigger
                  render={
                    <GuardedLink
                      href={href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex h-14 min-w-0 flex-1 items-center justify-center no-underline hover:text-brand-hover min-[599px]:h-auto min-[599px]:flex-none min-[599px]:justify-start min-[599px]:gap-2.5 min-[599px]:px-2.5 min-[599px]:py-1.25',
                        isActive ? 'text-brand-700' : 'text-text'
                      )}
                    />
                  }>
                  <Icon className='size-6 shrink-0' aria-hidden='true' />
                  <span className='sr-only min-[599px]:not-sr-only'>{label}</span>
                </TooltipTrigger>
                {/* The sidebar shows the labels, so the tooltip is for the mobile bar only. */}
                <TooltipContent className='min-[599px]:hidden'>{label}</TooltipContent>
              </Tooltip>
            )
          })}
        </TooltipProvider>
      </nav>
      <SidebarSettings />
    </footer>
  )
}

export default MobileFooter
