import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form'

import QuestionNav from '@/components/QuestionNav'
import { defaultValues, type RegistrationFormValues } from '@/forms/schemas'
import language from '@/language'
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

describe('QuestionNav', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string) => Promise<Response>>(async (url) =>
        jsonResponse(url.endsWith('/monitoring_answers') ? [] : {})
      )
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  describe('previous and next section links', () => {
    const { previousSection, nextSection } = language.questionNav

    it('are shown in a registration section', () => {
      renderNewForm('site-interventions')
      expect(screen.getByRole('link', { name: previousSection })).toHaveAttribute(
        'href',
        '/sites/42/form/pre-restoration-assessment'
      )
      expect(screen.getByRole('link', { name: nextSection })).toHaveAttribute(
        'href',
        '/sites/42/form/costs'
      )
    })

    it('Costs ends with Complete Intervention, back to the overview', () => {
      renderNewForm('costs')
      expect(screen.getByRole('link', { name: previousSection })).toHaveAttribute(
        'href',
        '/sites/42/form/site-interventions'
      )
      expect(screen.queryByText(nextSection)).not.toBeInTheDocument()
      const complete = screen.getByRole('link', { name: language.questionNav.completeIntervention })
      expect(complete).toHaveAttribute('href', '/sites/42/overview')
      expect(complete.querySelector('svg')).toBeNull()
    })

    it.each([
      'management-status-and-effectiveness',
      'socioeconomic-and-governance-status',
      'ecological-status-and-outcomes'
    ] as const)('are hidden in the %s monitoring section', (section) => {
      renderNewForm(section)
      expect(screen.queryByText(previousSection)).not.toBeInTheDocument()
      expect(screen.queryByText(nextSection)).not.toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: language.questionNav.returnToSite })
      ).toBeInTheDocument()
    })
  })

  describe('date of a new monitoring form', () => {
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
})
