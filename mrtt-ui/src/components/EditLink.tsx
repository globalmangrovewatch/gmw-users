import type { ComponentProps } from 'react'
import { LuPencil } from 'react-icons/lu'

import { ButtonLinkOutline } from '@/components/ui/typography'
import language from '@/language'

function EditLink(props: Omit<ComponentProps<typeof ButtonLinkOutline>, 'children'>) {
  return (
    <ButtonLinkOutline {...props}>
      <LuPencil className='size-4 shrink-0' aria-hidden='true' /> {language.buttons.edit}
    </ButtonLinkOutline>
  )
}

export default EditLink
