import { act, renderHook } from '@testing-library/react'
import { useForm } from 'react-hook-form'

import {
  isSameAnswer,
  setLoadedValue,
  useHasUnsavedChanges
} from '@/library/question-mapped-form/loadedValues'

type Values = { name?: string | null; tags: { selectedValues: string[]; otherValue?: string } }

const renderForm = () =>
  renderHook(() => {
    const form = useForm<Values>({ defaultValues: { tags: { selectedValues: [] } } })
    return { form, hasUnsavedChanges: useHasUnsavedChanges(form, ['name', 'tags']) }
  })

describe('isSameAnswer', () => {
  it.each([
    [undefined, null],
    ['', undefined],
    [{ selectedValues: ['a'], otherValue: '' }, { selectedValues: ['a'] }],
    [
      [1, 2],
      [1, 2]
    ]
  ])('treats %j and %j as the same answer', (a, b) => {
    expect(isSameAnswer(a, b)).toBe(true)
  })

  it.each([
    ['a', ''],
    [{ selectedValues: ['a'] }, { selectedValues: ['a', 'b'] }],
    [{ selectedValues: [] }, undefined]
  ])('tells %j and %j apart', (a, b) => {
    expect(isSameAnswer(a, b)).toBe(false)
  })
})

describe('useHasUnsavedChanges', () => {
  it('has none on an untouched form', () => {
    const { result } = renderForm()
    expect(result.current.hasUnsavedChanges).toBe(false)
  })

  it('does not count loaded answers as changes', () => {
    const { result } = renderForm()
    act(() => setLoadedValue(result.current.form, 'name', 'Saved'))
    expect(result.current.hasUnsavedChanges).toBe(false)
  })

  it('counts an edit, and stops when it is undone', () => {
    const { result } = renderForm()
    act(() => setLoadedValue(result.current.form, 'name', 'Saved'))

    act(() => result.current.form.setValue('name', 'Edited'))
    expect(result.current.hasUnsavedChanges).toBe(true)

    act(() => result.current.form.setValue('name', 'Saved'))
    expect(result.current.hasUnsavedChanges).toBe(false)
  })

  it('has none once the edit is saved', () => {
    const { result } = renderForm()
    act(() => result.current.form.setValue('tags', { selectedValues: ['a'] }))
    expect(result.current.hasUnsavedChanges).toBe(true)

    act(() => setLoadedValue(result.current.form, 'tags', { selectedValues: ['a'] }))
    expect(result.current.hasUnsavedChanges).toBe(false)
  })
})
