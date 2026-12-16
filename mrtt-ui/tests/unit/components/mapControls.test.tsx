import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { DrawControls, ViewControls, type Basemap } from '@/components/map/MapControls'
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
  const renderControls = (overrides: Partial<Parameters<typeof ViewControls>[0]> = {}) => {
    const props = {
      isFullscreen: false,
      onToggleFullscreen: vi.fn<() => void>(),
      onLocate: vi.fn<() => void>(),
      onZoomIn: vi.fn<() => void>(),
      onZoomOut: vi.fn<() => void>(),
      basemap: 'satellite' as const,
      onBasemapChange: vi.fn<(basemap: Basemap) => void>(),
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

  it('labels the fullscreen button for leaving fullscreen', () => {
    renderControls({ isFullscreen: true })
    expect(screen.getByRole('button', { name: controls.exitFullscreen })).toBeInTheDocument()
  })

  it('switches the basemap from its menu', async () => {
    const user = userEvent.setup()
    const props = renderControls()

    await user.click(screen.getByRole('button', { name: controls.basemap }))
    expect(
      await screen.findByRole('button', { name: language.projectAreaMap.basemaps.satellite })
    ).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: language.projectAreaMap.basemaps.light }))
    expect(props.onBasemapChange).toHaveBeenCalledWith('light')
  })
})
