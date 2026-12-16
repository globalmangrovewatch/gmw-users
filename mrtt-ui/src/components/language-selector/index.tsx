'use client'

import type { ComponentProps } from 'react'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTransifexLive } from '@/hooks/useTransifexLive'
import { cn } from '@/lib/cn'

/** Props go to the select's trigger button. */
type LanguagePickerProps = Omit<ComponentProps<typeof SelectTrigger>, 'children'>

/**
 * Our own picker for the languages Transifex Live translates into; Live's own widget is hidden.
 * Renders nothing until Live has loaded its languages.
 */
function LanguagePicker({ className, ...triggerProps }: LanguagePickerProps) {
  const { languages, currentLanguage, translateTo } = useTransifexLive()

  if (!currentLanguage) return null

  return (
    <Select<string>
      items={languages.map((lang) => ({ label: lang.name, value: lang.code }))}
      value={currentLanguage.code}
      onValueChange={(code) => {
        if (code) translateTo(code)
      }}>
      <SelectTrigger
        aria-label='Language'
        className={cn('min-w-40 rounded border-black/25 bg-white text-[#009b93]', className)}
        {...triggerProps}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {languages.map((lang) => (
          <SelectItem
            key={lang.code}
            value={lang.code}
            data-testid={`${lang.code}-option`}
            className='text-[#009b93] data-highlighted:bg-[#009b93] data-highlighted:text-white'>
            {lang.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default LanguagePicker
