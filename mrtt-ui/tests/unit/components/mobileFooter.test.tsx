import { act, render } from '@testing-library/react'
import type { ComponentProps } from 'react'

import MobileFooter from '@/components/MobileFooter/MobileFooter'

vi.mock('next/navigation', () => ({
  usePathname: () => '/sites',
  useRouter: () => ({
    push: vi.fn<(href: string) => void>(),
    replace: vi.fn<(href: string) => void>()
  })
}))
vi.mock('next/link', () => ({
  default: ({
    onNavigate: _onNavigate,
    replace: _replace,
    ...props
  }: ComponentProps<'a'> & { replace?: boolean; onNavigate?: unknown }) => <a {...props} />
}))
vi.mock('@/components/MobileFooter/SidebarSettings', () => ({ default: () => null }))

describe('MobileFooter', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('leaves the layout room for its real width when its labels are long', () => {
    let resize = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {}
        disconnect() {}
      }
    )
    const { container } = render(
      <div data-testid='layout'>
        <MobileFooter />
      </div>
    )
    const footer = container.querySelector('footer')!
    Object.defineProperty(footer, 'offsetWidth', { configurable: true, value: 212 })

    act(() => resize())

    expect(footer.parentElement!.style.getPropertyValue('--spacing-nav')).toBe('212px')
  })
})
