import { findMonitoringDataItem, findRegistrationDataItem } from '@/library/findDataItems'
import getOptionsValuesAndLabels from '@/library/getOptionsValuesAndLabels'

describe('findRegistrationDataItem', () => {
  const answers = [
    { question_id: '1.2', answer_value: ['Angola'] },
    { question_id: '2.1', answer_value: [] }
  ]

  it('returns the answer for the question', () => {
    expect(findRegistrationDataItem(answers, '1.2')).toEqual(['Angola'])
  })

  it('returns falsy answers as they are', () => {
    expect(findRegistrationDataItem(answers, '2.1')).toEqual([])
  })

  it('returns undefined for an unanswered question', () => {
    expect(findRegistrationDataItem(answers, '9.9')).toBeUndefined()
  })

  it('returns undefined before the answers have loaded', () => {
    expect(findRegistrationDataItem(undefined, '1.2')).toBeUndefined()
  })
})

describe('findMonitoringDataItem', () => {
  const monitoringForm = {
    form_type: 'ecologicalStatusAndOutcomes',
    answers: [{ question_id: '10.6', answer_value: 80 }]
  }

  it('returns the answer from the monitoring form answers', () => {
    expect(findMonitoringDataItem(monitoringForm, '10.6')).toBe(80)
  })

  it('returns undefined for an unanswered question', () => {
    expect(findMonitoringDataItem(monitoringForm, '10.7')).toBeUndefined()
  })

  it.each([
    ['no form', undefined],
    ['no answers', {}]
  ])('returns undefined with %s', (_label, value) => {
    expect(findMonitoringDataItem(value, '10.6')).toBeUndefined()
  })
})

describe('getOptionsValuesAndLabels', () => {
  it('uses each answer as both label and value', () => {
    expect(getOptionsValuesAndLabels(['Yes', 'No'])).toEqual([
      { label: 'Yes', value: 'Yes' },
      { label: 'No', value: 'No' }
    ])
  })

  it('returns an empty list for no answers', () => {
    expect(getOptionsValuesAndLabels([])).toEqual([])
  })
})
