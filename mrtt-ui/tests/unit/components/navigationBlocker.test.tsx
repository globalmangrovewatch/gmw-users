import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'

import {
  GuardedLink,
  NavigationBlockerProvider,
  useNavigationBlocker,
  useNavigationGuard
} from '@/components/NavigationBlocker/NavigationBlocker'
import language from '@/language'

const { router, toast, linkNavigate } = vi.hoisted(() => ({
  router: { push: vi.fn<(href: string) => void>(), replace: vi.fn<(href: string) => void>() },
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
  // What next/link does when onNavigate doesn't prevent it.
  linkNavigate: vi.fn<(href: string) => void>()
}))

vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/components/ui/toast', () => ({ toast }))
// next/link needs the app router: this stand-in calls onNavigate the way next/link does.
vi.mock('next/link', () => ({
  default: ({
    href,
    onNavigate,
    replace: _replace,
    ...props
  }: ComponentProps<'a'> & {
    href: string
    replace?: boolean
    onNavigate?: (event: { preventDefault: () => void }) => void
  }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault()
        let isPrevented = false
        onNavigate?.({ preventDefault: () => (isPrevented = true) })
        if (!isPrevented) linkNavigate(href)
      }}
      {...props}
    />
  )
}))

const { title, discard } = language.unsavedChanges

function Page({
  hasUnsavedChanges,
  save,
  onLogout
}: {
  hasUnsavedChanges: boolean
  save: () => Promise<boolean>
  onLogout?: () => void
}) {
  useNavigationGuard({ hasUnsavedChanges, save })
  const { confirmNavigation } = useNavigationBlocker()
  return (
    <>
      <GuardedLink href='/sites/42/overview'>Overview</GuardedLink>
      <button type='button' onClick={() => confirmNavigation(() => onLogout?.())}>
        Logout
      </button>
    </>
  )
}

const renderPage = ({
  hasUnsavedChanges = true,
  save = vi.fn<() => Promise<boolean>>(async () => true),
  onLogout = vi.fn<() => void>()
}: {
  hasUnsavedChanges?: boolean
  save?: () => Promise<boolean>
  onLogout?: () => void
} = {}) => {
  const view = render(
    <NavigationBlockerProvider>
      <Page hasUnsavedChanges={hasUnsavedChanges} save={save} onLogout={onLogout} />
    </NavigationBlockerProvider>
  )
  const rerender = (next: boolean) =>
    view.rerender(
      <NavigationBlockerProvider>
        <Page hasUnsavedChanges={next} save={save} onLogout={onLogout} />
      </NavigationBlockerProvider>
    )
  return { save, onLogout, rerender }
}

const prompt = () => screen.queryByRole('dialog', { name: title })

describe('NavigationBlocker', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lets a link through when there are no unsaved changes', async () => {
    const user = userEvent.setup()
    renderPage({ hasUnsavedChanges: false })

    await user.click(screen.getByRole('link', { name: 'Overview' }))

    expect(linkNavigate).toHaveBeenCalledWith('/sites/42/overview')
    expect(prompt()).not.toBeInTheDocument()
  })

  it('stops a link and asks when there are unsaved changes', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('link', { name: 'Overview' }))

    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument()
    expect(linkNavigate).not.toHaveBeenCalled()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('Save saves, then goes to the link', async () => {
    const user = userEvent.setup()
    const { save } = renderPage()

    await user.click(screen.getByRole('link', { name: 'Overview' }))
    await user.click(await screen.findByRole('button', { name: language.buttons.save }))

    expect(save).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sites/42/overview'))
    await waitFor(() => expect(prompt()).not.toBeInTheDocument())
  })

  it('stays on the page when the save is refused (validation)', async () => {
    const user = userEvent.setup()
    renderPage({ save: vi.fn<() => Promise<boolean>>(async () => false) })

    await user.click(screen.getByRole('link', { name: 'Overview' }))
    await user.click(await screen.findByRole('button', { name: language.buttons.save }))

    await waitFor(() => expect(prompt()).not.toBeInTheDocument())
    expect(router.push).not.toHaveBeenCalled()
  })

  it('stays on the page and says so when the save fails', async () => {
    const user = userEvent.setup()
    renderPage({
      save: vi.fn<() => Promise<boolean>>(async () => {
        throw new Error('500')
      })
    })

    await user.click(screen.getByRole('link', { name: 'Overview' }))
    await user.click(await screen.findByRole('button', { name: language.buttons.save }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(language.unsavedChanges.saveError))
    expect(router.push).not.toHaveBeenCalled()
  })

  it('Discard goes to the link without saving', async () => {
    const user = userEvent.setup()
    const { save } = renderPage()

    await user.click(screen.getByRole('link', { name: 'Overview' }))
    await user.click(await screen.findByRole('button', { name: discard }))

    expect(router.push).toHaveBeenCalledWith('/sites/42/overview')
    expect(save).not.toHaveBeenCalled()
  })

  it('Esc closes the prompt and stays on the page', async () => {
    const user = userEvent.setup()
    const { save } = renderPage()

    await user.click(screen.getByRole('link', { name: 'Overview' }))
    await screen.findByRole('dialog', { name: title })
    await user.keyboard('{Escape}')

    await waitFor(() => expect(prompt()).not.toBeInTheDocument())
    expect(router.push).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('asks before logging out too', async () => {
    const user = userEvent.setup()
    const { onLogout } = renderPage()

    await user.click(screen.getByRole('button', { name: 'Logout' }))
    expect(onLogout).not.toHaveBeenCalled()

    await user.click(await screen.findByRole('button', { name: discard }))
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('asks the browser to confirm a tab close only while there are unsaved changes', () => {
    const { rerender } = renderPage()
    const closeTab = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(closeTab()).toBe(true)
    rerender(false)
    expect(closeTab()).toBe(false)
  })

  it('stops blocking once the changes are gone', async () => {
    const user = userEvent.setup()
    const { rerender } = renderPage()
    rerender(false)

    await user.click(screen.getByRole('link', { name: 'Overview' }))

    expect(linkNavigate).toHaveBeenCalledWith('/sites/42/overview')
    expect(prompt()).not.toBeInTheDocument()
  })
})
