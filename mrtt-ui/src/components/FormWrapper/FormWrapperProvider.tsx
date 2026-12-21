'use client'

import { useEffect, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, type FieldPath } from 'react-hook-form'

import { defaultValues, registrationSchema, type RegistrationFormValues } from '@/forms/schemas'

// One form instance per site. The sites layout mounts this with `key={siteId}`, so moving to
// another site (or from /sites/new to the created site) starts from `defaultValues` instead of
// carrying the previous site's answers over.
function FormWrapperProvider({ children }: { children: ReactNode }) {
  const form = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues
  })

  // The form is never submitted: Save and Next check a section with `trigger`, and react-hook-form
  // only re-validates on change after a submit. So a question showing an error is checked again
  // whenever it changes, and the error goes as soon as the answer is fixed.
  useEffect(
    () =>
      form.subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          if (!name) return
          const question = name.split('.')[0] as FieldPath<RegistrationFormValues>
          if (form.getFieldState(question).invalid) void form.trigger(question)
        }
      }),
    [form]
  )

  return <FormProvider {...form}>{children}</FormProvider>
}

export default FormWrapperProvider
