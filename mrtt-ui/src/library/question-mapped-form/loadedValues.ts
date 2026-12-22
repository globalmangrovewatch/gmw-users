import { useCallback, useSyncExternalStore } from 'react'
import {
  useWatch,
  type FieldValues,
  type Path,
  type PathValue,
  type UseFormReturn
} from 'react-hook-form'

/*
 * What each field held when it was last loaded from the API or saved, so a form can tell whether
 * it has unsaved changes. react-hook-form's own dirty state can't: it compares with
 * `defaultValues`, and `resetField` (the only way to move a default) ignores fields that aren't
 * mounted yet, like a conditional question.
 */

type LoadedValuesStore = {
  values: Map<string, unknown>
  version: number
  listeners: Set<() => void>
}

// One store per form instance.
const stores = new WeakMap<object, LoadedValuesStore>()

function getStore(control: object) {
  let store = stores.get(control)
  if (!store) {
    store = { values: new Map(), version: 0, listeners: new Set() }
    stores.set(control, store)
  }
  return store
}

/** Sets a value that came from the API (or was just saved) and remembers it as "not a change". */
export function setLoadedValue<TFormValues extends FieldValues>(
  form: UseFormReturn<TFormValues>,
  name: Path<TFormValues>,
  value: unknown
) {
  form.setValue(name, value as PathValue<TFormValues, Path<TFormValues>>, { shouldDirty: false })
  const store = getStore(form.control)
  store.values.set(name, structuredClone(value))
  store.version += 1
  store.listeners.forEach((listener) => listener())
}

// An emptied answer comes back as '', null or undefined depending on the input: all mean "none".
const isEmpty = (value: unknown) => value === undefined || value === null || value === ''

/** Answers are plain JSON-like values: compare them by content, with every "empty" equal. */
export function isSameAnswer(a: unknown, b: unknown): boolean {
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b)
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => isSameAnswer(item, b[index]))
    )
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)])
    return [...keys].every((key) =>
      isSameAnswer((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
    )
  }
  return a === b
}

/**
 * Whether any of `fields` differs from what was last loaded or saved. A field never loaded is
 * compared with the form's default, so an untouched new form has no changes.
 */
export function useHasUnsavedChanges<TFormValues extends FieldValues>(
  form: UseFormReturn<TFormValues>,
  fields: Path<TFormValues>[]
) {
  const store = getStore(form.control)
  const subscribe = useCallback(
    (listener: () => void) => {
      store.listeners.add(listener)
      return () => store.listeners.delete(listener)
    },
    [store]
  )
  // Re-render when a loaded value changes, e.g. right after a save.
  useSyncExternalStore(
    subscribe,
    () => store.version,
    () => store.version
  )
  const values = useWatch({ control: form.control, name: fields }) as unknown[]
  const defaults = form.formState.defaultValues as Record<string, unknown> | undefined

  return fields.some((field, index) => {
    const loaded = store.values.has(field) ? store.values.get(field) : defaults?.[field]
    return !isSameAnswer(values[index], loaded)
  })
}
