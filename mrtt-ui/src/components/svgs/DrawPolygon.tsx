import type { ComponentProps } from 'react'

/**
 * Draw polygon icon: a closed triangle of three vertices joined by edges, drawn in the current text colour.
 * Decorative by default; the button around it carries the label.
 */
function DrawPolygon(props: ComponentProps<'svg'>) {
  return (
    <svg
      width={24}
      height={24}
      viewBox='2.25 1.25 20.5 20.5'
      fill='none'
      stroke='currentColor'
      strokeWidth={1.75}
      strokeLinecap='round'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden='true'
      focusable='false'
      {...props}>
      <circle cx={7} cy={5} r={2.5} />
      <circle cx={7} cy={17} r={2.5} />
      <circle cx={18} cy={13} r={2.5} />
      <path d='M7 7.5V14.5' />
      <path d='M9.35 16.15L15.65 13.86' />
      <path d='M9.02 6.47L15.98 11.53' />
    </svg>
  )
}

export default DrawPolygon
