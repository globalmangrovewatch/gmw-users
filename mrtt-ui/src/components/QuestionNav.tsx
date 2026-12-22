'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams, usePathname, useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode
} from 'react'
import { useFormContext, type Path } from 'react-hook-form'
import { LuArrowLeft, LuChevronLeft, LuChevronRight } from 'react-icons/lu'

import ButtonSave from '@/components/ButtonSave'
import LoadingIndicatorOverlay from '@/components/LoadingIndicatorOverlay'
import { useNavigationGuard } from '@/components/NavigationBlocker/NavigationBlocker'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { ErrorText, ButtonLinkOutline, Link } from '@/components/ui/typography'
import PRIVACY_VALUES from '@/constants/privacyValues'
import SECTION_NAMES, {
  FORM_NAMES_DICTIONARY_INTERVENTIONS,
  SECTION_NAMES_DICTIONARY_INTERVENTIONS,
  SECTION_NAMES_DICTIONARY_MONITORS
} from '@/constants/sectionNames'
import { isSectionKey, questionMapping } from '@/data/questionMapping'
import language from '@/language'
import { cn } from '@/lib/cn'
import { todayUtcIsoDay } from '@/lib/dates'
import { setOptionalQuestionsHidden, useOptionalQuestionsHidden } from '@/lib/hideOptionalQuestions'
import { useGetMonitorsForms } from '@/library/question-mapped-form/monitors'
import { useGetSectionTarget } from '@/library/question-mapped-form/sections-hook'
import { setLoadedValue, useHasUnsavedChanges } from '@/library/question-mapped-form/loadedValues'
import { useSaveRegistrationSection } from '@/library/question-mapped-form/useInitializeQuestionMappedForm'
import { getSiteProgress } from '@/library/siteProgress'
import useMonitoringFormId from '@/library/useMonitoringFormId'
import { siteQueries, useUpdateSite } from '@/queries/sites'
import type { Privacy } from '@/types/api'

const componentLanguage = language.questionNav

type SectionName = (typeof SECTION_NAMES)[number]

const MONITOR_DATE_FIELDS: Partial<Record<string, string>> = {
  'management-status-and-effectiveness': 'dateOfAssessment',
  'socioeconomic-and-governance-status': 'dateOfOutcomesAssessment',
  'ecological-status-and-outcomes': 'dateOfEcologicalMonitoring'
}

// 8.1 and 9.1: a new form starts without a date, so the user has to pick one before it can be
// saved, and leaving with unsaved changes asks to save or discard them first.
const SECTIONS_WITH_BLANK_NEW_DATE_AND_SAVE_PROMPT = new Set([
  'management-status-and-effectiveness',
  'socioeconomic-and-governance-status'
])

const privacyItems = [
  { label: language.sectionPrivacy.private, value: PRIVACY_VALUES.private },
  { label: language.sectionPrivacy.public, value: PRIVACY_VALUES.public }
]

const isPrivacy = (value: string | null): value is Privacy =>
  value === PRIVACY_VALUES.private || value === PRIVACY_VALUES.public

const isRegistrationSection = (
  section: string | undefined
): section is keyof typeof SECTION_NAMES_DICTIONARY_INTERVENTIONS =>
  !!section && section in SECTION_NAMES_DICTIONARY_INTERVENTIONS

/** The registration section a required question is in: 6.2a is in the 6th section. */
const sectionOfQuestion = (questionId: string) => SECTION_NAMES[Number.parseInt(questionId) - 1]

const navLinkClassName = 'gap-1.25 px-3.75 text-[15px] [&_svg]:size-5'
const navButtonTextClassName = 'whitespace-nowrap max-[1080px]:hidden'

type QuestionNavProps = Omit<ComponentProps<'div'>, 'children'> & {
  currentSection: SectionName
  isFormSaving: boolean
  isFormSaveError: boolean
}

/**
 * Sticky bar above a section form: back to the site, previous/next section (registration
 * sections only), privacy and save; below them hide non-mandatory questions.
 */
function QuestionNav({
  isFormSaving,
  isFormSaveError,
  currentSection,
  className,
  ...props
}: QuestionNavProps) {
  const [isPrivacySaveError, setIsPrivacySaveError] = useState(false)
  const { siteId } = useParams<{ siteId: string }>()
  const monitorIdUrl = useMonitoringFormId()
  const currentSectionNameIndex = SECTION_NAMES.indexOf(currentSection)
  const isFormPrivacyDisabled = currentSection === 'project-details'
  const nextSection = SECTION_NAMES[currentSectionNameIndex + 1]
  const previousSection = SECTION_NAMES[currentSectionNameIndex - 1]
  const sectionIdForApi = currentSectionNameIndex + 1
  const form = useFormContext()
  const router = useRouter()
  const pathname = usePathname()
  const areOptionalQuestionsHidden = useOptionalQuestionsHidden()
  const navRef = useRef<HTMLDivElement>(null)

  // The section controls wrap onto more lines when their labels are long (e.g. translated). The
  // question labels stick under the nav, so they get its real height, not --spacing-section-nav.
  useLayoutEffect(() => {
    const nav = navRef.current
    const container = nav?.parentElement
    if (!nav || !container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() =>
      container.style.setProperty('--spacing-section-nav', `${nav.offsetHeight}px`)
    )
    observer.observe(nav)
    return () => {
      observer.disconnect()
      container.style.removeProperty('--spacing-section-nav')
    }
  }, [])

  const pathParts = pathname.split('/').filter(Boolean)
  const sectionFromUrl = monitorIdUrl
    ? pathParts[pathParts.length - 2]
    : pathParts[pathParts.length - 1]
  const sectionTarget = useGetSectionTarget(sectionFromUrl, monitorIdUrl)
  const sectionPayload =
    sectionTarget === 'interventions'
      ? (SECTION_NAMES_DICTIONARY_INTERVENTIONS as Record<string, string | undefined>)[
          sectionFromUrl ?? ''
        ]
      : (SECTION_NAMES_DICTIONARY_MONITORS as Record<string, string | undefined>)[
          sectionFromUrl ?? ''
        ]

  const { save } = useSaveRegistrationSection({
    siteId,
    form,
    section: sectionPayload ?? '',
    // Only null on a URL that isn't a section page, where QuestionNav isn't rendered.
    sectionTarget: sectionTarget ?? 'interventions',
    monitorId: monitorIdUrl
  })

  const { data: monitorForms } = useGetMonitorsForms({
    siteId,
    enabled: sectionTarget === 'monitors'
  })

  useEffect(() => {
    if (sectionTarget !== 'monitors') return

    const dateField = MONITOR_DATE_FIELDS[sectionFromUrl ?? '']
    if (!dateField) return

    if (monitorIdUrl && monitorForms?.length) {
      // The URL id is a string, the API's a number.
      const monitor = monitorForms.find((m) => String(m.id) === monitorIdUrl)
      if (monitor?.monitoring_date) setLoadedValue(form, dateField, monitor.monitoring_date)
    } else if (!monitorIdUrl) {
      const newDate = SECTIONS_WITH_BLANK_NEW_DATE_AND_SAVE_PROMPT.has(sectionFromUrl ?? '')
        ? undefined
        : todayUtcIsoDay()
      setLoadedValue(form, dateField, newDate)
    }
  }, [sectionTarget, sectionFromUrl, monitorIdUrl, monitorForms]) // eslint-disable-line react-hooks/exhaustive-deps

  const hasSavePrompt = SECTIONS_WITH_BLANK_NEW_DATE_AND_SAVE_PROMPT.has(sectionFromUrl ?? '')
  const promptFields = useMemo(
    () =>
      hasSavePrompt && sectionPayload && isSectionKey(sectionPayload)
        ? (Object.keys(questionMapping[sectionPayload]) as Path<Record<string, unknown>>[])
        : [],
    [hasSavePrompt, sectionPayload]
  )
  const hasUnsavedChanges = useHasUnsavedChanges(form, promptFields)

  useNavigationGuard({
    hasUnsavedChanges,
    save: async () => {
      const saved = await save(sectionPayload ?? '')
      if (saved) toast.success('Section saved')
      return saved
    }
  })

  // The API only takes section privacy as part of a PUT with the whole site, so the site is
  // loaded here and sent back in full.
  // https://github.com/globalmangrovewatch/gmw-users/issues/260
  const { data: siteFromApi } = useQuery({ ...siteQueries.detail(siteId), enabled: !!siteId })
  const updateSitePrivacy = useUpdateSite(siteId, { replace: true })
  const isPrivacySaving = updateSitePrivacy.isPending
  // While saving, show the value being saved; otherwise the one the API returned.
  const sectionPrivacy = isPrivacySaving
    ? updateSitePrivacy.variables?.section_data_visibility?.[sectionIdForApi]
    : siteFromApi?.section_data_visibility?.[sectionIdForApi]

  const handleOnPrivacyChange = (privacy: string | null) => {
    setIsPrivacySaveError(false)
    if (siteFromApi && isPrivacy(privacy) && !isFormPrivacyDisabled) {
      updateSitePrivacy.mutate(
        {
          ...siteFromApi,
          section_data_visibility: {
            ...siteFromApi.section_data_visibility,
            [sectionIdForApi]: privacy
          }
        },
        {
          onSuccess: () => toast.success(componentLanguage.privacySavingSuccess),
          onError: () => setIsPrivacySaveError(true)
        }
      )
    } else {
      setIsPrivacySaveError(true)
    }
  }

  const handleInterventionFormSave = async (event: MouseEvent) => {
    event.preventDefault()
    const saved = await save(sectionPayload ?? '')
    if (saved && sectionFromUrl === 'ecological-status-and-outcomes') router.push('/sites')
  }

  const handleNavigateWithSave = useCallback(
    (to: string) => async (event: MouseEvent) => {
      event.preventDefault()
      const saved = await save(sectionPayload ?? '')
      if (!saved) return

      toast.success('Section saved')
      router.push(to)
    },
    [router, save, sectionPayload]
  )

  // Saved answers, for the note shown when hiding leaves the section without questions.
  const { data: registrationAnswers } = useQuery({
    ...siteQueries.registration(siteId),
    enabled: !!siteId && sectionTarget === 'interventions' && areOptionalQuestionsHidden
  })
  const unansweredRequired = registrationAnswers
    ? getSiteProgress(registrationAnswers).unanswered
    : undefined
  // The next section with a required question to answer, else the first one.
  const nextRequiredSection = (() => {
    const sections = (unansweredRequired ?? []).map(sectionOfQuestion)
    return (
      sections.find((section) => SECTION_NAMES.indexOf(section) > currentSectionNameIndex) ??
      sections[0]
    )
  })()

  const overviewHref = `/sites/${siteId}/overview`
  const sectionHref = (section: SectionName | undefined) =>
    section ? `/sites/${siteId}/form/${section}` : undefined
  // Costs ends the registration: its Next saves and goes back to the overview.
  const isLastRegistrationSection = currentSection === 'costs'

  const sectionLink = (href: string | undefined, content: ReactNode) => {
    if (!href) {
      // A Next link can't be disabled: show the same look, not focusable or clickable.
      return (
        <span
          aria-disabled='true'
          className={cn(
            buttonVariants({ variant: 'outline' }),
            navLinkClassName,
            'pointer-events-none opacity-50'
          )}>
          {content}
        </span>
      )
    }
    return (
      <ButtonLinkOutline
        href={href}
        className={navLinkClassName}
        onClick={handleNavigateWithSave(href)}>
        {content}
      </ButtonLinkOutline>
    )
  }

  return (
    <>
      <LoadingIndicatorOverlay isVisible={isPrivacySaving} />
      <div
        ref={navRef}
        data-slot='question-nav'
        // Hides the form's non-mandatory questions: see styles/hide-optional-questions.css.
        data-hide-optional-questions={areOptionalQuestionsHidden || undefined}
        className={cn('sticky top-header z-3 flex flex-col bg-white', className)}
        {...props}>
        <div className='flex flex-col gap-2.5 py-2.5 text-[15px]'>
          {/* Back and previous/next section on the left, privacy and save on the right. When the
              labels are long they wrap: the section buttons stay left, privacy and save right. */}
          <div className='flex flex-wrap items-center gap-2.5'>
            <ButtonLinkOutline href={overviewHref} className={navLinkClassName}>
              <LuArrowLeft className='shrink-0' aria-hidden='true' />
              <span className={navButtonTextClassName}>{componentLanguage.returnToSite}</span>
            </ButtonLinkOutline>
            {/* Monitoring forms are separate entries, not steps: they only go back to the overview. */}
            {sectionTarget === 'monitors' ? null : (
              <div className='flex gap-2.5'>
                {sectionLink(
                  sectionHref(previousSection),
                  <>
                    <LuChevronLeft className='shrink-0' aria-hidden='true' />
                    <span className={navButtonTextClassName}>
                      {componentLanguage.previousSection}
                    </span>
                  </>
                )}
                {sectionLink(
                  isLastRegistrationSection ? overviewHref : sectionHref(nextSection),
                  isLastRegistrationSection ? (
                    // No icon, so the text stays on narrow screens too.
                    <span className='whitespace-nowrap'>
                      {componentLanguage.completeIntervention}
                    </span>
                  ) : (
                    <>
                      <span className={navButtonTextClassName}>
                        {componentLanguage.nextSection}
                      </span>
                      <LuChevronRight className='shrink-0' aria-hidden='true' />
                    </>
                  )
                )}
              </div>
            )}
            {/* The privacy select keeps its own width and the Save button's height. */}
            <div className='ml-auto flex gap-2.5'>
              <Select<string>
                items={privacyItems}
                value={sectionPrivacy ?? null}
                onValueChange={handleOnPrivacyChange}
                disabled={isFormPrivacyDisabled}>
                <SelectTrigger
                  id='form-privacy'
                  aria-label='Section privacy'
                  className='h-auto w-auto min-w-36 self-stretch rounded border-[#009b93] text-[15px] text-[#009b93] uppercase hover:bg-[#009b93] hover:text-white data-disabled:border-[#AFC4C3] data-disabled:bg-page data-disabled:text-[#AFC4C3] data-disabled:opacity-100 data-disabled:hover:bg-page'>
                  <SelectValue
                    placeholder={componentLanguage.privacySelectUndefined}
                    className='data-placeholder:text-current'
                  />
                </SelectTrigger>
                <SelectContent>
                  {privacyItems.map((item) => (
                    <SelectItem key={item.value} value={item.value} className='uppercase'>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ButtonSave isSaving={isFormSaving} onClick={handleInterventionFormSave} />
            </div>
          </div>
          <label className='flex cursor-pointer items-center gap-2 self-end text-base whitespace-nowrap text-text'>
            <Checkbox
              checked={areOptionalQuestionsHidden}
              onCheckedChange={(checked) => setOptionalQuestionsHidden(checked)}
            />
            {componentLanguage.hideOptionalQuestions}
          </label>
        </div>
        {isFormSaveError ? <ErrorText>{language.error.submit}</ErrorText> : null}
        {isPrivacySaveError ? <ErrorText>{componentLanguage.privacySaveError}</ErrorText> : null}
      </div>
      {/* Shown by CSS only while hiding leaves the form without questions. */}
      <Alert data-slot='no-mandatory-questions' variant='info' role='status' className='mt-2.5'>
        <AlertDescription className='text-brand-900'>
          {componentLanguage.noMandatoryQuestions}{' '}
          {unansweredRequired?.length === 0 ? componentLanguage.allMandatoryAnswered : null}
          {unansweredRequired?.length && isRegistrationSection(nextRequiredSection) ? (
            <>
              {componentLanguage.getMandatoryQuestionsLeft(unansweredRequired.length)}{' '}
              <Link
                href={sectionHref(nextRequiredSection) ?? overviewHref}
                onClick={handleNavigateWithSave(sectionHref(nextRequiredSection) ?? overviewHref)}>
                {
                  FORM_NAMES_DICTIONARY_INTERVENTIONS[
                    SECTION_NAMES_DICTIONARY_INTERVENTIONS[nextRequiredSection]
                  ]
                }
              </Link>
              .
            </>
          ) : null}
        </AlertDescription>
      </Alert>
    </>
  )
}

export default QuestionNav
