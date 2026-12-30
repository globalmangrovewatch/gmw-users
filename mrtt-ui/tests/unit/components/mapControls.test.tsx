import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  DrawControls,
  ViewControls,
  type Basemap,
  type BasemapSettings
} from '@/components/map/MapControls'
import { gmwTokenTransform } from '@/components/map/BasemapLayers'
import language from '@/language'

const controls = language.projectAreaMap.controls

describe('DrawControls', () => {
  const renderControls = (overrides: Partial<Parameters<typeof DrawControls>[0]> = {}) => {
    const props = {
      hasArea: false,
      isDrawing: false,
      isEditing: false,
      onDraw: vi.fn<() => void>(),
      onEdit: vi.fn<() => void>(),
      onDelete: vi.fn<() => void>(),
      ...overrides
    }
    render(<DrawControls {...props} />)
    return props
  }

  it('offers drawing and disables edit and delete while there is no site area', async () => {
    const user = userEvent.setup()
    const props = renderControls()

    await user.click(screen.getByRole('button', { name: controls.drawPolygon }))
    expect(props.onDraw).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: controls.editArea })).toBeDisabled()
    expect(screen.getByRole('button', { name: controls.deleteArea })).toBeDisabled()
  })

  it('draws a new polygon next to an existing site area', async () => {
    const user = userEvent.setup()
    const props = renderControls({ hasArea: true, isDrawing: true })

    const draw = screen.getByRole('button', { name: controls.drawPolygon })
    expect(draw).toHaveAttribute('aria-pressed', 'true')
    await user.click(draw)
    expect(props.onDraw).toHaveBeenCalledOnce()
    expect(props.onEdit).not.toHaveBeenCalled()
  })

  it('edits and deletes an existing site area', async () => {
    const user = userEvent.setup()
    const props = renderControls({ hasArea: true, isEditing: true })

    const edit = screen.getByRole('button', { name: controls.editArea })
    expect(edit).toHaveAttribute('aria-pressed', 'true')
    await user.click(edit)
    await user.click(screen.getByRole('button', { name: controls.deleteArea }))
    expect(props.onEdit).toHaveBeenCalledOnce()
    expect(props.onDelete).toHaveBeenCalledOnce()
  })
})

describe('ViewControls', () => {
  const renderControls = (
    overrides: Partial<Parameters<typeof ViewControls>[0]> = {},
    settings: Partial<BasemapSettings> = {}
  ) => {
    const basemapSettings: BasemapSettings = {
      basemap: 'satellite',
      onBasemapChange: vi.fn<(basemap: Basemap) => void>(),
      onPlanetMonthChange: vi.fn<(month: string) => void>(),
      canUsePlanet: true,
      canShowExtent: true,
      showExtent: false,
      onShowExtentChange: vi.fn<(showExtent: boolean) => void>(),
      ...settings
    }
    const props = {
      isFullscreen: false,
      onToggleFullscreen: vi.fn<() => void>(),
      onLocate: vi.fn<() => void>(),
      onZoomIn: vi.fn<() => void>(),
      onZoomOut: vi.fn<() => void>(),
      basemapSettings,
      menuContainer: null,
      ...overrides
    }
    render(<ViewControls {...props} />)
    return props
  }

  it('locates, toggles fullscreen and zooms', async () => {
    const user = userEvent.setup()
    const props = renderControls()

    await user.click(screen.getByRole('button', { name: controls.locate }))
    await user.click(screen.getByRole('button', { name: controls.enterFullscreen }))
    await user.click(screen.getByRole('button', { name: controls.zoomIn }))
    await user.click(screen.getByRole('button', { name: controls.zoomOut }))

    expect(props.onLocate).toHaveBeenCalledOnce()
    expect(props.onToggleFullscreen).toHaveBeenCalledOnce()
    expect(props.onZoomIn).toHaveBeenCalledOnce()
    expect(props.onZoomOut).toHaveBeenCalledOnce()
  })

  it('shows the location is being found and does not ask twice', () => {
    renderControls({ isLocating: true })

    const locate = screen.getByRole('button', { name: controls.locating })
    expect(locate).toBeDisabled()
    expect(locate).toHaveAttribute('aria-busy', 'true')
  })

  it('labels the fullscreen button for leaving fullscreen', () => {
    renderControls({ isFullscreen: true })
    expect(screen.getByRole('button', { name: controls.exitFullscreen })).toBeInTheDocument()
  })

  it('leaves Planet out of the menu when the server has no Planet key', async () => {
    const user = userEvent.setup()
    renderControls({}, { canUsePlanet: false })

    await user.click(screen.getByRole('button', { name: controls.basemap }))

    expect(
      await screen.findByRole('button', { name: language.projectAreaMap.basemaps.light })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: language.projectAreaMap.basemaps['planet-visual'] })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: language.projectAreaMap.basemaps['planet-analytic'] })
    ).not.toBeInTheDocument()
  })

  it('switches the basemap from its menu, Planet included', async () => {
    const user = userEvent.setup()
    const { basemapSettings } = renderControls()

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    expect(
      await screen.findByRole('button', { name: language.projectAreaMap.basemaps.satellite })
    ).toHaveAttribute('aria-pressed', 'true')
    // No month picker until a Planet basemap is picked.
    expect(screen.queryByRole('combobox', { name: controls.planetMonth })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: language.projectAreaMap.basemaps.light }))
    await user.click(
      screen.getByRole('button', { name: language.projectAreaMap.basemaps['planet-visual'] })
    )
    expect(basemapSettings.onBasemapChange).toHaveBeenNthCalledWith(1, 'light')
    expect(basemapSettings.onBasemapChange).toHaveBeenNthCalledWith(2, 'planet-visual')
  })

  it('picks a Planet month, showing the selected one', async () => {
    const user = userEvent.setup()
    const { basemapSettings } = renderControls(
      {},
      { basemap: 'planet-visual', planetMonths: ['2024-02', '2024-01'], planetMonth: '2024-02' }
    )

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    const picker = await screen.findByRole('combobox', { name: controls.planetMonth })
    expect(picker).toHaveTextContent('February 2024')
    await user.click(picker)
    await user.click(await screen.findByRole('option', { name: 'January 2024' }))
    expect(basemapSettings.onPlanetMonthChange).toHaveBeenCalledWith('2024-01')
  })

  it('says when Planet imagery cannot load', async () => {
    const user = userEvent.setup()
    renderControls({}, { basemap: 'planet-analytic', planetError: true })

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    expect(await screen.findByRole('alert')).toHaveTextContent(controls.planetUnavailable)
  })

  it('turns the mangrove extent layer on over any basemap', async () => {
    const user = userEvent.setup()
    const { basemapSettings } = renderControls()

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    await user.click(await screen.findByRole('switch', { name: controls.mangroveExtent }))
    expect(basemapSettings.onShowExtentChange).toHaveBeenCalledWith(true, expect.anything())
  })

  it('does not offer the extent layer without the GMW Mapbox token', async () => {
    const user = userEvent.setup()
    renderControls({}, { canShowExtent: false })

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    await screen.findByRole('button', { name: language.projectAreaMap.basemaps.satellite })
    expect(screen.queryByRole('switch', { name: controls.mangroveExtent })).not.toBeInTheDocument()
  })
})

describe('gmwTokenTransform', () => {
  const transform = gmwTokenTransform('gmw-token')

  it('uses the GMW token for GMW tilesets only', () => {
    expect(
      transform(
        'https://api.mapbox.com/v4/globalmangrovewatch.gmw_v4019_sen2_mng_all_zooms.json?secure&access_token=app-token'
      ).url
    ).toBe(
      'https://api.mapbox.com/v4/globalmangrovewatch.gmw_v4019_sen2_mng_all_zooms.json?secure=&access_token=gmw-token'
    )
    const satellite = 'https://api.mapbox.com/v4/mapbox.satellite.json?access_token=app-token'
    expect(transform(satellite).url).toBe(satellite)
    expect(transform('/api/planet/tiles/x').url).toBe('/api/planet/tiles/x')
  })
})
