'use client'

import { SerwistProvider } from '@serwist/next/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import AppUpdatePrompt from '@/components/AppUpdatePrompt'
import { NavigationBlockerProvider } from '@/components/NavigationBlocker/NavigationBlocker'
import { Toaster } from '@/components/ui/toast'
import { AuthProvider } from '@/hooks/useAuth'
import { getQueryClient } from '@/lib/queryClient'

export default function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient()

  return (
    // The service worker is only built by `pnpm build` (serwist build), so dev runs without it.
    // `reloadOnOnline` would reload the page when the connection returns, in the middle of a form.
    <SerwistProvider
      swUrl='/sw.js'
      disable={process.env.NODE_ENV === 'development'}
      reloadOnOnline={false}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Toaster position='top-center' duration={5000} closeButton />
          <AppUpdatePrompt />
          <NavigationBlockerProvider>{children}</NavigationBlockerProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SerwistProvider>
  )
}
