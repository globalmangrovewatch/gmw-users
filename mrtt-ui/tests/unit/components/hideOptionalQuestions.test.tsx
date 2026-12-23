import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { compile } from 'tailwindcss'
import type { ComponentProps, ReactNode } from 'react'
import { FormProvider, useForm } from 'react-hook-form'

import { FormQuestionDiv, NestedQuestion } from '@/components/form/layout'
import { NavigationBlockerProvider } from '@/components/NavigationBlocker/NavigationBlocker'
import PreRestorationAssessmentForm from '@/components/PreRestorationAssessment/PreRestorationAssessmentForm'
import QuestionNav from '@/components/QuestionNav'
import RequiredIndicator from '@/components/RequiredIndicator'
import { Label } from '@/components/ui/label'
import { preRestorationAssessment } from '@/data/questions'
import { defaultValues, type RegistrationFormValues } from '@/forms/schemas'
import language from '@/language'
import { areOptionalQuestionsHidden, setOptionalQuestionsHidden } from '@/lib/hideOptionalQuestions'

const { router } = vi.hoisted(() => ({
  router: { push: vi.fn<(href: string) => void>(), replace: vi.fn<(href: string) => void>() }
}))

let pathname = ''
vi.mock('next/navigation', () => ({
  useParams: () => ({ siteId: '42', monitoringFormId: undefined }),
  usePathname: () => pathname,
  useRouter: () => router
}))
vi.mock('next/link', () => ({
  default: ({
    onNavigate: _onNavigate,
    replace: _replace,
    ...props
  }: ComponentProps<'a'> & { replace?: boolean; onNavigate?: unknown }) => <a {...props} />
}))

const readSource = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

/**
 * Hiding is done by Tailwind classes with the custom variants of globals.css, so the tests build
 * them the way Tailwind does (every word of the source is a candidate class) and check what they
 * leave visible.
 */
const buildHidingStylesheet = async () => {
  const customVariants = readSource('src/styles/globals.css').match(/^@custom-variant .*;$/gm)
  const { build } = await compile(`${customVariants?.join('\n')}\n@tailwind utilities;`)
  const sources = ['src/components/QuestionNav.tsx', 'src/components/form/layout.tsx']
  return build(sources.flatMap((path) => readSource(path).split(/[\s'"`{}]+/)))
}

const { hideOptionalQuestions, noMandatoryQuestions, allMandatoryAnswered } = language.questionNav

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

let registrationAnswers: { question_id: string; answer_value: unknown }[] = []

const renderSection = (
  section: Parameters<typeof QuestionNav>[0]['currentSection'],
  questions: ReactNode
) => {
  pathname = `/sites/42/form/${section}`
  function Wrapper({ children }: { children: ReactNode }) {
    const form = useForm<RegistrationFormValues>({ defaultValues })
    return <FormProvider {...form}>{children}</FormProvider>
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <NavigationBlockerProvider>
        <Wrapper>
          <QuestionNav currentSection={section} isFormSaving={false} isFormSaveError={false} />
          <form>{questions}</form>
        </Wrapper>
      </NavigationBlockerProvider>
    </QueryClientProvider>
  )
}

const mixedQuestions = (
  <>
    <FormQuestionDiv>
      <span>Asterisk question</span> <RequiredIndicator />
    </FormQuestionDiv>
    <FormQuestionDiv>
      <Label required>Required label question</Label>
    </FormQuestionDiv>
    <FormQuestionDiv>
      <span>Optional question</span>
    </FormQuestionDiv>
    <FormQuestionDiv>
      <input aria-label='Optional question with an error' aria-invalid='true' />
    </FormQuestionDiv>
    <FormQuestionDiv>
      <span>Optional parent</span>
      <NestedQuestion>
        <span>Mandatory follow-up</span> <RequiredIndicator />
      </NestedQuestion>
    </FormQuestionDiv>
  </>
)

const optionalQuestions = (
  <>
    <FormQuestionDiv>
      <span>Optional question</span>
    </FormQuestionDiv>
    <FormQuestionDiv>
      <span>Another optional question</span>
    </FormQuestionDiv>
  </>
)

describe('hide non-mandatory questions', () => {
  beforeAll(async () => {
    const style = document.createElement('style')
    style.textContent = await buildHidingStylesheet()
    document.head.append(style)
  })

  beforeEach(() => {
    registrationAnswers = []
    vi.stubGlobal(
      'fetch',
      vi.fn<(url: string) => Promise<Response>>(async (url) =>
        jsonResponse(url.endsWith('/registration_intervention_answers') ? registrationAnswers : {})
      )
    )
  })

  afterEach(() => {
    setOptionalQuestionsHidden(false)
    window.localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('shows every question while unticked', () => {
    renderSection('site-background', mixedQuestions)
    expect(screen.getByRole('checkbox', { name: hideOptionalQuestions })).not.toBeChecked()
    expect(screen.getByText('Optional question')).toBeVisible()
    expect(screen.getByText('Asterisk question')).toBeVisible()
  })

  it('hides non-mandatory questions and keeps mandatory ones, errors and mandatory follow-ups', async () => {
    renderSection('site-background', mixedQuestions)
    await userEvent.click(screen.getByRole('checkbox', { name: hideOptionalQuestions }))

    expect(screen.getByRole('checkbox', { name: hideOptionalQuestions })).toBeChecked()
    expect(screen.getByText('Optional question')).not.toBeVisible()
    expect(screen.getByText('Asterisk question')).toBeVisible()
    expect(screen.getByText('Required label question')).toBeVisible()
    expect(screen.getByLabelText('Optional question with an error')).toBeVisible()
    expect(screen.getByText('Optional parent')).toBeVisible()
    expect(screen.getByText('Mandatory follow-up')).toBeVisible()
    // The section has mandatory questions, so no note.
    expect(screen.getByText(noMandatoryQuestions, { exact: false })).not.toBeVisible()
  })

  it('keeps hidden questions mounted, so their answers stay', async () => {
    renderSection('site-background', optionalQuestions)
    await userEvent.click(screen.getByRole('checkbox', { name: hideOptionalQuestions }))
    expect(screen.getByText('Optional question')).toBeInTheDocument()
  })

  it('is remembered in the browser', async () => {
    renderSection('site-background', mixedQuestions)
    await userEvent.click(screen.getByRole('checkbox', { name: hideOptionalQuestions }))
    expect(window.localStorage.getItem('mrtt-hide-optional-questions')).toBe('true')
    expect(areOptionalQuestionsHidden()).toBe(true)

    await userEvent.click(screen.getByRole('checkbox', { name: hideOptionalQuestions }))
    expect(window.localStorage.getItem('mrtt-hide-optional-questions')).toBe('false')
  })

  it('starts ticked once chosen', () => {
    setOptionalQuestionsHidden(true)
    renderSection('site-background', mixedQuestions)
    expect(screen.getByRole('checkbox', { name: hideOptionalQuestions })).toBeChecked()
    expect(screen.getByText('Optional question')).not.toBeVisible()
  })

  it('comes after Return, Previous and Next in a registration section', () => {
    renderSection('site-background', mixedQuestions)
    const next = screen.getByRole('link', { name: language.questionNav.nextSection })
    const checkbox = screen.getByRole('checkbox', { name: hideOptionalQuestions })
    expect(next.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is offered in monitoring sections too', () => {
    renderSection('ecological-status-and-outcomes', mixedQuestions)
    expect(screen.getByRole('checkbox', { name: hideOptionalQuestions })).toBeInTheDocument()
  })

  describe('in a section without mandatory questions', () => {
    it('says how many are left and links the next section that has one', async () => {
      registrationAnswers = [
        { question_id: '1.1a', answer_value: '2026-01-01' },
        { question_id: '1.1b', answer_value: false },
        { question_id: '1.2', answer_value: [{ properties: { country: 'Kenya' } }] },
        { question_id: '3.1', answer_value: { selectedValues: ['Restore habitat'] } },
        { question_id: '3.2', answer_value: { selectedValues: ['Tourism'] } }
      ]
      setOptionalQuestionsHidden(true)
      renderSection('pre-restoration-assessment', optionalQuestions)

      expect(screen.getByText('Optional question')).not.toBeVisible()
      const note = await screen.findByRole('status')
      expect(note).toBeVisible()
      await waitFor(() =>
        expect(note).toHaveTextContent(
          `${noMandatoryQuestions} 3 mandatory questions are left to complete the site. The next one is in Site Interventions.`
        )
      )
      expect(screen.getByRole('link', { name: 'Site Interventions' })).toHaveAttribute(
        'href',
        '/sites/42/form/site-interventions'
      )
    })

    it('goes back to the first unanswered one when none is after this section', async () => {
      registrationAnswers = [{ question_id: '6.2', answer_value: { selectedValues: ['None'] } }]
      setOptionalQuestionsHidden(true)
      renderSection('costs', optionalQuestions)

      expect(
        await screen.findByRole('link', { name: 'Site Details and Location' })
      ).toHaveAttribute('href', '/sites/42/form/project-details')
    })

    it('says so when every mandatory question is answered', async () => {
      registrationAnswers = [
        { question_id: '1.1a', answer_value: '2026-01-01' },
        { question_id: '1.1b', answer_value: false },
        { question_id: '1.2', answer_value: [{ properties: { country: 'Kenya' } }] },
        { question_id: '3.1', answer_value: { selectedValues: ['Restore habitat'] } },
        { question_id: '3.2', answer_value: { selectedValues: ['Tourism'] } },
        { question_id: '6.2', answer_value: { selectedValues: ['None'] } },
        { question_id: '6.4', answer_value: { selectedValues: ['Patrols'] } }
      ]
      setOptionalQuestionsHidden(true)
      renderSection('costs', optionalQuestions)

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          `${noMandatoryQuestions} ${allMandatoryAnswered}`
        )
      )
    })

    it('hides the optional 5.6 additional notes of Pre-Restoration Assessment', async () => {
      pathname = '/sites/42/form/pre-restoration-assessment'
      setOptionalQuestionsHidden(true)
      function Wrapper({ children }: { children: ReactNode }) {
        const form = useForm<RegistrationFormValues>({ defaultValues })
        return <FormProvider {...form}>{children}</FormProvider>
      }
      render(
        <QueryClientProvider client={new QueryClient()}>
          <NavigationBlockerProvider>
            <Wrapper>
              <PreRestorationAssessmentForm />
            </Wrapper>
          </NavigationBlockerProvider>
        </QueryClientProvider>
      )

      const notes = await screen.findByRole('textbox', {
        name: preRestorationAssessment.additionalNotes.question,
        hidden: true
      })
      expect(notes).not.toBeVisible()
    })

    it('shows no note while questions are shown', () => {
      renderSection('costs', optionalQuestions)
      expect(screen.getByText('Optional question')).toBeVisible()
      expect(screen.getByText(noMandatoryQuestions, { exact: false })).not.toBeVisible()
    })
  })
})
