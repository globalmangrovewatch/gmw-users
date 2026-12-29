import type { ReactNode } from 'react'

import { OfflineSectionGuard } from '@/components/OfflineGuards'

export default function FormLayout({ children }: { children: ReactNode }) {
  return <OfflineSectionGuard>{children}</OfflineSectionGuard>
}
