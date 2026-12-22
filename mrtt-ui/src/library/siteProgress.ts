import { isEmpty, isTrue } from '@/forms/schemas/fields'
import { hasInterventionDuration } from '@/forms/schemas/siteInterventions'
import type { RegistrationAnswer } from '@/types/api'

type Answers = Map<string, unknown>

type RequiredQuestion = {
  questionId: string
  /** Counts only when this returns true, e.g. the end date only when the project has one. */
  appliesWhen?: (answers: Answers) => boolean
  /** Replaces `isAnswered` for answers that hold several parts, e.g. a start and an end date. */
  isAnswered?: (value: unknown) => boolean
}

const hasBothDates = (value: unknown) => {
  const { startDate, endDate } = (value ?? {}) as { startDate?: unknown; endDate?: unknown }
  return !isEmpty(startDate) && !isEmpty(endDate)
}

// The registration and intervention questions marked as required (asterisk) in the forms.
// Monitoring forms don't count. The API's site `completed` flag must use the same list.
export const REQUIRED_QUESTIONS: RequiredQuestion[] = [
  { questionId: '1.1a' }, // Project start date
  { questionId: '1.1b' }, // Does the project have an end date?
  { questionId: '1.1c', appliesWhen: (answers) => isTrue(answers.get('1.1b')) }, // End date
  { questionId: '1.2' }, // Countries
  { questionId: '3.1' }, // Ecological aims
  { questionId: '3.2' }, // Socio-economic aims
  { questionId: '6.2' }, // Biophysical interventions
  {
    questionId: '6.2a', // Duration of the biophysical interventions: start and end date
    appliesWhen: (answers) => hasInterventionDuration(answers.get('6.2')),
    isAnswered: hasBothDates
  },
  { questionId: '6.4' } // Other activities implemented
]

const isFilledText = (value: unknown) => typeof value === 'string' && value.trim() !== ''

/** Whether a saved answer holds something; `false` is an answer, empty lists are not. */
export const isAnswered = (value: unknown): boolean => {
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return isFilledText(value)
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object' && 'selectedValues' in value) {
    // Multi-selects with an "Other" text box.
    const { selectedValues, otherValue } = value as {
      selectedValues?: unknown
      otherValue?: unknown
    }
    return (Array.isArray(selectedValues) && selectedValues.length > 0) || isFilledText(otherValue)
  }
  return true
}

export type SiteProgress = {
  answered: number
  total: number
  /** 0 to 100, rounded down so a site shows 100% only when it is complete. */
  percent: number
  completed: boolean
  /** Ids of the required questions still to answer, in form order. */
  unanswered: string[]
}

/** How many of the site's required questions are answered. */
export const getSiteProgress = (registrationAnswers: RegistrationAnswer[]): SiteProgress => {
  const answers: Answers = new Map(
    registrationAnswers.map(({ question_id, answer_value }) => [question_id, answer_value])
  )
  const applicable = REQUIRED_QUESTIONS.filter(({ appliesWhen }) => appliesWhen?.(answers) ?? true)
  const unanswered = applicable
    .filter((question) => !(question.isAnswered ?? isAnswered)(answers.get(question.questionId)))
    .map(({ questionId }) => questionId)
  const total = applicable.length
  const answered = total - unanswered.length
  return {
    answered,
    total,
    percent: Math.floor((answered / total) * 100),
    completed: answered === total,
    unanswered
  }
}
