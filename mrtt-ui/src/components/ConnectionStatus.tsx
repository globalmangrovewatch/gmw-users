'use client'

import type { ComponentProps } from 'react'
import { LuCheck, LuRefreshCw, LuTriangleAlert, LuWifiOff } from 'react-icons/lu'

import SyncDetails from '@/components/SyncDetails'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'
import { useSyncStatus, type SyncStatus } from '@/lib/offline/syncStatus'

const changes = (count: number) => `${count} ${count === 1 ? 'change' : 'changes'}`

function syncMessage(status: SyncStatus) {
  switch (status.state) {
    case 'waiting':
      return `${changes(status.count)} waiting to sync.`
    case 'syncing':
      return 'Syncing changes…'
    case 'synced':
      return 'All changes synced.'
    case 'failed':
      return `${changes(status.count)} failed to sync.`
    case 'idle':
      return null
  }
}

function StatusIcon({ isOnline, status }: { isOnline: boolean; status: SyncStatus }) {
  const props = { className: 'size-4 shrink-0', 'aria-hidden': true } as const
  if (status.state === 'failed') return <LuTriangleAlert {...props} />
  if (!isOnline) return <LuWifiOff {...props} />
  return status.state === 'synced' ? <LuCheck {...props} /> : <LuRefreshCw {...props} />
}

/**
 * A bar under the header that says when the device is offline and how the form saves are
 * syncing, with the details of the saves not synced yet. It is empty while online with every
 * save sent.
 */
function ConnectionStatus({ className, ...props }: ComponentProps<'div'>) {
  const isOnline = useOnlineStatus()
  const sync = useSyncStatus()
  const message = syncMessage(sync)
  const isShown = !isOnline || !!message

  return (
    <div
      className={cn(
        isShown && 'flex items-center gap-2 border-b px-4 py-2 text-sm',
        isShown &&
          (sync.state === 'failed'
            ? 'border-alert-400 bg-white text-alert-900'
            : 'border-brand-800/30 bg-brand-100 text-brand-900'),
        className
      )}
      {...props}>
      {/* Always rendered, so screen readers announce each message as it appears. */}
      <p role='status' aria-live='polite' className='m-0 flex items-center gap-2'>
        {isShown && (
          <>
            <StatusIcon isOnline={isOnline} status={sync} />
            <span>
              {!isOnline && <strong className='font-semibold'>You’re offline. </strong>}
              {message}
            </span>
          </>
        )}
      </p>
      {isShown && <SyncDetails />}
    </div>
  )
}

export default ConnectionStatus
