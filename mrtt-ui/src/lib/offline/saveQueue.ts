import type { Mutation, MutationOptions, QueryClient } from '@tanstack/react-query'
import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'

import { toast } from '@/components/ui/toast'
import type { SectionTarget } from '@/constants/sectionNames'
import { questionMapping } from '@/data/questionMapping'
import type { MonitoringPayload } from '@/library/mapDataForApi'
import { createClient, isApiError } from '@/lib/api'
import { markSavesSettled } from '@/lib/offline/queryPersistence'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { getApiUrl } from '@/lib/trainingMode'
import { siteKeys } from '@/queries/sites'
import type { Id, MonitoringForm, RegistrationAnswer } from '@/types/api'

// Form section saves, queued on the device while offline and sent when the connection returns.
//
// - Each save carries everything needed to send it (`SaveVariables`), so it can be sent after a
//   reload, and goes to the API it was made against (live or training).
// - Saves run one after another, in the order they were made (one mutation scope).
// - A newer save of the same section replaces one still waiting: each save sends the whole
//   section, so only the last one matters.
// - A monitoring form created offline gets a local id (`local-<uuid>`). Its first save creates
//   it on the server; the server id is then remembered, and later saves update that form.
// - A save that fails when sent stays as failed, to retry or discard. Nothing is dropped.

export const SAVE_SCOPE = 'section-saves'
const LOCAL_ID_PREFIX = 'local-'

export const isLocalId = (id: string | undefined): id is string =>
  !!id && id.startsWith(LOCAL_ID_PREFIX)
export const newLocalId = () => `${LOCAL_ID_PREFIX}${crypto.randomUUID()}`

/** One section save, with everything needed to send it later (after a reload, from another tab). */
export type SaveVariables = {
  /** Identifies the save across reloads and tabs, for Retry and Discard. */
  saveId: string
  /** Base URL of the API the save was made against (live or training), where it is sent. */
  api: string
  siteId: string
  /** The section's key in `questionMapping` (the monitoring form type for monitoring forms). */
  section: string
  /** Where the answers go: the site's registration answers or a monitoring form. */
  sectionTarget: SectionTarget
  /** A monitoring form: its server id, or a local id for one created offline. */
  monitorId?: string
  /** The answers in the API's format, taken when the user saved. */
  payload: RegistrationAnswer[] | MonitoringPayload
  /** When the user saved. Shown in the sync details; old saves get a warning. */
  savedAt: number
  /**
   * Sent with no form open to show an error (saved offline, or retried from the sync details):
   * a failure shows a toast instead.
   */
  sentInBackground: boolean
}

type NewSave = Pick<SaveVariables, 'siteId' | 'section' | 'sectionTarget' | 'payload'> & {
  /** The opened monitoring form. None for a new one, or for a registration section. */
  monitorId?: string
  /** Requests cannot be sent now: the save waits on the device. */
  offline: boolean
}

/**
 * Describes a section save. A new monitoring form gets a local id here, so saving it again
 * updates the same form instead of creating another one, also offline.
 */
export function buildSave({
  siteId,
  section,
  sectionTarget,
  monitorId,
  payload,
  offline
}: NewSave): SaveVariables {
  return {
    saveId: crypto.randomUUID(),
    api: getApiUrl(),
    siteId,
    section,
    sectionTarget,
    monitorId: sectionTarget === 'monitors' ? (monitorId ?? newLocalId()) : undefined,
    payload,
    savedAt: Date.now(),
    sentInBackground: offline
  }
}

export type SaveMutation = Mutation<unknown, Error, SaveVariables>

// Local monitoring form ids and the server ids they got, kept on the device so a save made
// after a reload still updates the right form.
const MONITOR_IDS_KEY = 'mrtt-local-monitor-ids'
let monitorIds: Record<string, string> | null = null
const monitorIdListeners = new Set<() => void>()

async function loadMonitorIds(): Promise<Record<string, string>> {
  if (monitorIds) return monitorIds
  let stored: Record<string, string> | undefined
  try {
    stored = await get<Record<string, string>>(MONITOR_IDS_KEY)
  } catch {
    stored = undefined
  }
  // Another call may have loaded them while this one waited.
  monitorIds ??= { ...stored }
  return monitorIds
}

async function rememberMonitorId(localId: string, serverId: string) {
  const ids = await loadMonitorIds()
  ids[localId] = serverId
  monitorIdListeners.forEach((listener) => listener())
  try {
    await set(MONITOR_IDS_KEY, ids)
  } catch (error) {
    console.warn('Could not store the monitoring form id', error)
  }
}

/** The server id a local monitoring form id got, once its first save was sent. */
export const serverIdFor = (localId: string | undefined) =>
  localId ? monitorIds?.[localId] : undefined

export function subscribeMonitorIds(listener: () => void) {
  monitorIdListeners.add(listener)
  void loadMonitorIds().then(listener)
  return () => {
    monitorIdListeners.delete(listener)
  }
}

/**
 * The id to load a monitoring form with: a local id becomes the server id once its first save
 * was sent. Re-renders when that happens.
 */
export function useServerMonitorId(monitorId: string | undefined) {
  const serverId = useSyncExternalStore(
    subscribeMonitorIds,
    () => serverIdFor(monitorId),
    () => undefined
  )
  return isLocalId(monitorId) ? (serverId ?? monitorId) : monitorId
}

async function resolveMonitorId(monitorId: string | undefined) {
  if (!isLocalId(monitorId)) return monitorId
  return (await loadMonitorIds())[monitorId]
}

// Builds the request from the variables only, so a save restored after a reload sends the same.
export async function sendSave(variables: SaveVariables): Promise<unknown> {
  const { api, siteId, sectionTarget, payload } = variables
  const client = createClient({ baseUrl: () => api, auth: true })

  if (sectionTarget === 'interventions') {
    return client.patch(`/sites/${siteId}/registration_intervention_answers`, payload)
  }
  const serverId = await resolveMonitorId(variables.monitorId)
  if (serverId) return client.put(`/sites/${siteId}/monitoring_answers/${serverId}`, payload)

  const created = await client.post<{ id?: Id } | undefined>(
    `/sites/${siteId}/monitoring_answers`,
    payload
  )
  if (isLocalId(variables.monitorId) && created?.id !== undefined) {
    await rememberMonitorId(variables.monitorId, String(created.id))
  }
  return created
}

/**
 * Options shared by every section save: those made by the form, and those restored after a
 * reload (registered with `setMutationDefaults`, since nothing else knows how to send them).
 */
export function saveMutationOptions(
  queryClient: QueryClient
): MutationOptions<unknown, Error, SaveVariables> {
  return {
    mutationKey: [SAVE_SECTION_MUTATION_KEY],
    scope: { id: SAVE_SCOPE },
    mutationFn: sendSave,
    // Waiting and failed saves stay until sent or discarded.
    gcTime: Infinity,
    // A rejected token holds requests until the user signs in again (useAuth's expireSession);
    // the retry waits for that, then sends the save with the new token.
    retry: (failureCount, error) => failureCount < 3 && isApiError(error) && error.status === 401,
    retryDelay: 0,
    onSuccess: async (_data, variables) => {
      markSavesSettled([variables.saveId])
      if (isLocalId(variables.monitorId)) {
        queryClient.removeQueries({
          queryKey: siteKeys.monitor(variables.siteId, variables.monitorId)
        })
      }
      await queryClient.invalidateQueries({ queryKey: siteKeys.registration(variables.siteId) })
      await queryClient.invalidateQueries({ queryKey: siteKeys.monitors(variables.siteId) })
    },
    onError: (_error, variables) => {
      // A save sent straight away reports its error in the form.
      if (variables.sentInBackground) toast.error(syncLanguage.failedToast)
    }
  }
}

export const syncLanguage = {
  savedOnDevice: 'Saved on this device. It will sync when you are back online.',
  failedToast: 'A change could not be synced. Open the sync details to retry or discard it.'
} as const

export function registerSaveQueue(queryClient: QueryClient) {
  const { mutationKey, ...defaults } = saveMutationOptions(queryClient)
  queryClient.setMutationDefaults(mutationKey ?? [SAVE_SECTION_MUTATION_KEY], defaults)
}

// Every mutation under the save key is a section save made by `saveMutationOptions`.
const isSaveMutation = (mutation: Mutation<unknown, Error, unknown, unknown>) =>
  mutation.options.mutationKey?.[0] === SAVE_SECTION_MUTATION_KEY

const saveMutations = (queryClient: QueryClient) =>
  queryClient.getMutationCache().getAll().filter(isSaveMutation) as unknown as SaveMutation[]

const sameTarget = (a: SaveVariables, b: SaveVariables) =>
  a.api === b.api &&
  a.siteId === b.siteId &&
  a.sectionTarget === b.sectionTarget &&
  a.section === b.section &&
  a.monitorId === b.monitorId

/** Saves waiting to be sent or that failed: what the sync details list. */
export const isUnsynced = (mutation: SaveMutation) =>
  mutation.state.status === 'pending' || mutation.state.status === 'error'

export function unsyncedSaves(queryClient: QueryClient): SaveMutation[] {
  return saveMutations(queryClient).filter(isUnsynced)
}

/** Drops waiting saves of the same section: the new save replaces them. */
export function replaceWaitingSaves(queryClient: QueryClient, variables: SaveVariables) {
  const mutationCache = queryClient.getMutationCache()
  const replaced = saveMutations(queryClient).filter(
    ({ state }) =>
      state.status === 'pending' &&
      state.isPaused &&
      state.variables !== undefined &&
      sameTarget(state.variables, variables)
  )
  replaced.forEach((mutation) =>
    mutationCache.remove(mutation as unknown as Mutation<unknown, Error, unknown, unknown>)
  )
  markSavesSettled(
    replaced.flatMap(({ state }) => (state.variables ? [state.variables.saveId] : []))
  )
}

// The date question of each monitoring form type, shown in the overview's list.
const MONITORING_DATE_QUESTIONS: Record<string, string> = {
  managementStatusAndEffectiveness:
    questionMapping.managementStatusAndEffectiveness.dateOfAssessment,
  socioeconomicGovernanceStatusAndOutcomes:
    questionMapping.socioeconomicGovernanceStatusAndOutcomes.dateOfOutcomesAssessment,
  ecologicalStatusAndOutcomes:
    questionMapping.ecologicalStatusAndOutcomes.dateOfEcologicalMonitoring
}

/**
 * Shows a queued save in the cached data at once, so the overview and the form show it offline,
 * also after a reload. Only data already on the device is updated: a site whose answers were
 * never loaded gets no partial answers, which would let its other sections be saved blank.
 */
export function applyQueuedSave(queryClient: QueryClient, variables: SaveVariables) {
  const { siteId, payload } = variables

  if (Array.isArray(payload)) {
    queryClient.setQueryData<RegistrationAnswer[]>(siteKeys.registration(siteId), (answers) => {
      if (!answers) return answers
      const byQuestion = new Map(answers.map((answer) => [answer.question_id, answer]))
      payload.forEach((answer) => byQuestion.set(answer.question_id, answer))
      return [...byQuestion.values()]
    })
    return
  }

  const monitorId = variables.monitorId
  if (!monitorId) return
  const monitorKey = siteKeys.monitor(siteId, monitorId)
  const previous = queryClient.getQueryData<MonitoringForm>(monitorKey)
  const date = payload.answers.find(
    ({ question_id }) => question_id === MONITORING_DATE_QUESTIONS[payload.form_type]
  )?.answer_value
  const monitor = {
    ...previous,
    // A local id is a string; the overview and the form only use it in URLs.
    id: monitorId as unknown as Id,
    form_type: payload.form_type,
    monitoring_date: typeof date === 'string' ? date : (previous?.monitoring_date ?? ''),
    answers: payload.answers
  } as MonitoringForm
  queryClient.setQueryData(monitorKey, monitor)
  queryClient.setQueryData<MonitoringForm[]>(siteKeys.monitors(siteId), (monitors) => {
    if (!monitors) return monitors
    const others = monitors.filter(({ id }) => String(id) !== monitorId)
    return [...others, monitor]
  })
}

/** Sends a save again (a failed one): it goes to the end of the queue. */
export function retrySave(queryClient: QueryClient, mutation: SaveMutation) {
  const variables = mutation.state.variables
  if (!variables) return
  queryClient.getMutationCache().remove(mutation)
  markSavesSettled([variables.saveId])
  const retry = { ...variables, saveId: crypto.randomUUID(), sentInBackground: true }
  queryClient
    .getMutationCache()
    .build(queryClient, {
      ...saveMutationOptions(queryClient),
      mutationKey: [SAVE_SECTION_MUTATION_KEY, variables.siteId, variables.section]
    })
    .execute(retry)
    .catch(() => {})
}

/** Drops a save without sending it; the site's data is loaded again from the API. */
export function discardSave(queryClient: QueryClient, mutation: SaveMutation) {
  const variables = mutation.state.variables
  queryClient.getMutationCache().remove(mutation)
  if (!variables) return
  markSavesSettled([variables.saveId])
  void queryClient.invalidateQueries({ queryKey: siteKeys.detail(variables.siteId) })
}
