'use client'

import type { ComponentProps } from 'react'

import ConnectionStatus from '@/components/ConnectionStatus'
import Header from '@/components/header'
import MobileFooter from '@/components/MobileFooter/MobileFooter'
import TrainingEnvironmentFrame from '@/components/TrainingEnvironmentFrame'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/cn'

type GlobalLayoutProps = ComponentProps<'div'> & {
  /** Set by the login pages' layout, which use the landing design. */
  isLanding?: boolean
}

function GlobalLayout({ children, isLanding = false, className, ...props }: GlobalLayoutProps) {
  const { isLoggedIn } = useAuth()

  if (isLanding) {
    return (
      <main>
        <Header isLanding />
        {children}
      </main>
    )
  }

  return (
    // The nav sits on the left from 599px (theme.layout.mediaQueryDesktop) up, in the first
    // column, as wide as its labels need. It only shows once signed in.
    <TrainingEnvironmentFrame>
      <div
        className={cn(
          'flex flex-col',
          isLoggedIn && 'min-[599px]:grid min-[599px]:grid-cols-[auto_minmax(0,1fr)]',
          className
        )}
        {...props}>
        <Header />
        <main className='mt-header mb-5'>
          <ConnectionStatus />
          {children}
        </main>
        {isLoggedIn && <MobileFooter />}
      </div>
    </TrainingEnvironmentFrame>
  )
}

export default GlobalLayout
