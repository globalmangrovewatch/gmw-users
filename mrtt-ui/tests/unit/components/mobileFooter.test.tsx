import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import MobileFooter from '@/components/MobileFooter/MobileFooter'
import { NavigationBlockerProvider } from '@/components/NavigationBlocker/NavigationBlocker'

vi.mock('next/navigation', () => ({
  usePathname: () => '/landscapes/3',
  useRouter: () => ({
    push: vi.fn<(href: string) => void>(),
    replace: vi.fn<(href: string) => void>()
  })
}))
// The training switch and language picker have their own tests.
vi.mock('@/components/MobileFooter/SidebarSettings', () => ({ default: () => null }))

function renderFooter() {
  return render(
    <NavigationBlockerProvider>
      <MobileFooter />
    </NavigationBlockerProvider>
  )
}

describe('MobileFooter', () => {
  it('names each link by its label, which mobile hides visually behind the icon', () => {
    renderFooter()

    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const [name, href] of [
      ['Sites', '/sites'],
      ['Landscapes', '/landscapes'],
      ['Organizations', '/organizations']
    ]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
      expect(nav).toContainElement(screen.getByRole('link', { name }))
      // Hidden below the sidebar breakpoint, shown in the sidebar.
      expect(screen.getByText(name, { selector: 'span' })).toHaveClass(
        'sr-only',
        'min-[599px]:not-sr-only'
      )
    }
    expect(screen.getByRole('link', { name: 'Landscapes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Sites' })).not.toHaveAttribute('aria-current')
  })

  it('shows the label in a tooltip when a link gets keyboard focus', async () => {
    const user = userEvent.setup()
    renderFooter()

    await user.tab()

    expect(screen.getByRole('link', { name: 'Sites' })).toHaveFocus()
    expect(
      await screen.findByText('Sites', { selector: '[data-slot="tooltip-content"]' })
    ).toBeVisible()
  })
})
