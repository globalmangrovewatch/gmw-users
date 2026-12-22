import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps, ReactNode } from 'react'
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form'

import { NavigationBlockerProvider } from '@/components/NavigationBlocker/NavigationBlocker'
import QuestionNav from '@/components/QuestionNav'
import { defaultValues, type RegistrationFormValues } from '@/forms/schemas'
import language from '@/language'
import { todayUtcIsoDay } from '@/lib/dates'

const { router, linkNavigate } = vi.hoisted(() => ({
  router: { push: vi.fn<(href: string) => void>(), replace: vi.fn<(href: string) => void>() },
  // What next/link does when onNavigate doesn't prevent it.
  linkNavigate: vi.fn<(href: string) => void>()
}))

let pathname = ''
vi.mock('next/navigation', () => ({
  useParams: () => ({ siteId: '42', monitoringFormId: undefined }),
  usePathname: () => pathname,
  useRouter: () => router
}))
// next/link needs the app router: this stand-in calls onNavigate the way next/link does.
vi.mock('next/link', () => ({
  default: ({
    href,
    onNavigate,
    replace: _replace,
    ...props
  }: ComponentProps<'a'> & {
    href: string
    replace?: boolean
    onNavigate?: (event: { preventDefault: () => void }) => void
  }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault()
        let isPrevented = false
        onNavigate?.({ preventDefault: () => (isPrevented = true) })
        if (!isPrevented) linkNavigate(href)
      }}
      {...props}
    />
  )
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
      <NavigationBlockerProvider>
        <Wrapper>
          <QuestionNav currentSection={section} isFormSaving={false} isFormSaveError={false} />
        </Wrapper>
      </NavigationBlockerProvider>
    </QueryClientProvider>
  )
  const values = () => formRef.current!.getValues()
  values.form = () => formRef.current!
  return values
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

    it('come below privacy and save', () => {
      renderNewForm('site-interventions')
      const save = screen.getByRole('button', { name: language.buttons.save })
      const returnLink = screen.getByRole('link', { name: language.questionNav.returnToSite })
      expect(screen.getByRole('combobox', { name: 'Section privacy' })).toBeInTheDocument()
      expect(
        save.compareDocumentPosition(returnLink) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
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

  describe('height', () => {
    it('gives the sticky question labels its real height when its labels wrap', () => {
      let resize = () => {}
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resize = callback
          }
          observe() {}
          disconnect() {}
        }
      )
      renderNewForm('project-details')
      const nav = document.querySelector<HTMLElement>('[data-slot="question-nav"]')!
      Object.defineProperty(nav, 'offsetHeight', { configurable: true, value: 104 })

      act(() => resize())

      expect(nav.parentElement!.style.getPropertyValue('--spacing-section-nav')).toBe('104px')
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

  describe('unsaved changes prompt on Return to Site', () => {
    const { returnToSite } = language.questionNav
    const promptTitle = language.unsavedChanges.title

    beforeEach(() => vi.clearAllMocks())

    // One text answer of each section.
    const field = {
      'management-status-and-effectiveness': 'stakeholderInfluence',
      'socioeconomic-and-governance-status': 'changeInGovernance',
      'ecological-status-and-outcomes': 'monitoringStartDate',
      'site-interventions': 'biophysicalInterventionDuration'
    } as const

    // An answer given by the user, as a field's onChange does it.
    const answer = (
      values: ReturnType<typeof renderNewForm>,
      section: keyof typeof field,
      value: string
    ) =>
      act(() =>
        values.form().setValue(field[section], value as never, {
          shouldDirty: true,
          shouldValidate: false
        })
      )

    it('goes straight to the overview from an untouched 8.1 form', async () => {
      const user = userEvent.setup()
      renderNewForm('management-status-and-effectiveness')

      await user.click(screen.getByRole('link', { name: returnToSite }))

      expect(linkNavigate).toHaveBeenCalledWith('/sites/42/overview')
      expect(screen.queryByRole('dialog', { name: promptTitle })).not.toBeInTheDocument()
    })

    it.each([
      'management-status-and-effectiveness',
      'socioeconomic-and-governance-status'
    ] as const)('asks to save or discard after a change in %s', async (section) => {
      const user = userEvent.setup()
      const values = renderNewForm(section)
      await answer(values, section, 'High')

      await user.click(screen.getByRole('link', { name: returnToSite }))

      expect(await screen.findByRole('dialog', { name: promptTitle })).toBeInTheDocument()
      expect(linkNavigate).not.toHaveBeenCalled()
    })

    it('does not ask once a change is undone', async () => {
      const user = userEvent.setup()
      const section = 'management-status-and-effectiveness'
      const values = renderNewForm(section)
      await answer(values, section, 'High')
      await answer(values, section, '')

      await user.click(screen.getByRole('link', { name: returnToSite }))

      expect(linkNavigate).toHaveBeenCalledWith('/sites/42/overview')
    })

    it.each(['ecological-status-and-outcomes', 'site-interventions'] as const)(
      'never asks in %s',
      async (section) => {
        const user = userEvent.setup()
        const values = renderNewForm(section)
        await answer(values, section, 'High')

        await user.click(screen.getByRole('link', { name: returnToSite }))

        expect(linkNavigate).toHaveBeenCalledWith('/sites/42/overview')
        expect(screen.queryByRole('dialog', { name: promptTitle })).not.toBeInTheDocument()
      }
    )
  })
})
