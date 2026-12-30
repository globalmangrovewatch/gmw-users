import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Offline - Global Mangrove Watch' }

// Shown by the service worker when a page is opened offline and was never opened on this device.
export default function OfflinePage() {
  return (
    <main className='mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-8'>
      <h1 className='text-2xl font-bold'>You are offline</h1>
      <p>This page has not been opened on this device yet, so it is not available offline.</p>
      <p>Open your sites list, or try again once you are back online.</p>
      <p>
        {/* A full page load: offline, a client-side navigation has nothing to fetch. */}
        <a className='text-brand-800 underline' href='/sites'>
          Go to my sites
        </a>
      </p>
    </main>
  )
}
