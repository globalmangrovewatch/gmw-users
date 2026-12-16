import type { ComponentProps } from 'react'

/**
 * Round button with a down-pointing triangle, opening the language picker in the sidebar.
 * Decorative by default; the trigger around it carries the label.
 */
function Play(props: ComponentProps<'svg'>) {
  return (
    <svg
      width={30}
      height={30}
      viewBox='0 0 30 30'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden='true'
      focusable='false'
      {...props}>
      <rect
        x='1'
        y='1'
        width='28'
        height='28'
        rx='14'
        stroke='#00857F'
        strokeOpacity='0.2'
        strokeWidth='2'
      />
      <path d='M19.5 12L10.5 12L15 19.5L19.5 12Z' fill='#00857F' />
    </svg>
  )
}

export default Play
