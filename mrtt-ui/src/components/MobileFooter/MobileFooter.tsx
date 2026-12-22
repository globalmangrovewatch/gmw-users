'use client'

import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, type ComponentProps } from 'react'
import type { IconType } from 'react-icons'
import { LuGlobe, LuMap, LuUsers } from 'react-icons/lu'

import { GuardedLink } from '@/components/NavigationBlocker/NavigationBlocker'
import SidebarSettings from '@/components/MobileFooter/SidebarSettings'
import { cn } from '@/lib/cn'

const links: { href: string; label: string; Icon: IconType }[] = [
  { href: '/sites', label: 'Sites', Icon: LuMap },
  { href: '/landscapes', label: 'Landscapes', Icon: LuGlobe },
  { href: '/organizations', label: 'Organizations', Icon: LuUsers }
]

/** Main navigation: a bottom bar on mobile, a left sidebar from 599px up. */
function MobileFooter({ className, ...props }: Omit<ComponentProps<'footer'>, 'children'>) {
  const pathname = usePathname()
  const footerRef = useRef<HTMLElement>(null)

  // The sidebar grows to fit its labels (e.g. translated) instead of letting them overflow. The
  // layout leaves room for it with --spacing-nav, so that gets its real width.
  useLayoutEffect(() => {
    const footer = footerRef.current
    const layout = footer?.parentElement
    if (!footer || !layout || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() =>
      layout.style.setProperty('--spacing-nav', `${footer.offsetWidth}px`)
    )
    observer.observe(footer)
    return () => {
      observer.disconnect()
      layout.style.removeProperty('--spacing-nav')
    }
  }, [])

  return (
    <footer
      ref={footerRef}
      className={cn(
        'fixed bottom-0 z-2 flex w-full justify-around border-t border-[#009b93] bg-white py-0.5 uppercase min-[599px]:top-header min-[599px]:left-0 min-[599px]:w-max min-[599px]:min-w-nav-min min-[599px]:flex-col min-[599px]:justify-between min-[599px]:border-t-0 min-[599px]:border-r min-[599px]:py-2',
        className
      )}
      {...props}>
      <nav aria-label='Main' className='contents min-[599px]:flex min-[599px]:flex-col'>
        {links.map(({ href, label, Icon }) => {
          const isActive = pathname.startsWith(href)
          return (
            <GuardedLink
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center no-underline hover:text-brand-hover min-[599px]:flex-row min-[599px]:gap-2.5 min-[599px]:px-2.5 min-[599px]:py-1.25',
                isActive ? 'text-[#009b93]' : 'text-text'
              )}>
              <Icon className='size-6 shrink-0' aria-hidden='true' />
              <span>{label}</span>
            </GuardedLink>
          )
        })}
      </nav>
      <SidebarSettings />
    </footer>
  )
}

export default MobileFooter
