'use client'

import { SerwistProvider } from '@serwist/next/react'
import type { ReactNode } from 'react'

import AppUpdatePrompt from '@/components/AppUpdatePrompt'
import { NavigationBlockerProvider } from '@/components/NavigationBlocker/NavigationBlocker'
import PersistedQueryClientProvider from '@/components/PersistedQueryClientProvider'
import { Toaster } from '@/components/ui/toast'
import { AuthProvider } from '@/hooks/useAuth'
import { getQueryClient } from '@/lib/queryClient'

export default function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient()

  return (
    <SerwistProvider
      swUrl='/sw.js'
      disable={process.env.NODE_ENV === 'development'}
      reloadOnOnline={false}>
      <PersistedQueryClientProvider client={queryClient}>
        <AuthProvider>
          <Toaster position='top-center' duration={5000} closeButton />
          <AppUpdatePrompt />
          <NavigationBlockerProvider>{children}</NavigationBlockerProvider>
        </AuthProvider>
      </PersistedQueryClientProvider>
    </SerwistProvider>
  )
}
