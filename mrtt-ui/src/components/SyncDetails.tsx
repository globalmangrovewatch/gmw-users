'use client'

import { useMutationState, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SECTION_REGISTRY } from '@/constants/sectionNames'
import { isApiError } from '@/lib/api'
import {
  discardSave,
  isUnsynced,
  retrySave,
  type SaveMutation,
  type SaveVariables
} from '@/lib/offline/saveQueue'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { siteKeys } from '@/queries/sites'
import type { Site } from '@/types/api'

// Saves wait on the device with the signed-in profile, which lasts 30 days offline.
const STALE_AFTER_MS = 25 * 24 * 60 * 60 * 1000

export const syncDetailsLanguage = {
  button: 'Details',
  title: 'Changes not synced',
  lastSaveWins:
    'Each change replaces the whole section. If someone else saved the same section meanwhile, the change sent last is kept.',
  waiting: 'Waiting to sync',
  syncing: 'Syncing…',
  failed: 'Failed to sync',
  stale: 'Saved more than 25 days ago. Go online and sign in soon, or it may be lost.',
  retry: 'Retry',
  discard: 'Discard',
  getSite: (siteId: string, name?: string) => (name ? `${name} (site ${siteId})` : `Site ${siteId}`)
} as const

const sectionLabel = (section: string) =>
  Object.values(SECTION_REGISTRY).find(({ id }) => id === section)?.label ?? section

const savedAtFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short'
})

function failureReason(error: Error | null) {
  if (!error) return null
  if (isApiError(error)) {
    const body = error.body as { error?: unknown } | undefined
    return typeof body?.error === 'string' ? body.error : error.message
  }
  return error.message
}

type SaveItemProps = {
  mutation: SaveMutation
  variables: SaveVariables
  siteName?: string
  now: number
}

function SaveItem({ mutation, variables, siteName, now }: SaveItemProps) {
  const queryClient = useQueryClient()
  const { status, isPaused, error } = mutation.state
  const isFailed = status === 'error'
  const isStale = now - variables.savedAt > STALE_AFTER_MS

  return (
    <li className='space-y-1 border-b border-black/10 py-2 last:border-0'>
      <p className='m-0 font-semibold'>{sectionLabel(variables.section)}</p>
      <p className='m-0 text-black/70'>
        {syncDetailsLanguage.getSite(variables.siteId, siteName)} ·{' '}
        {savedAtFormat.format(variables.savedAt)}
      </p>
      <p className={isFailed ? 'm-0 text-alert-900' : 'm-0 text-black/70'}>
        {isFailed
          ? `${syncDetailsLanguage.failed}: ${failureReason(error)}`
          : isPaused
            ? syncDetailsLanguage.waiting
            : syncDetailsLanguage.syncing}
      </p>
      {isStale && !isFailed ? (
        <p className='m-0 text-alert-900'>{syncDetailsLanguage.stale}</p>
      ) : null}
      {isFailed ? (
        <div className='flex gap-2 pt-1'>
          <Button size='sm' onClick={() => retrySave(queryClient, mutation)}>
            {syncDetailsLanguage.retry}
          </Button>
          <Button size='sm' variant='outline' onClick={() => discardSave(queryClient, mutation)}>
            {syncDetailsLanguage.discard}
          </Button>
        </div>
      ) : null}
    </li>
  )
}

// The open panel's list. Mounted when the panel opens, so the ages are as of that moment.
function SaveList({ saves }: { saves: SaveMutation[] }) {
  const queryClient = useQueryClient()
  const [now] = useState(Date.now)
  const sites = queryClient.getQueryData<Site[]>(siteKeys.all)
  const siteName = (siteId: string) => sites?.find(({ id }) => String(id) === siteId)?.site_name

  return (
    <ul className='m-0 list-none p-0'>
      {saves.map((mutation) =>
        mutation.state.variables ? (
          <SaveItem
            key={mutation.mutationId}
            mutation={mutation}
            variables={mutation.state.variables}
            siteName={siteName(mutation.state.variables.siteId)}
            now={now}
          />
        ) : null
      )}
    </ul>
  )
}

/** Lists the saves not synced yet, with Retry and Discard for those that failed. */
function SyncDetails() {
  const queryClient = useQueryClient()
  // Re-renders as saves change; the list itself is read from the cache to act on each save.
  useMutationState({
    filters: { mutationKey: [SAVE_SECTION_MUTATION_KEY] },
    select: ({ state }) => state.status
  })
  const saves = (
    queryClient
      .getMutationCache()
      .findAll({ mutationKey: [SAVE_SECTION_MUTATION_KEY] }) as unknown as SaveMutation[]
  ).filter(isUnsynced)

  if (saves.length === 0) return null

  return (
    <Popover>
      <PopoverTrigger className='ml-auto cursor-pointer rounded-sm px-1 font-semibold underline'>
        {syncDetailsLanguage.button}
      </PopoverTrigger>
      <PopoverContent align='end' className='max-h-[70vh] w-[min(24rem,calc(100vw-2rem))]'>
        <h2 className='m-0 text-base font-semibold'>{syncDetailsLanguage.title}</h2>
        <p className='m-0 text-black/70'>{syncDetailsLanguage.lastSaveWins}</p>
        <SaveList saves={saves} />
      </PopoverContent>
    </Popover>
  )
}

export default SyncDetails
