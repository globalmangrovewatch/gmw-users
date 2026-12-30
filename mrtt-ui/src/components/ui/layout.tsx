import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import type NextLink from 'next/link'
import type { ComponentProps } from 'react'

import { GuardedLink } from '@/components/NavigationBlocker/NavigationBlocker'
import { cn } from '@/lib/cn'

/*
 * Page layout pieces, ported from the old emotion containers, lists and tables with the same
 * sizes: the old 5px spacing step n is Tailwind n × 1.25 (2 → 2.5, 3 → 3.75, 1 → 1.25).
 * The old primary is brand-700; the old "slub" grey is text-muted.
 */

// containers.js

function PagePadding({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-2.5', className)} {...props} />
}

function RowSpaceBetween({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex justify-between', className)} {...props} />
}

function RowFlexEnd({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex justify-end', className)} {...props} />
}

function ButtonContainer({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('flex justify-end gap-2.5 max-desktop:flex-wrap', className)} {...props} />
  )
}

function RowCenterCenter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center justify-center', className)} {...props} />
}

// wrap-break-word: long names with no spaces (e.g. "VIETNAM_MANGROVE_SOUTH_SITE") break inside the
// card instead of widening the page on phones.
const cardClassName =
  'my-2.5 block border-2 border-solid bg-white p-3.75 text-text-muted no-underline wrap-break-word'

/** Renders a <div>; pass `render={<li />}` to use another element. */
function Card({ className, render, ...props }: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    render,
    props: mergeProps<'div'>({ className: cn(cardClassName, 'border-brand-700', className) }, props)
  })
}

function LinkCard({ className, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <GuardedLink
      className={cn(
        cardClassName,
        'cursor-pointer border-green-light [@media(hover:none)]:border-brand-700 hover:border-brand-700 hover:text-text',
        className
      )}
      {...props}
    />
  )
}

function ContentWrapper({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'mx-auto min-h-[calc(100vh-var(--spacing-header))] max-w-content p-2.5',
        className
      )}
      {...props}
    />
  )
}

/** Title on the left, actions on the right; on mobile the actions drop below when there is no room. */
function TitleAndActionContainer({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between max-desktop:flex-wrap max-desktop:gap-2.5',
        className
      )}
      {...props}
    />
  )
}

/** Was an MUI Stack: a flex column. */
function PaddedSection({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col p-2.5', className)} {...props} />
}

function QuestionWrapper({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex max-w-content flex-col', className)} {...props} />
}

function LoadingWrapper({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('grid h-screen place-items-center', className)} {...props} />
}

// lists.js

function UlAlternating({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'm-0 list-none p-0 [&>li:nth-of-type(even)]:bg-row-even [&>li:nth-of-type(odd)]:bg-row-odd',
        className
      )}
      {...props}
    />
  )
}

function UlUndecorated({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('m-0 list-none p-0', className)} {...props} />
}

// table.js

function TableAlternatingRows({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className={cn(
        'w-full text-left [&_td]:p-1.25 [&_th]:p-1.25 [&_th]:font-normal [&_tr:nth-of-type(even)]:bg-row-even [&_tr:nth-of-type(odd)]:bg-row-odd',
        className
      )}
      {...props}
    />
  )
}

function TdCenter({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('text-center', className)} {...props} />
}

function ThCenter({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cn('text-center', className)} {...props} />
}

function WideTh({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cn('w-full', className)} {...props} />
}

export {
  ButtonContainer,
  Card,
  ContentWrapper,
  LinkCard,
  LoadingWrapper,
  PaddedSection,
  PagePadding,
  QuestionWrapper,
  RowCenterCenter,
  RowFlexEnd,
  RowSpaceBetween,
  TableAlternatingRows,
  TdCenter,
  ThCenter,
  TitleAndActionContainer,
  UlAlternating,
  UlUndecorated,
  WideTh
}
