import type { ReactNode } from 'react'

import { OnlineOnly } from '@/components/OfflineGuards'

// Needs the API: shows "Unavailable offline" instead.
export default function OnlineOnlyLayout({ children }: { children: ReactNode }) {
  return <OnlineOnly>{children}</OnlineOnly>
}
