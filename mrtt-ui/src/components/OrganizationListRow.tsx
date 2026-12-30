import type { ComponentProps } from 'react'
import { MdPeopleOutline } from 'react-icons/md'

import { cn } from '@/lib/cn'
import language from '@/language'
import type { Organization } from '@/types/api'

const pageLanguage = language.pages.organizations

type OrganizationListRowProps = ComponentProps<'li'> & {
  organization: Pick<Organization, 'organization_name' | 'admins'>
  /** The user already asked to join and the admins haven't decided yet. */
  isJoinRequested: boolean
  isRequesting?: boolean
  onRequestToJoin: () => void
}

/** An organization the user doesn't belong to, with its admins and a button to ask to join. */
function OrganizationListRow({
  organization: { organization_name, admins },
  isJoinRequested,
  isRequesting = false,
  onRequestToJoin,
  className,
  ...props
}: OrganizationListRowProps) {
  // The first admin by name, the rest as a count (their names show on hover).
  const [firstAdmin, ...otherAdmins] = (admins ?? []).map(({ name }) => name).filter(Boolean)
  // `undefined` means the admins aren't known (yet), so nothing shows; `null` or none means
  // there are none to show.
  const hasNoAdmins = admins !== undefined && !firstAdmin
  const label = isJoinRequested
    ? pageLanguage.joinRequestedLabel(organization_name)
    : pageLanguage.requestToJoin(organization_name)

  return (
    <li className={cn('flex items-center gap-2 px-2', className)} {...props}>
      <div className='flex min-w-0 flex-1 flex-col break-words'>
        <span className='text-base leading-6 font-semibold text-text'>{organization_name}</span>
        {isJoinRequested ? (
          <span className='text-sm leading-5 text-brand-800 italic'>
            <strong>{pageLanguage.joinRequested}</strong> {pageLanguage.joinRequestedDetails}
          </span>
        ) : null}
        {firstAdmin ? (
          <span className='flex items-center gap-1 text-sm leading-5 text-grey-600'>
            <span>{firstAdmin}</span>
            {otherAdmins.length ? (
              <>
                <span aria-hidden>|</span>
                <span title={otherAdmins.join(', ')}>
                  {pageLanguage.moreAdmins(otherAdmins.length)}
                </span>
              </>
            ) : null}
          </span>
        ) : null}
        {hasNoAdmins ? (
          <span className='text-sm leading-5 text-grey-600 italic'>{pageLanguage.noAdmins}</span>
        ) : null}
      </div>
      <button
        type='button'
        onClick={onRequestToJoin}
        disabled={isJoinRequested || isRequesting}
        aria-label={label}
        title={label}
        className={cn(
          'flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-grey-400 hover:text-brand-800 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none disabled:cursor-default',
          isJoinRequested && 'text-brand-800'
        )}>
        <MdPeopleOutline className='size-6' aria-hidden />
      </button>
    </li>
  )
}

export default OrganizationListRow
