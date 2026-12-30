import {
  dehydrate,
  hydrate,
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQueryClient
} from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'

import { toast } from '@/components/ui/toast'
import { useSaveRegistrationSection } from '@/library/question-mapped-form/useInitializeQuestionMappedForm'
import { env } from '@/lib/env'
import { dehydrateOptions } from '@/lib/offline/queryPersistence'
import {
  buildSave,
  discardSave,
  isLocalId,
  registerSaveQueue,
  retrySave,
  sendSave,
  syncLanguage,
  unsyncedSaves,
  useServerMonitorId,
  type SaveVariables
} from '@/lib/offline/saveQueue'
import type { RegistrationAnswer } from '@/types/api'

const store = new Map<string, unknown>()

vi.mock('idb-keyval', () => ({
  get: vi.fn<(key: string) => Promise<unknown>>(async (key) => store.get(key)),
  set: vi.fn<(key: string, value: unknown) => Promise<void>>(async (key, value) => {
    store.set(key, value)
  }),
  update: vi.fn<(key: string, updater: (old: unknown) => unknown) => Promise<void>>(
    async (key, updater) => {
      store.set(key, updater(store.get(key)))
    }
  ),
  del: vi.fn<(key: string) => Promise<void>>(async (key) => {
    store.delete(key)
  })
}))

vi.mock('@/components/ui/toast', () => ({
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() }
}))

const API = env.NEXT_PUBLIC_API_URL
type Request = { method: string; url: string; body: unknown }
let requests: Request[] = []
let respond: (request: Request) => Response = () => new Response(null, { status: 204 })

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
  async (url, init) => {
    const request = {
      method: init?.method ?? 'GET',
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined
    }
    requests.push(request)
    return respond(request)
  }
)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const sent = () => requests.filter(({ method }) => method !== 'GET')

const setOnline = (online: boolean) => act(() => onlineManager.setOnline(online))

let queryClient: QueryClient

beforeEach(() => {
  store.clear()
  requests = []
  respond = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', fetchMock)
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  registerSaveQueue(queryClient)
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

type Options = {
  section?: string
  sectionTarget?: 'interventions' | 'monitors'
  monitorId?: string
  onNewMonitorId?: (monitorId: string) => void
}

// The form's save, as a section page uses it, with one answer typed in.
function renderSave({
  section = 'costs',
  sectionTarget = 'interventions',
  monitorId,
  onNewMonitorId
}: Options = {}) {
  return renderHook(
    () => {
      const form = useForm<Record<string, unknown>>({
        defaultValues: { supportForActivities: 'first', dateOfEcologicalMonitoring: '2026-12-01' }
      })
      const { save } = useSaveRegistrationSection({
        siteId: '1',
        form,
        section,
        sectionTarget,
        monitorId,
        onNewMonitorId
      })
      return { form, save, client: useQueryClient() }
    },
    { wrapper }
  )
}

describe('section saves', () => {
  it('are sent at once while online', async () => {
    const { result } = renderSave()

    expect(await act(() => result.current.save('costs'))).toBe('sent')

    expect(sent()).toEqual([
      {
        method: 'PATCH',
        url: `${API}/sites/1/registration_intervention_answers`,
        body: expect.arrayContaining([{ question_id: '7.1', answer_value: 'first' }])
      }
    ])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('wait on the device offline, show in the cached answers, and sync once back online', async () => {
    queryClient.setQueryData<RegistrationAnswer[]>(
      ['sites', '1', 'registration'],
      [{ question_id: '1.1', answer_value: 'kept' }]
    )
    await setOnline(false)
    const { result } = renderSave()

    expect(await act(() => result.current.save('costs'))).toBe('queued')

    expect(sent()).toEqual([])
    expect(toast.success).toHaveBeenCalledWith(syncLanguage.savedOnDevice)
    expect(queryClient.getQueryData(['sites', '1', 'registration'])).toEqual(
      expect.arrayContaining([
        { question_id: '1.1', answer_value: 'kept' },
        { question_id: '7.1', answer_value: 'first' }
      ])
    )

    await setOnline(true)
    await waitFor(() => expect(sent()).toHaveLength(1))
    await waitFor(() => expect(unsyncedSaves(queryClient)).toEqual([]))
  })

  it('send only the latest save of a section made offline', async () => {
    await setOnline(false)
    const { result } = renderSave()
    await act(() => result.current.save('costs'))
    act(() => result.current.form.setValue('supportForActivities', 'second'))
    await act(() => result.current.save('costs'))

    expect(unsyncedSaves(queryClient)).toHaveLength(1)
    await setOnline(true)

    await waitFor(() =>
      expect(sent()).toEqual([
        expect.objectContaining({
          body: expect.arrayContaining([{ question_id: '7.1', answer_value: 'second' }])
        })
      ])
    )
  })

  it('keep a failed save to retry or discard, and say so', async () => {
    respond = ({ method }) => (method === 'PATCH' ? json({ error: 'Server down' }, 500) : json([]))
    await setOnline(false)
    const { result } = renderSave()
    await act(() => result.current.save('costs'))
    await setOnline(true)

    await waitFor(() => expect(unsyncedSaves(queryClient)[0]?.state.status).toBe('error'))
    expect(toast.error).toHaveBeenCalledWith(syncLanguage.failedToast)

    respond = () => new Response(null, { status: 204 })
    act(() => retrySave(queryClient, unsyncedSaves(queryClient)[0]!))
    await waitFor(() => expect(sent()).toHaveLength(2))
    await waitFor(() => expect(unsyncedSaves(queryClient)).toEqual([]))
  })

  it('wait again when the token is rejected, and are sent once requests can go out', async () => {
    let rejected = false
    respond = () => {
      if (rejected) return new Response(null, { status: 204 })
      rejected = true
      // As useAuth does on a 401: requests wait for the user to sign in again.
      onlineManager.setOnline(false)
      return new Response(null, { status: 401 })
    }
    const { result } = renderSave()
    let saving: Promise<unknown> = Promise.resolve(false)
    act(() => {
      saving = result.current.save('costs')
    })

    await waitFor(() => expect(unsyncedSaves(queryClient)[0]?.state.isPaused).toBe(true))
    expect(unsyncedSaves(queryClient)[0]?.state.status).toBe('pending')

    await setOnline(true)
    await waitFor(() => expect(sent()).toHaveLength(2))
    // The form's save finishes once the retry was sent.
    expect(await act(() => saving)).toBe('sent')
    await waitFor(() => expect(unsyncedSaves(queryClient)).toEqual([]))
  })

  it('drop a discarded save without sending it', async () => {
    await setOnline(false)
    const { result } = renderSave()
    await act(() => result.current.save('costs'))

    act(() => discardSave(queryClient, unsyncedSaves(queryClient)[0]!))
    await setOnline(true)

    expect(unsyncedSaves(queryClient)).toEqual([])
    expect(sent()).toEqual([])
  })
})

describe('new monitoring forms', () => {
  const monitorOptions = {
    section: 'ecologicalStatusAndOutcomes',
    sectionTarget: 'monitors'
  } as const

  it('created offline get a local id, show in the list, and are created once when synced', async () => {
    queryClient.setQueryData(['sites', '1', 'monitors'], [])
    respond = ({ method }) => (method === 'POST' ? json({ id: 55 }) : json([]))
    await setOnline(false)
    const onNewMonitorId = vi.fn<(id: string) => void>()
    const { result } = renderSave({ ...monitorOptions, onNewMonitorId })

    await act(() => result.current.save('ecologicalStatusAndOutcomes'))

    const localId = onNewMonitorId.mock.calls[0]?.[0]
    expect(isLocalId(localId)).toBe(true)
    expect(queryClient.getQueryData(['sites', '1', 'monitors'])).toEqual([
      expect.objectContaining({ id: localId, monitoring_date: '2026-12-01' })
    ])

    // A later save of the same form, as the page does once the URL has the local id.
    const later = renderSave({ ...monitorOptions, monitorId: localId })
    await act(() => later.result.current.save('ecologicalStatusAndOutcomes'))
    expect(unsyncedSaves(queryClient)).toHaveLength(1)

    await setOnline(true)
    await waitFor(() => expect(sent()).toHaveLength(1))
    expect(sent()[0]).toMatchObject({ method: 'POST', url: `${API}/sites/1/monitoring_answers` })

    const { result: serverId } = renderHook(() => useServerMonitorId(localId))
    await waitFor(() => expect(serverId.current).toBe('55'))

    // Saved again with the local id, e.g. from a page not reloaded yet: updates form 55.
    await act(() => later.result.current.save('ecologicalStatusAndOutcomes'))
    expect(sent().at(-1)).toMatchObject({
      method: 'PUT',
      url: `${API}/sites/1/monitoring_answers/55`
    })
  })

  it('created online show the server id at once', async () => {
    respond = ({ method }) => (method === 'POST' ? json({ id: 56 }) : json([]))
    const onNewMonitorId = vi.fn<(id: string) => void>()
    const { result } = renderSave({ ...monitorOptions, onNewMonitorId })

    await act(() => result.current.save('ecologicalStatusAndOutcomes'))

    expect(onNewMonitorId).toHaveBeenCalledWith('56')
  })
})

describe('buildSave', () => {
  const answers: RegistrationAnswer[] = [{ question_id: '7.1', answer_value: 'yes' }]
  const monitoring = { siteId: '1', section: 'costs', sectionTarget: 'monitors' as const }

  it('describes a save against the current API, with its own id and time', () => {
    const save = buildSave({
      siteId: '1',
      section: 'costs',
      sectionTarget: 'interventions',
      payload: answers,
      offline: false
    })

    expect(save).toMatchObject({ api: API, siteId: '1', section: 'costs', payload: answers })
    expect(save.saveId).toEqual(expect.any(String))
    expect(save.savedAt).toEqual(expect.any(Number))
    expect(save.monitorId).toBeUndefined()
    expect(save.sentInBackground).toBe(false)
  })

  it('gives a new monitoring form a local id and keeps an opened one', () => {
    const payload = { form_type: 'costs', answers: [] }

    expect(isLocalId(buildSave({ ...monitoring, payload, offline: false }).monitorId)).toBe(true)
    expect(buildSave({ ...monitoring, payload, monitorId: '9', offline: false }).monitorId).toBe(
      '9'
    )
  })

  it('marks a save made offline as sent in the background', () => {
    const save = buildSave({
      siteId: '1',
      section: 'costs',
      sectionTarget: 'interventions',
      payload: answers,
      offline: true
    })

    expect(save.sentInBackground).toBe(true)
  })
})

describe('sendSave', () => {
  it('sends a save to the API it was made against, e.g. training', async () => {
    const variables: SaveVariables = {
      saveId: 'a',
      api: 'https://training.example',
      siteId: '1',
      section: 'costs',
      sectionTarget: 'interventions',
      payload: [],
      savedAt: 0,
      sentInBackground: true
    }

    await sendSave(variables)

    expect(requests[0]?.url).toBe(
      'https://training.example/sites/1/registration_intervention_answers'
    )
  })
})

describe('after a reload', () => {
  it('stores waiting saves and sends them from a new page', async () => {
    await setOnline(false)
    const { result } = renderSave()
    await act(() => result.current.save('costs'))
    const stored = dehydrate(queryClient, dehydrateOptions)
    expect(stored.mutations).toHaveLength(1)
    // The page closes.
    queryClient.getMutationCache().clear()

    // A new page: the saves are restored and know how to send themselves.
    const reloaded = new QueryClient()
    registerSaveQueue(reloaded)
    hydrate(reloaded, stored)
    await setOnline(true)
    await act(() => reloaded.resumePausedMutations())

    expect(sent()).toEqual([
      expect.objectContaining({
        method: 'PATCH',
        url: `${API}/sites/1/registration_intervention_answers`
      })
    ])
  })

  it('stores no save once it was sent', async () => {
    const { result } = renderSave()
    await act(() => result.current.save('costs'))

    expect(dehydrate(queryClient, dehydrateOptions).mutations).toEqual([])
  })
})
