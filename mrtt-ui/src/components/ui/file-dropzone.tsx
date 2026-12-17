'use client'

import type { ReactNode } from 'react'
import { useDropzone, type DropzoneOptions } from 'react-dropzone'
import { MdCloudUpload } from 'react-icons/md'

import { cn } from '@/lib/cn'

type FileDropzoneProps = Omit<DropzoneOptions, 'multiple' | 'maxFiles'> & {
  /** What to drop, e.g. the accepted formats. */
  instructions: ReactNode
  /** The file picked so far, shown under the instructions. */
  fileName?: string
  className?: string
  // Set by <FormControl>, for the label and the validation message.
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** Takes one file, clicked or dropped. */
function FileDropzone({
  instructions,
  fileName,
  className,
  id,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...options
}: FileDropzoneProps) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    ...options,
    multiple: false,
    maxFiles: 1
  })

  return (
    <div
      data-slot='file-dropzone'
      data-drag-active={isDragActive || undefined}
      className={cn(
        'flex min-h-26.5 cursor-pointer flex-col items-center gap-3.75 rounded-sm border-3 border-dashed border-black/12 bg-white px-0.75 pt-4.5 pb-1.5 text-center text-text focus-within:border-brand-800 data-drag-active:border-brand-800 data-invalid:border-error',
        className
      )}
      data-invalid={ariaInvalid || undefined}
      {...getRootProps()}>
      <input
        {...getInputProps({ id, 'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy })}
      />
      <p className='text-[0.625rem] leading-[13.34px]'>{instructions}</p>
      {fileName ? <p className='text-sm font-semibold'>{fileName}</p> : null}
      <MdCloudUpload aria-hidden='true' className='size-12.75 shrink-0' />
    </div>
  )
}

export { FileDropzone }
export type { FileDropzoneProps }
