import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useImperativeHandle, type ReactNode, type Ref } from 'react'

import ProjectAreaMap from '@/components/ProjectAreaMap'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import language from '@/language'

const mapLanguage = language.projectAreaMap

const mapApi = {
  getStyle: () => ({ layers: [{ id: 'road-label', type: 'symbol' }] }),
  flyTo: vi.fn<(options: unknown) => void>(),
  zoomTo: vi.fn<() => void>(),
  fitBounds: vi.fn<() => void>(),
  zoomIn: vi.fn<() => void>(),
  zoomOut: vi.fn<() => void>()
}

// Renders the map's sources and layers as plain elements, with each layer's visibility.
function MockMap({
  ref,
  onLoad,
  children
}: {
  ref: Ref<unknown>
  onLoad?: () => void
  children: ReactNode
}) {
  useImperativeHandle(ref, () => mapApi)
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- loads once, like the map
  useEffect(() => onLoad?.(), [])
  return <div data-testid='map'>{children}</div>
}

vi.mock('react-map-gl/mapbox', () => ({
  default: MockMap,
  Source: ({ id, children }: { id: string; children: ReactNode }) => (
    <div data-testid={`source-${id}`}>{children}</div>
  ),
  Layer: ({ id, layout }: { id: string; layout?: { visibility?: string } }) => (
    <div data-testid={`layer-${id}`} data-visibility={layout?.visibility ?? 'visible'} />
  ),
  Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ScaleControl: () => null
}))
vi.mock('mapbox-gl', () => ({ LngLat: class {} }))
vi.mock('@/components/MapDrawControl', () => ({ default: () => null }))
vi.mock('@/hooks/useOnlineStatus', () => ({ useOnlineStatus: vi.fn<() => boolean>(() => true) }))

const getCurrentPosition = vi.fn<(success: PositionCallback) => void>()

beforeEach(() => {
  vi.mocked(useOnlineStatus).mockReturnValue(true)
  mapApi.flyTo.mockClear()
  getCurrentPosition.mockReset()
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition }
  })
})

afterEach(() => {
  // @ts-expect-error -- jsdom has no geolocation; each test adds its own.
  delete navigator.geolocation
})

const renderMap = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(['planet', 'availability'], true)
  queryClient.setQueryData(['planet', 'months', 'planet-visual'], ['2026-11'])
  const setExtent = vi.fn<() => void>()
  const setSiteArea = vi.fn<() => void>()
  // A new element each time: rendering the same one again would skip the map.
  const ui = () => (
    <QueryClientProvider client={queryClient}>
      <ProjectAreaMap setExtent={setExtent} setSiteAreaFeatureCollection={setSiteArea} />
    </QueryClientProvider>
  )
  const view = render(ui())
  return { ...view, rerenderMap: () => view.rerender(ui()) }
}

const openBasemapMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: mapLanguage.controls.basemap }))
  return screen.findByRole('button', { name: mapLanguage.basemaps.light })
}

describe('ProjectAreaMap offline', () => {
  it('keeps the satellite basemap and drawing, and says only viewed areas show', async () => {
    vi.mocked(useOnlineStatus).mockReturnValue(false)
    const user = userEvent.setup()
    renderMap()

    expect(screen.getByRole('status')).toHaveTextContent(mapLanguage.offlineMapNote)
    expect(screen.getByTestId('layer-satellite')).toHaveAttribute('data-visibility', 'visible')
    expect(screen.getByRole('button', { name: mapLanguage.controls.drawPolygon })).toBeEnabled()

    await openBasemapMenu(user)
    expect(
      screen.queryByRole('button', { name: mapLanguage.basemaps['planet-visual'] })
    ).not.toBeInTheDocument()
  })

  it('shows satellite instead of a Planet basemap picked while online', async () => {
    const user = userEvent.setup()
    const { rerenderMap } = renderMap()

    await openBasemapMenu(user)
    await user.click(screen.getByRole('button', { name: mapLanguage.basemaps['planet-visual'] }))
    expect(await screen.findByTestId('source-planet')).toBeInTheDocument()
    expect(screen.getByTestId('layer-satellite')).toHaveAttribute('data-visibility', 'none')

    vi.mocked(useOnlineStatus).mockReturnValue(false)
    rerenderMap()

    expect(screen.queryByTestId('source-planet')).not.toBeInTheDocument()
    expect(screen.getByTestId('layer-satellite')).toHaveAttribute('data-visibility', 'visible')
  })

  it('shows no offline note while online', () => {
    renderMap()
    expect(screen.queryByText(mapLanguage.offlineMapNote)).not.toBeInTheDocument()
  })
})

describe('ProjectAreaMap location', () => {
  it('goes to the device location and marks it on the map', async () => {
    const user = userEvent.setup()
    renderMap()

    await user.click(screen.getByRole('button', { name: mapLanguage.controls.locate }))
    act(() =>
      getCurrentPosition.mock.calls[0]![0]({
        coords: { longitude: -9.14, latitude: 38.72 }
      } as GeolocationPosition)
    )

    const marker = await screen.findByRole('img', { name: mapLanguage.yourLocation })
    expect(within(screen.getByTestId('map')).getByRole('img')).toBe(marker)
    expect(mapApi.flyTo).toHaveBeenCalledWith({ center: [-9.14, 38.72], zoom: 15 })
  })
})
