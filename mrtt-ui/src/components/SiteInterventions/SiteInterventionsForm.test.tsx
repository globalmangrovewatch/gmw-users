import '@testing-library/jest-dom'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useFormContext, type UseFormReturn } from 'react-hook-form'

import FormWrapperProvider from '@/components/FormWrapper/FormWrapperProvider'
import type { RegistrationFormValues } from '@/forms/schemas'

import SiteInterventionsForm from './SiteInterventionsForm'

// QuestionNav holds the Save button; here it only hands the form out so the test can validate.
const formRef = { current: null as UseFormReturn<RegistrationFormValues> | null }
vi.mock('@/components/QuestionNav', () => ({
  default: function QuestionNavStub() {
    formRef.current = useFormContext<RegistrationFormValues>()
    return null
  }
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/sites/42/form/site-interventions' }))

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

const renderForm = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FormWrapperProvider>
        <SiteInterventionsForm />
      </FormWrapperProvider>
    </QueryClientProvider>
  )

// jsdom lacks the layout APIs Base UI's floating popups call.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
})

describe('SiteInterventionsForm', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        jsonResponse(url.includes('answers') ? [] : { site_name: 'Test site' })
      )
    )
  })

  afterEach(() => vi.unstubAllGlobals())

  it('shows the banner and the inline error when a required checkbox group is empty', async () => {
    renderForm()
    await screen.findByText(/^6\.2 /)

    // What Save does: validate only this section's questions.
    let isValid: boolean | undefined
    await act(async () => {
      isValid = await formRef.current?.trigger('biophysicalInterventionsUsed')
    })

    expect(isValid).toBe(false)
    expect(screen.getByText('The form was not saved')).toBeInTheDocument()
    expect(screen.getByText('Please select at least one item.')).toBeInTheDocument()
  })

  it('removes a 6.2a date error as soon as the date is picked', async () => {
    const user = userEvent.setup()
    renderForm()
    await screen.findByText(/^6\.2a /)

    await act(async () => {
      await formRef.current?.trigger('biophysicalInterventionDuration')
    })
    expect(screen.getByText('Select a start date')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Intervention start date' }))
    const calendar = await screen.findByRole('dialog')
    await user.click(
      within(calendar).getAllByRole('button', { name: /\d{1,2}(st|nd|rd|th), \d{4}/ })[0]
    )
    await user.click(within(calendar).getByRole('button', { name: 'OK' }))

    await waitFor(() => expect(screen.queryByText('Select a start date')).not.toBeInTheDocument())
    expect(screen.getByText('Select an end date')).toBeInTheDocument()
  })
})
