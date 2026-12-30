import { zodResolver } from '@hookform/resolvers/zod'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, type ReactNode } from 'react'
import { FormProvider, useForm, useFormContext, type DefaultValues } from 'react-hook-form'

import CausesOfDeclineForm from '@/components/CausesOfDeclineForm'
import CostsForm from '@/components/Costs/CostsForm'
import PreRestorationAssessmentForm from '@/components/PreRestorationAssessment/PreRestorationAssessmentForm'
import ProjectDetailsForm from '@/components/ProjectDetailsForm'
import SiteInterventionsForm from '@/components/SiteInterventions/SiteInterventionsForm'
import RestorationAimsForm from '@/components/RestorationAimsForm/RestorationAimsForm'
import {
  causesOfDecline,
  preRestorationAssessment,
  projectDetails,
  restorationAims
} from '@/data/questions'
import { registrationSchema, type RegistrationFormValues } from '@/forms/schemas'
import language from '@/language'

vi.mock('@/components/QuestionNav', () => ({ default: () => null }))
let pathname = '/sites/42/form/a-section'
vi.mock('next/navigation', () => ({
  // The params the page was rendered with. Offline, the service worker can serve a page cached
  // for another site, so the forms must take the site from the URL instead.
  useParams: () => ({ siteId: '42' }),
  usePathname: () => pathname
}))
// The site area map needs WebGL; these tests are about the questions around it.
vi.mock('next/dynamic', () => ({ default: () => () => null }))
// Species come from the API stub below; the fallback lists would only add checkboxes.
vi.mock('@/data/mangroveSpeciesPerCountry', () => ({ fallbackSpeciesByIso: {} }))

// `GET /locations` and `GET /species`: Indonesia's species aren't first alphabetically, so the
// lists below show they are ordered by country.
const locations = [
  { id: 1, iso: 'IDN', location_type: 'country' },
  { id: 2, iso: 'KEN', location_type: 'country' }
]
const apiSpecies = [
  { scientific_name: 'Avicennia marina', location_ids: [2] },
  { scientific_name: 'Rhizophora apiculata', location_ids: [1] },
  { scientific_name: 'Sonneratia alba', location_ids: [1] }
]
const indonesiaFirst = ['Rhizophora apiculata', 'Sonneratia alba', 'Avicennia marina']
const indonesia = [{ properties: { country: 'Indonesia' } }]

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

const notRendered = () => {
  throw new Error('form not rendered')
}
let formValues: () => RegistrationFormValues = notRendered
let validateForm: () => Promise<boolean> = notRendered
let setFormValue: ReturnType<typeof useFormContext<RegistrationFormValues>>['setValue'] =
  notRendered

function ExposeValues() {
  const { getValues, trigger, setValue } = useFormContext<RegistrationFormValues>()
  useEffect(() => {
    formValues = getValues
    validateForm = () => trigger()
    setFormValue = setValue
  }, [getValues, trigger, setValue])
  return null
}

/** A species list's options in order (each item's first checkbox; 6.2b nests more under it). */
const listedSpecies = (listLabelId: string) => {
  const list = document.querySelector<HTMLElement>(`ul[aria-labelledby='${listLabelId}']`)
  if (!list) throw new Error(`No list labelled by ${listLabelId}`)
  return within(list)
    .getAllByRole('listitem')
    .map((item) => within(item).getAllByRole('checkbox')[0]!)
    .map((checkbox) => ({
      name: checkbox.closest('label')?.textContent ?? '',
      checked: checkbox.getAttribute('aria-checked') === 'true'
    }))
}

const renderSection = (
  section: ReactNode,
  defaultValues: DefaultValues<RegistrationFormValues> = {},
  // Validate with the app's schema (as FormWrapperProvider does), for tests that check messages.
  { validate = false } = {}
) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    const form = useForm<RegistrationFormValues>({
      resolver: validate ? zodResolver(registrationSchema) : undefined,
      defaultValues
    })
    return (
      <FormProvider {...form}>
        <ExposeValues />
        {children}
      </FormProvider>
    )
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <Wrapper>{section}</Wrapper>
    </QueryClientProvider>
  )
}

describe('section forms', () => {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>()
  // Registration answers the API returns for the site.
  let answers: { question_id: string; answer_value: unknown }[] = []

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockImplementation(async (url) => {
      if (url.endsWith('/registration_intervention_answers')) return jsonResponse(answers)
      if (url.endsWith('/species')) return jsonResponse({ data: apiSpecies })
      if (url.endsWith('/locations')) return jsonResponse({ data: locations })
      return jsonResponse({ site_name: 'Test site' })
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
    answers = []
    pathname = '/sites/42/form/a-section'
  })

  it('loads the site in the URL, not the one the cached page was rendered with', async () => {
    pathname = '/sites/77/form/project-details'
    renderSection(<ProjectDetailsForm />)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Test site - 77' })
    ).toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContainEqual(
      expect.stringContaining('/sites/42/')
    )
  })

  describe('ProjectDetailsForm', () => {
    it('shows the section title with the site name and id', async () => {
      renderSection(<ProjectDetailsForm />)

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: language.pages.siteQuestionsOverview.formName.siteDetails
        })
      ).toBeInTheDocument()
      expect(
        await screen.findByRole('heading', { level: 2, name: 'Test site - 42' })
      ).toBeInTheDocument()
    })

    it('asks for an end date only once "Yes" is picked, and stores a boolean', async () => {
      const user = userEvent.setup()
      renderSection(<ProjectDetailsForm />, { hasProjectEndDate: false })

      expect(screen.queryByText(projectDetails.projectEndDate.question)).not.toBeInTheDocument()

      await user.click(screen.getByRole('radio', { name: 'Yes' }))

      expect(await screen.findByText(projectDetails.projectEndDate.question)).toBeInTheDocument()
      expect(formValues().hasProjectEndDate).toBe(true)
    })

    it('stores the picked countries as their GeoJSON features', async () => {
      const user = userEvent.setup()
      renderSection(<ProjectDetailsForm />)

      const input = screen.getByRole('combobox', {
        name: new RegExp(projectDetails.countries.question.slice(0, 20))
      })
      await user.type(input, 'Indones')
      await user.click(await screen.findByRole('option', { name: 'Indonesia' }))

      expect(await screen.findByRole('button', { name: 'Remove Indonesia' })).toBeInTheDocument()
      await waitFor(() =>
        expect(formValues().countries?.map((c) => c.properties?.country)).toEqual(['Indonesia'])
      )
    })
  })

  describe('RestorationAimsForm', () => {
    it('warns once per question when Site background has no stakeholders', async () => {
      renderSection(<RestorationAimsForm />)

      expect(
        await screen.findAllByText(language.pages.restorationAims.missingStakeholdersWarning)
      ).toHaveLength(3)
    })

    it('asks each stakeholder how they benefit from a checked aim', async () => {
      const user = userEvent.setup()
      const aim = restorationAims.ecologicalAims.options[0]
      renderSection(<RestorationAimsForm />, {
        stakeholders: [{ stakeholderType: 'Local leaders', stakeholderName: 'Jane Doe' }]
      })

      await user.click(await screen.findByRole('checkbox', { name: aim }))

      expect(
        screen.queryByText(language.pages.restorationAims.missingStakeholdersWarning)
      ).not.toBeInTheDocument()
      expect(
        screen.getByText(restorationAims.nestedStakeholderBenefitsRanking.question)
      ).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Local leaders (Jane Doe)' })).toBeInTheDocument()
      expect(formValues().ecologicalAims?.selectedValues).toEqual([aim])
    })
  })
  describe('CausesOfDeclineForm', () => {
    it('shows saved causes as checked and asks their magnitude of impact', async () => {
      answers = [
        { question_id: '4.1', answer_value: 'true' },
        {
          question_id: '4.2',
          answer_value: [
            {
              mainCauseLabel: 'Residential & commercial development',
              mainCauseAnswers: [{ mainCauseAnswer: 'Land reclamation', levelOfDegradation: '' }]
            }
          ]
        }
      ]
      renderSection(<CausesOfDeclineForm />)

      expect(await screen.findByRole('checkbox', { name: 'Land reclamation' })).toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'Housing & urban areas' })).not.toBeChecked()
      expect(screen.getByText(causesOfDecline.levelsOfDegradation.question)).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Land reclamation' })).toBeInTheDocument()
    })

    it('adds and removes a sub cause answer when its checkbox changes', async () => {
      const user = userEvent.setup()
      renderSection(<CausesOfDeclineForm />, { lossKnown: 'false' })

      await user.click(screen.getByRole('radio', { name: 'Yes' }))
      const rice = await screen.findByRole('checkbox', { name: 'Rice' })
      await user.click(rice)

      expect(rice).toBeChecked()
      expect(formValues().causesOfDecline).toEqual([
        {
          mainCauseLabel: 'Agriculture & aquaculture',
          subCauses: [
            {
              subCauseLabel: 'Annual & perennial non-timber crops',
              subCauseAnswers: [{ subCauseAnswer: 'Rice', levelOfDegradation: '' }]
            }
          ]
        }
      ])

      await user.click(rice)
      expect(formValues().causesOfDecline).toEqual([])
      expect(
        screen.queryByText(causesOfDecline.levelsOfDegradation.question)
      ).not.toBeInTheDocument()
    })
  })

  describe('PreRestorationAssessmentForm', () => {
    it('ends with the 5.6 additional notes, shown whatever 5.3 says, and stores the text', async () => {
      const user = userEvent.setup()
      renderSection(<PreRestorationAssessmentForm />)

      const notes = await screen.findByRole('textbox', {
        name: preRestorationAssessment.additionalNotes.question
      })
      expect(notes.tagName).toBe('TEXTAREA')
      const questions = notes.closest('form')!.querySelectorAll('[data-slot="form-question"]')
      expect(questions[questions.length - 1]).toContainElement(notes)

      await user.type(notes, 'Access only at low tide')
      expect(formValues().additionalNotes).toBe('Access only at low tide')
    })

    it('loads the saved 5.6 additional notes', async () => {
      answers = [{ question_id: '5.6', answer_value: 'Bring a boat' }]
      renderSection(<PreRestorationAssessmentForm />)

      expect(
        await screen.findByRole('textbox', {
          name: preRestorationAssessment.additionalNotes.question
        })
      ).toHaveValue('Bring a boat')
    })

    it('lists the default measurements and the site countries’ species once assessed', async () => {
      const user = userEvent.setup()
      answers = [
        { question_id: '1.2', answer_value: indonesia },
        { question_id: '5.3', answer_value: 'Yes' }
      ]
      renderSection(<PreRestorationAssessmentForm />)

      expect(await screen.findByLabelText('Tidal range (cm)')).toBeInTheDocument()
      expect(formValues().physicalMeasurementsTaken).toHaveLength(8)

      const speciesName = indonesiaFirst[0]!
      await user.click(await screen.findByRole('checkbox', { name: speciesName }))
      expect(listedSpecies('mangrove-species-present-label').map((s) => s.name)).toEqual(
        indonesiaFirst
      )

      expect(formValues().mangroveSpeciesPresent).toEqual([speciesName])
      expect(
        screen.getByText(preRestorationAssessment.speciesComposition.question)
      ).toBeInTheDocument()
      expect(
        screen.getByLabelText(speciesName, { selector: 'input:not([type=checkbox])' })
      ).toBeInTheDocument()
    })

    it('removes a measurement row after confirming', async () => {
      const user = userEvent.setup()
      answers = [{ question_id: '5.3', answer_value: 'Yes' }]
      renderSection(<PreRestorationAssessmentForm />)

      await user.click(await screen.findByRole('button', { name: /Tidal range \(cm\)/ }))
      await user.click(
        await screen.findByRole('button', { name: language.form.tabularDeletePrompt.buttonText })
      )

      await waitFor(() =>
        expect(screen.queryByLabelText('Tidal range (cm)')).not.toBeInTheDocument()
      )
      expect(formValues().physicalMeasurementsTaken).toHaveLength(7)
    })
  })
  describe('SiteInterventionsForm', () => {
    const species = indonesiaFirst[0]!

    it('loads saved stakeholders, species used and associated species', async () => {
      answers = [
        { question_id: '1.2', answer_value: [{ properties: { country: 'Indonesia' } }] },
        {
          question_id: '6.1',
          answer_value: [
            { stakeholder: 'Local community representatives', stakeholderType: 'Paid' }
          ]
        },
        { question_id: '6.2', answer_value: { selectedValues: ['Planting'] } },
        {
          question_id: '6.2b',
          answer_value: [
            {
              type: species,
              seed: { checked: true, source: ['From a nursery'], count: 40 },
              propagule: { checked: false, source: [], count: 0 }
            }
          ]
        },
        {
          question_id: '6.2c',
          answer_value: [
            { type: 'Nipa palm', count: 12, source: 'Wild', purpose: { purpose: 'Source of food' } }
          ]
        }
      ]
      renderSection(<SiteInterventionsForm />)

      expect(
        await screen.findByRole('checkbox', { name: 'Local community representatives' })
      ).toBeChecked()
      expect(await screen.findByRole('checkbox', { name: species })).toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'Seedling' })).toBeChecked()
      expect(screen.getByRole('button', { name: 'Remove From a nursery' })).toBeInTheDocument()
      expect(screen.getByLabelText('Seedling count')).toHaveValue('40')
      expect(screen.getByText('Nipa palm')).toBeInTheDocument()
      expect(screen.getByLabelText('Count')).toHaveValue('12')
    })

    it('lists the site countries’ species first, and keeps ticked species when they change', async () => {
      answers = [
        { question_id: '1.2', answer_value: indonesia },
        { question_id: '6.2', answer_value: { selectedValues: ['Planting'] } },
        {
          question_id: '6.2b',
          answer_value: [
            {
              type: 'Avicennia marina',
              seed: { checked: true, source: [], count: 0 },
              propagule: { checked: false, source: [], count: 0 }
            }
          ]
        }
      ]
      renderSection(<SiteInterventionsForm />)

      expect(await screen.findByRole('checkbox', { name: 'Avicennia marina' })).toBeChecked()
      expect(listedSpecies('mangrove-species-used-label')).toEqual([
        { name: 'Rhizophora apiculata', checked: false },
        { name: 'Sonneratia alba', checked: false },
        { name: 'Avicennia marina', checked: true }
      ])

      // Site details now says Kenya, whose species is the one already ticked.
      act(() => setFormValue('countries', [{ properties: { country: 'Kenya' } }]))

      await waitFor(() =>
        expect(listedSpecies('mangrove-species-used-label')).toEqual([
          { name: 'Avicennia marina', checked: true },
          { name: 'Rhizophora apiculata', checked: false },
          { name: 'Sonneratia alba', checked: false }
        ])
      )
      expect(formValues().mangroveSpeciesUsed?.map((used) => used.type)).toEqual([
        'Avicennia marina'
      ])
    })

    it('adds a species used and an associated species row', async () => {
      const user = userEvent.setup()
      answers = [
        { question_id: '1.2', answer_value: [{ properties: { country: 'Indonesia' } }] },
        { question_id: '6.2', answer_value: { selectedValues: ['Planting'] } }
      ]
      renderSection(<SiteInterventionsForm />)

      await user.click(await screen.findByRole('checkbox', { name: species }))
      await user.click(screen.getByRole('checkbox', { name: 'Propagule' }))
      expect(formValues().mangroveSpeciesUsed).toEqual([
        {
          type: species,
          seed: { checked: false, source: [], count: 0 },
          propagule: { checked: true, source: [], count: 0 }
        }
      ])

      await user.click(screen.getByRole('button', { name: '+ Add measurement row' }))
      await user.type(screen.getByLabelText('Species name'), 'Nipa palm')
      await user.type(screen.getByLabelText('Number'), '3')
      await user.click(screen.getByRole('combobox', { name: 'Source' }))
      await user.click(await screen.findByRole('option', { name: 'Wild' }))
      await user.click(screen.getByRole('combobox', { name: 'Purpose' }))
      await user.click(await screen.findByRole('option', { name: 'Coastal defence' }))
      await user.click(screen.getByRole('button', { name: language.buttons.save }))

      expect(formValues().mangroveAssociatedSpecies).toEqual([
        {
          type: 'Nipa palm',
          count: '3',
          source: 'Wild',
          purpose: { purpose: 'Coastal defence', other: '' }
        }
      ])
      expect(await screen.findByText('Nipa palm')).toBeInTheDocument()
    })

    it('shows the associated species count error under the list', async () => {
      answers = [
        { question_id: '1.2', answer_value: [{ properties: { country: 'Indonesia' } }] },
        { question_id: '6.2', answer_value: { selectedValues: ['Planting'] } },
        {
          question_id: '6.2c',
          answer_value: [
            { type: 'Nipa palm', count: -1, source: 'Wild', purpose: { purpose: 'Source of food' } }
          ]
        }
      ]
      renderSection(<SiteInterventionsForm />, {}, { validate: true })
      await waitFor(() => expect(screen.getByLabelText('Count')).toHaveValue('-1'))

      await act(() => validateForm())

      expect(
        await screen.findByText(`Nipa palm: ${language.form.error.notNegative}`)
      ).toBeInTheDocument()
    })
  })

  describe('CostsForm', () => {
    const monetary = { question_id: '7.1', answer_value: { selectedValues: ['Monetary'] } }

    it('starts the breakdown and the split from the default costs and the site interventions', async () => {
      answers = [
        monetary,
        { question_id: '6.2', answer_value: { selectedValues: ['Planting', 'None'] } },
        {
          question_id: '6.4',
          answer_value: {
            selectedValues: ['Community outreach'],
            isOtherChecked: true,
            otherValue: 'Beach clean-up'
          }
        }
      ]
      renderSection(<CostsForm />)

      expect(await screen.findByLabelText('Monitoring: cost')).toHaveValue('0')
      expect(formValues().breakdownOfCost).toHaveLength(6)
      expect(formValues().percentageSplitOfActivities).toEqual([
        { intervention: 'Planting' },
        { intervention: 'Community outreach' },
        { intervention: 'Beach clean-up' }
      ])
      expect(screen.getByLabelText('Beach clean-up')).toBeInTheDocument()
    })

    it('warns when there are no interventions to split, and when the breakdown exceeds the total', async () => {
      const user = userEvent.setup()
      answers = [monetary, { question_id: '7.4', answer_value: { cost: 100, currency: 'USD' } }]
      renderSection(<CostsForm />)

      expect(
        await screen.findByText(language.pages.costs.missingInterventionsWarning)
      ).toBeInTheDocument()
      const breakdownMessage = 'Breakdown of activities must not exceed total cost in 7.4'
      expect(screen.queryByText(breakdownMessage)).not.toBeInTheDocument()

      await user.clear(screen.getByLabelText('Monitoring: cost'))
      await user.type(screen.getByLabelText('Monitoring: cost'), '150')

      expect(screen.getByText('Total: 150')).toBeInTheDocument()
      expect(screen.getByText(breakdownMessage)).toBeInTheDocument()
    })

    it('adds a funder through the add row and removes it after confirming', async () => {
      const user = userEvent.setup()
      answers = [monetary]
      renderSection(<CostsForm />)

      await user.click(await screen.findByRole('button', { name: '+ Add measurement row' }))
      await user.type(screen.getByLabelText('Funder Name'), 'Mangrove Fund')
      await user.click(screen.getByRole('combobox', { name: 'Funder Type' }))
      await user.click(await screen.findByRole('option', { name: 'Ecotourists' }))
      await user.type(screen.getByLabelText('Percentage'), '40')
      await user.click(screen.getByRole('button', { name: language.buttons.save }))

      expect(formValues().projectFunderNames).toEqual([
        { funderName: 'Mangrove Fund', funderType: 'Ecotourists', percentage: '40' }
      ])
      expect(screen.getByLabelText('Mangrove Fund: percentage')).toHaveValue('40')

      const deleteLabel = `${language.form.tabularDeletePrompt.title}Mangrove Fund`
      await user.click(screen.getByRole('button', { name: deleteLabel }))
      await user.click(
        await screen.findByRole('button', { name: language.form.tabularDeletePrompt.buttonText })
      )
      expect(formValues().projectFunderNames).toEqual([])
    })
  })
})
