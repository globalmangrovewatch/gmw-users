import { getSiteProgress, isAnswered } from '@/library/siteProgress'

const complete = [
  { question_id: '1.1a', answer_value: '2026-01-01' },
  { question_id: '1.1b', answer_value: false },
  { question_id: '1.2', answer_value: [{ properties: { country: 'Kenya' } }] },
  { question_id: '3.1', answer_value: { selectedValues: ['Restore habitat'] } },
  { question_id: '3.2', answer_value: { selectedValues: [], otherValue: 'Tourism' } },
  { question_id: '6.2', answer_value: { selectedValues: ['Planting'] } },
  { question_id: '6.2a', answer_value: { startDate: '2026-02-01', endDate: '2026-06-01' } },
  { question_id: '6.4', answer_value: { selectedValues: ['Patrols'] } }
]

describe('isAnswered', () => {
  it('treats empty values as unanswered and false as an answer', () => {
    expect(isAnswered(undefined)).toBe(false)
    expect(isAnswered(null)).toBe(false)
    expect(isAnswered('  ')).toBe(false)
    expect(isAnswered([])).toBe(false)
    expect(isAnswered({ selectedValues: [], otherValue: '' })).toBe(false)
    expect(isAnswered(false)).toBe(true)
    expect(isAnswered({ selectedValues: [], otherValue: 'Other' })).toBe(true)
  })
})

describe('getSiteProgress', () => {
  it('is 0% and not completed without answers', () => {
    expect(getSiteProgress([])).toEqual({
      answered: 0,
      total: 8,
      percent: 0,
      completed: false,
      unanswered: ['1.1a', '1.1b', '1.2', '3.1', '3.2', '6.2', '6.2a', '6.4']
    })
  })

  it('is completed when every required question is answered', () => {
    expect(getSiteProgress(complete)).toEqual({
      answered: 8,
      total: 8,
      percent: 100,
      completed: true,
      unanswered: []
    })
  })

  it('also requires the end date when the project has one', () => {
    const withEndDate = complete.map((answer) =>
      answer.question_id === '1.1b' ? { ...answer, answer_value: 'true' } : answer
    )
    expect(getSiteProgress(withEndDate)).toEqual({
      answered: 8,
      total: 9,
      percent: 88,
      completed: false,
      unanswered: ['1.1c']
    })
  })

  it('is completed when the project has an end date and it is answered', () => {
    const withEndDate = [
      ...complete.map((answer) =>
        answer.question_id === '1.1b' ? { ...answer, answer_value: true } : answer
      ),
      { question_id: '1.1c', answer_value: '2027-01-01' }
    ]
    expect(getSiteProgress(withEndDate)).toEqual({
      answered: 9,
      total: 9,
      percent: 100,
      completed: true,
      unanswered: []
    })
  })

  it('needs both intervention dates', () => {
    const startOnly = complete.map((answer) =>
      answer.question_id === '6.2a'
        ? { ...answer, answer_value: { startDate: '2026-02-01', endDate: null } }
        : answer
    )
    expect(getSiteProgress(startOnly)).toMatchObject({
      answered: 7,
      total: 8,
      completed: false,
      unanswered: ['6.2a']
    })
  })

  it('skips the intervention dates when no biophysical interventions were used', () => {
    const none = complete
      .filter((answer) => answer.question_id !== '6.2a')
      .map((answer) =>
        answer.question_id === '6.2'
          ? { ...answer, answer_value: { selectedValues: ['None'] } }
          : answer
      )
    expect(getSiteProgress(none)).toMatchObject({ answered: 7, total: 7, completed: true })
  })

  it('ignores answers to questions that are not required', () => {
    expect(getSiteProgress([{ question_id: '2.1', answer_value: ['Someone'] }]).answered).toBe(0)
  })
})
