'use client'

import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode
} from 'react'

import UnsavedChangesPrompt from '@/components/NavigationBlocker/UnsavedChangesPrompt'
import { toast } from '@/components/ui/toast'
import language from '@/language'

/** What a page with unsaved changes gives the blocker: how to save them. */
type NavigationGuard = { save: () => Promise<boolean> }

type NavigationBlockerContextValue = {
  isBlocked: boolean
  setGuard: (guard: NavigationGuard | null) => void
  /** Runs `proceed` now, or after the user saves or discards the unsaved changes. */
  confirmNavigation: (proceed: () => void) => void
  navigate: (to: string, options?: { replace?: boolean }) => void
}

// Without a provider nothing is ever blocked, so components work as plain links in isolation.
const NavigationBlockerContext = createContext<NavigationBlockerContextValue>({
  isBlocked: false,
  setGuard: () => {},
  confirmNavigation: (proceed) => proceed(),
  navigate: () => {}
})

/**
 * Next has no API to block navigation. Links ask first through `onNavigate` (see `GuardedLink`),
 * other ways out (logout) call `confirmNavigation`, and a tab close or reload gets the browser's
 * own prompt. The browser's Back button is not blocked.
 */
function NavigationBlockerProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [guard, setGuard] = useState<NavigationGuard | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!guard) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      // Older browsers only show their prompt when returnValue is set.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [guard])

  const confirmNavigation = useCallback(
    (proceed: () => void) => {
      if (!guard) {
        proceed()
        return
      }
      // A function in a state setter is called, so wrap it.
      setPendingNavigation(() => proceed)
    },
    [guard]
  )

  const navigate = useCallback(
    (to: string, { replace = false }: { replace?: boolean } = {}) =>
      replace ? router.replace(to) : router.push(to),
    [router]
  )

  const handleSave = async () => {
    if (!guard || !pendingNavigation) return
    setIsSaving(true)
    let isSaved = false
    try {
      isSaved = await guard.save()
    } catch {
      toast.error(language.unsavedChanges.saveError)
    }
    setIsSaving(false)
    setPendingNavigation(null)
    if (isSaved) pendingNavigation()
  }

  const handleDiscard = () => {
    const proceed = pendingNavigation
    setPendingNavigation(null)
    proceed?.()
  }

  const value = useMemo(
    () => ({ isBlocked: !!guard, setGuard, confirmNavigation, navigate }),
    [guard, confirmNavigation, navigate]
  )

  return (
    <NavigationBlockerContext value={value}>
      {children}
      <UnsavedChangesPrompt
        isOpen={!!pendingNavigation}
        isSaving={isSaving}
        onClose={() => setPendingNavigation(null)}
        onSave={handleSave}
        onDiscard={handleDiscard}
      />
    </NavigationBlockerContext>
  )
}

function useNavigationBlocker() {
  return useContext(NavigationBlockerContext)
}

/** Blocks leaving the page while `hasUnsavedChanges`; `save` runs when the user picks Save. */
function useNavigationGuard({
  hasUnsavedChanges,
  save
}: {
  hasUnsavedChanges: boolean
  save: () => Promise<boolean>
}) {
  const { setGuard } = useNavigationBlocker()
  // The latest save, without registering a new guard on every render.
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })

  useEffect(() => {
    if (!hasUnsavedChanges) return
    setGuard({ save: () => saveRef.current() })
    return () => setGuard(null)
  }, [hasUnsavedChanges, setGuard])
}

const hrefToString = (href: ComponentProps<typeof NextLink>['href']) => {
  if (typeof href === 'string') return href
  const search = href.search ?? ''
  const hash = href.hash ? `#${href.hash.replace(/^#/, '')}` : ''
  return `${href.pathname ?? ''}${search}${hash}`
}

/** next/link that asks before leaving a page with unsaved changes. */
function GuardedLink({ onNavigate, href, replace, ...props }: ComponentProps<typeof NextLink>) {
  const { isBlocked, confirmNavigation, navigate } = useNavigationBlocker()

  return (
    <NextLink
      href={href}
      replace={replace}
      onNavigate={(event) => {
        onNavigate?.(event)
        if (!isBlocked) return
        event.preventDefault()
        confirmNavigation(() => navigate(hrefToString(href), { replace }))
      }}
      {...props}
    />
  )
}

export { GuardedLink, NavigationBlockerProvider, useNavigationBlocker, useNavigationGuard }
export type { NavigationGuard }
