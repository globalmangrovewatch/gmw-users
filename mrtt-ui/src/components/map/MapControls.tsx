'use client'

import type { ComponentProps, ReactNode } from 'react'
import {
  LuCheck,
  LuLayers,
  LuLocateFixed,
  LuMinimize,
  LuMinus,
  LuPencil,
  LuPlus,
  LuTrash2
} from 'react-icons/lu'

import DrawPolygon from '@/components/svgs/DrawPolygon'
import Fullscreen from '@/components/svgs/Fullscreen'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import language from '@/language'
import { cn } from '@/lib/cn'

const controlsLanguage = language.projectAreaMap.controls

export const basemaps = ['satellite', 'light'] as const
export type Basemap = (typeof basemaps)[number]

const surfaceClassName = 'bg-white text-black drop-shadow-[0px_4px_6px_#00000014]'
const buttonClassName =
  'flex size-12 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-black outline-none hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent aria-pressed:text-brand-800'

type MapControlButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> & { label: string }

/** A 48px icon button; the label is its accessible name and tooltip. */
function MapControlButton({ label, className, type = 'button', ...props }: MapControlButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(buttonClassName, className)}
      {...props}
    />
  )
}

/** A white pill of stacked buttons, e.g. zoom in and out. */
function MapControlGroup({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      role='group'
      className={cn(
        surfaceClassName,
        'flex w-12 flex-col overflow-hidden rounded-full [&>button]:rounded-none',
        className
      )}
      {...props}
    />
  )
}

/** A single round button. */
function MapControlRoundButton({ className, ...props }: MapControlButtonProps) {
  return <MapControlButton className={cn(surfaceClassName, 'rounded-full', className)} {...props} />
}

type DrawControlsProps = {
  hasArea: boolean
  isDrawing: boolean
  isEditing: boolean
  onDraw: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Top-left: draw a new polygon, edit the site area, and delete it. */
export function DrawControls({
  hasArea,
  isDrawing,
  isEditing,
  onDraw,
  onEdit,
  onDelete
}: DrawControlsProps) {
  return (
    <MapControlGroup className='absolute top-4 left-4 z-1'>
      <MapControlButton
        label={controlsLanguage.drawPolygon}
        aria-pressed={isDrawing}
        onClick={onDraw}>
        <DrawPolygon className='size-6' />
      </MapControlButton>
      <MapControlButton
        label={controlsLanguage.editArea}
        aria-pressed={isEditing}
        disabled={!hasArea}
        onClick={onEdit}>
        <LuPencil className='size-6' aria-hidden='true' />
      </MapControlButton>
      <MapControlButton label={controlsLanguage.deleteArea} disabled={!hasArea} onClick={onDelete}>
        <LuTrash2 className='size-6' aria-hidden='true' />
      </MapControlButton>
    </MapControlGroup>
  )
}

type ViewControlsProps = {
  isFullscreen: boolean
  onToggleFullscreen: () => void
  onLocate: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  basemap: Basemap
  onBasemapChange: (basemap: Basemap) => void
  /** Where the basemap menu mounts, so it stays visible in fullscreen. */
  menuContainer: HTMLElement | null
}

/** Bottom-right: locate, fullscreen, basemap and zoom. */
export function ViewControls({
  isFullscreen,
  onToggleFullscreen,
  onLocate,
  onZoomIn,
  onZoomOut,
  basemap,
  onBasemapChange,
  menuContainer
}: ViewControlsProps) {
  return (
    <div className='absolute right-4 bottom-4 z-1 flex w-12 flex-col gap-2'>
      <MapControlRoundButton label={controlsLanguage.locate} onClick={onLocate}>
        <LuLocateFixed className='size-6' aria-hidden='true' />
      </MapControlRoundButton>
      <MapControlRoundButton
        label={isFullscreen ? controlsLanguage.exitFullscreen : controlsLanguage.enterFullscreen}
        aria-pressed={isFullscreen}
        onClick={onToggleFullscreen}>
        {isFullscreen ? (
          <LuMinimize className='size-4' aria-hidden='true' />
        ) : (
          <Fullscreen className='size-4' />
        )}
      </MapControlRoundButton>
      <BasemapMenu value={basemap} onChange={onBasemapChange} container={menuContainer}>
        <LuLayers className='size-4' aria-hidden='true' />
      </BasemapMenu>
      <MapControlGroup>
        <MapControlButton label={controlsLanguage.zoomIn} onClick={onZoomIn}>
          <LuPlus className='size-4' aria-hidden='true' />
        </MapControlButton>
        <MapControlButton label={controlsLanguage.zoomOut} onClick={onZoomOut}>
          <LuMinus className='size-4' aria-hidden='true' />
        </MapControlButton>
      </MapControlGroup>
    </div>
  )
}

type BasemapMenuProps = {
  value: Basemap
  onChange: (basemap: Basemap) => void
  container: HTMLElement | null
  children: ReactNode
}

function BasemapMenu({ value, onChange, container, children }: BasemapMenuProps) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={controlsLanguage.basemap}
        title={controlsLanguage.basemap}
        className={cn(buttonClassName, surfaceClassName, 'rounded-full')}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        side='left'
        align='center'
        sideOffset={8}
        container={container ?? undefined}
        className='flex flex-col gap-1 space-y-0 rounded-2xl p-2'>
        <p className='px-2 text-xs font-bold tracking-[1px] uppercase'>
          {controlsLanguage.basemap}
        </p>
        {basemaps.map((basemap) => (
          <button
            key={basemap}
            type='button'
            aria-pressed={value === basemap}
            onClick={() => onChange(basemap)}
            className='flex cursor-pointer items-center justify-between gap-4 rounded-lg border-0 bg-transparent px-2 py-1.5 text-left text-sm text-text hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none aria-pressed:font-bold'>
            {language.projectAreaMap.basemaps[basemap]}
            <LuCheck
              className={cn('size-4 text-brand-800', value !== basemap && 'invisible')}
              aria-hidden='true'
            />
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
