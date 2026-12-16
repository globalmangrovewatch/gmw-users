import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { DrawControls, ViewControls, type Basemap } from '@/components/map/MapControls'
import language from '@/language'

const controls = language.projectAreaMap.controls

describe('DrawControls', () => {
  it('offers drawing and disables delete while there is no site area', () => {
    render(
      <DrawControls
        hasArea={false}
        isEditing={false}
        onEdit={vi.fn<() => void>()}
        onDelete={vi.fn<() => void>()}
      />
    )
    expect(screen.getByRole('button', { name: controls.drawArea })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: controls.deleteArea })).toBeDisabled()
  })

  it('edits and deletes an existing site area', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn<() => void>()
    const onDelete = vi.fn<() => void>()
    render(<DrawControls hasArea isEditing onEdit={onEdit} onDelete={onDelete} />)

    const edit = screen.getByRole('button', { name: controls.editArea })
    expect(edit).toHaveAttribute('aria-pressed', 'true')
    await user.click(edit)
    await user.click(screen.getByRole('button', { name: controls.deleteArea }))
    expect(onEdit).toHaveBeenCalledOnce()
    expect(onDelete).toHaveBeenCalledOnce()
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
