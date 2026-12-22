import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form'

import QuestionNav from '@/components/QuestionNav'
import { defaultValues, type RegistrationFormValues } from '@/forms/schemas'
import { todayUtcIsoDay } from '@/lib/dates'

let pathname = ''
vi.mock('next/navigation', () => ({
  useParams: () => ({ siteId: '42', monitoringFormId: undefined }),
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn<(href: string) => void>() })
}))

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

type Form = UseFormReturn<RegistrationFormValues>

// Renders the nav for a new monitoring form, with a date left over from a form opened before.
const renderNewForm = (section: Parameters<typeof QuestionNav>[0]['currentSection']) => {
  pathname = `/sites/42/form/${section}`
  const formRef: { current: Form | null } = { current: null }
  function Wrapper({ children }: { children: ReactNode }) {
    const form = useForm<RegistrationFormValues>({
      defaultValues: {
        ...defaultValues,
        dateOfAssessment: '2020-01-01T00:00:00.000Z',
        dateOfOutcomesAssessment: '2020-01-01T00:00:00.000Z',
        dateOfEcologicalMonitoring: '2020-01-01T00:00:00.000Z'
      }
    })
    formRef.current = form
    return <FormProvider {...form}>{children}</FormProvider>
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <Wrapper>
        <QuestionNav currentSection={section} isFormSaving={false} isFormSaveError={false} />
      </Wrapper>
    </QueryClientProvider>
  )
  return () => formRef.current!.getValues()
}

describe('QuestionNav: date of a new monitoring form', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string) => Promise<Response>>(async (url) =>
        jsonResponse(url.endsWith('/monitoring_answers') ? [] : {})
      )
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('leaves 8.1 blank', async () => {
    const values = renderNewForm('management-status-and-effectiveness')
    await waitFor(() => expect(values().dateOfAssessment).toBeUndefined())
  })

  it('leaves 9.1 blank', async () => {
    const values = renderNewForm('socioeconomic-and-governance-status')
    await waitFor(() => expect(values().dateOfOutcomesAssessment).toBeUndefined())
  })

  it('still starts 10.1 on today', async () => {
    const values = renderNewForm('ecological-status-and-outcomes')
    await waitFor(() => expect(values().dateOfEcologicalMonitoring).toBe(todayUtcIsoDay()))
  })
})
