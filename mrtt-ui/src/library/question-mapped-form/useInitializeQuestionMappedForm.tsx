import { onlineManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { mapDataForApi } from '@/library/mapDataForApi'
import { formatApiAnswersForFormByKey } from '@/library/formatApiAnswersForForm'
import { isSectionKey, questionMapping } from '@/data/questionMapping'
import { FORM_NAMES_DICTIONARY_INTERVENTIONS, type SectionTarget } from '@/constants/sectionNames'
import { toast } from '@/components/ui/toast'
import { setLoadedValue } from '@/library/question-mapped-form/loadedValues'

import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { getApiUrl } from '@/lib/trainingMode'
import { flushPersistedQueries } from '@/lib/offline/queryPersistence'
import {
  applyQueuedSave,
  isLocalId,
  newLocalId,
  replaceWaitingSaves,
  saveMutationOptions,
  serverIdFor,
  syncLanguage,
  useServerMonitorId,
  type SaveVariables
} from '@/lib/offline/saveQueue'
import { SAVE_SECTION_MUTATION_KEY } from '@/lib/offline/syncStatus'
import { siteQueries } from '@/queries/sites'
import type { RegistrationFormValues } from '@/forms/schemas'
import type { MonitoringForm, RegistrationAnswer } from '@/types/api'

type SaveRegistrationSectionParams<TFormValues extends Record<string, unknown>> = {
  siteId: string
  form: UseFormReturn<TFormValues>
  section: string
  sectionTarget: SectionTarget
  monitorId?: string
  /** A new monitoring form got its id at its first save: show it in the URL. */
  onNewMonitorId?: (monitorId: string) => void
}

type MutationPayload = Record<string, unknown>

type FormattedData = Record<string, Record<string, unknown>>

const formatAnswers = (answers: RegistrationAnswer[]): FormattedData =>
  formatApiAnswersForFormByKey({ apiAnswers: answers, questionMapping }) as FormattedData

// Module-level, so TanStack Query keeps the selected result between renders.
const selectRegistration = (answers: RegistrationAnswer[]) => ({
  answers,
  formattedData: formatAnswers(answers)
})

const selectMonitor = (monitor: MonitoringForm) => ({
  monitor,
  formattedData: formatAnswers(monitor.answers)
})

type Params<TData, TFormValues extends FieldValues = FieldValues> = {
  key: string
  siteId?: string
  form: UseFormReturn<TFormValues>
  successCallback?: (
    data: TData,
    sectionData: Record<string, unknown>,
    allSectionsData: FormattedData
  ) => void
  enabled?: boolean
}

// Copies the section's answers into the form each time they are (re)loaded.
function usePopulateForm<TData, TFormValues extends FieldValues>(
  formattedData: FormattedData | undefined,
  callbackData: TData | undefined,
  dataUpdatedAt: number,
  {
    key,
    form,
    successCallback
  }: Pick<Params<TData, TFormValues>, 'key' | 'form' | 'successCallback'>
) {
  const lastPopulatedAt = useRef(0)

  useEffect(() => {
    if (!formattedData || callbackData === undefined) return
    if (dataUpdatedAt === lastPopulatedAt.current) return
    lastPopulatedAt.current = dataUpdatedAt

    const sectionData = formattedData[key] ?? {}
    Object.entries(sectionData).forEach(([fieldKey, value]) => {
      // Section answers are keyed by form field name.
      setLoadedValue(form, fieldKey as Path<TFormValues>, value)
    })

    successCallback?.(callbackData, sectionData, formattedData)
  }, [formattedData, dataUpdatedAt]) // eslint-disable-line react-hooks/exhaustive-deps
}

// Loads the site's registration answers, shared by every registration section, into the form.
export function useInitializeQuestionMappedForm<TFormValues extends FieldValues = FieldValues>({
  key,
  siteId,
  form,
  successCallback,
  enabled = true
}: Params<RegistrationAnswer[], TFormValues>) {
  const query = useQuery({
    ...siteQueries.registration(siteId ?? ''),
    enabled: enabled && !!siteId,
    select: selectRegistration
  })

  usePopulateForm(query.data?.formattedData, query.data?.answers, query.dataUpdatedAt, {
    key,
    form,
    successCallback
  })

  return query
}

// Loads one monitoring form's answers into the form. Disabled until `monitorId` is known, and
// for a form created offline (local id), which only exists in the cache until it syncs.
export function useInitializeQuestionMappedFormMonitors<
  TFormValues extends FieldValues = FieldValues
>({
  key,
  siteId,
  monitorId,
  form,
  successCallback,
  enabled = true
}: Params<MonitoringForm, TFormValues> & { monitorId?: string }) {
  const loadId = useServerMonitorId(monitorId)
  const query = useQuery({
    ...siteQueries.monitor(siteId ?? '', loadId ?? ''),
    enabled: enabled && !!siteId && !!loadId && !isLocalId(loadId),
    select: selectMonitor
  })

  usePopulateForm(query.data?.formattedData, query.data?.monitor, query.dataUpdatedAt, {
    key,
    form,
    successCallback
  })

  return query
}

/** False when the form has errors; otherwise whether the save was sent or waits on the device. */
export type SaveResult = false | 'sent' | 'queued'

export function useSaveRegistrationSection<
  TFormValues extends Record<string, unknown> = RegistrationFormValues
>({
  siteId,
  form,
  section,
  sectionTarget,
  monitorId,
  onNewMonitorId
}: SaveRegistrationSectionParams<TFormValues>) {
  const queryClient = useQueryClient()
  // Every save goes through the queue (lib/offline/saveQueue.ts), so it can wait offline.
  const mutation = useMutation<unknown, Error, SaveVariables>({
    ...saveMutationOptions(queryClient),
    mutationKey: [SAVE_SECTION_MUTATION_KEY, siteId, section]
  })

  const save = async (currentSection: string): Promise<SaveResult> => {
    if (!siteId) throw new Error('Missing siteId')

    const fields = (
      isSectionKey(currentSection) ? Object.keys(questionMapping[currentSection]) : []
    ) as Array<keyof TFormValues>

    const ok = await form.trigger(fields as Path<TFormValues>[], { shouldFocus: true })

    if (!ok) {
      toast.error(
        `Cannot save "${
          (FORM_NAMES_DICTIONARY_INTERVENTIONS as Record<string, string | undefined>)[
            currentSection
          ] || currentSection
        }". Please fix the errors indicated on the form.`
      )
      return false
    }

    const all = form.getValues()

    const sectionValues = Object.fromEntries(
      fields.map((key) => [key, all[key]])
    ) as MutationPayload

    // A new monitoring form gets an id now, so later saves update it instead of creating
    // another one, also when it is created offline.
    const isNewMonitor = sectionTarget === 'monitors' && !monitorId
    const targetMonitorId = isNewMonitor ? newLocalId() : monitorId
    const queued = !onlineManager.isOnline()
    const variables: SaveVariables = {
      saveId: crypto.randomUUID(),
      api: getApiUrl(),
      siteId,
      section,
      sectionTarget,
      monitorId: sectionTarget === 'monitors' ? targetMonitorId : undefined,
      payload: mapDataForApi(section, sectionValues, sectionTarget),
      savedAt: Date.now(),
      queued
    }

    replaceWaitingSaves(queryClient, variables)
    const sent = mutation.mutateAsync(variables)

    if (queued) {
      // Waits on the device; a failure later shows in the sync details, not here.
      sent.catch(() => {})
      applyQueuedSave(queryClient, variables)
      // Offline, moving to another page reloads it: store the save before that.
      await flushPersistedQueries()
      toast.success(syncLanguage.savedOnDevice)
    } else {
      await sent
    }

    // What was saved is no longer an unsaved change.
    fields.forEach((key) => setLoadedValue(form, key as Path<TFormValues>, all[key]))
    if (isNewMonitor && targetMonitorId) {
      // Sent at once, it already has its server id.
      onNewMonitorId?.(serverIdFor(targetMonitorId) ?? targetMonitorId)
    }

    return queued ? 'queued' : 'sent'
  }

  return { save, mutation }
}
