'use client'

import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css'
import 'mapbox-gl/dist/mapbox-gl.css'

import type MapboxDraw from '@mapbox/mapbox-gl-draw'
import { useQuery } from '@tanstack/react-query'
import turfBbox from '@turf/bbox'
import type { BBox, Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson'
import { LngLat } from 'mapbox-gl'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps
} from 'react'
import { useDropzone, type Accept, type FileRejection } from 'react-dropzone'
import { LuUpload, LuX } from 'react-icons/lu'
import Map, { Layer, Marker, ScaleControl, Source, type MapRef } from 'react-map-gl/mapbox'

import { gmwTokenTransform, MangroveExtentLayer, PlanetLayer } from '@/components/map/BasemapLayers'
import drawStyles from '@/components/map/drawStyles'
import { DrawControls, ViewControls, type Basemap } from '@/components/map/MapControls'
import MapDrawControl from '@/components/MapDrawControl'
import MapDrawInfo from '@/components/MapDrawInfo'
import emptyFeatureCollection from '@/data/emptyFeatureCollection'
import { useDeviceLocation } from '@/hooks/useDeviceLocation'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import language from '@/language'
import { cn } from '@/lib/cn'
import { env } from '@/lib/env'
import handleFileLoadEvent from '@/library/handleFileLoadEvent'
import { isPlanetBasemap } from '@/lib/planet'
import { planetQueries } from '@/queries/planet'

const MAPBOX_TOKEN = env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN
const GMW_MAPBOX_TOKEN = env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN_GMW
// The map reads this once, when it is created.
const transformRequest = GMW_MAPBOX_TOKEN ? gmwTokenTransform(GMW_MAPBOX_TOKEN) : undefined

// One light style for every basemap: satellite imagery is a raster layer shown under its roads and
// labels. Swapping the whole style instead would wipe the draw layers and the polygon with them.
const MAP_STYLE = 'mapbox://styles/mapbox/light-v11'
const DEFAULT_BASEMAP: Basemap = 'satellite'

// Matches the design's scale bar: white text on translucent black.
// Fullscreen can also end from Escape or the browser's own UI, so it is read from the document.
const subscribeToFullscreen = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}

const scaleStyle = {
  background: 'rgb(0 0 0 / 0.3)',
  borderColor: '#fff',
  color: '#fff',
  fontSize: 14,
  lineHeight: '20px',
  padding: '0 4px'
}

// GeoJSON, KML and zipped shapefiles. Browsers often report no or a generic type for these,
// so the extensions are listed too.
const acceptedFiles: Accept = {
  'application/json': ['.json', '.geojson'],
  'application/geo+json': ['.geojson'],
  'application/vnd.geo+json': ['.geojson'],
  'application/vnd.google-earth.kml+xml': ['.kml'],
  'application/zip': ['.zip'],
  'application/x-zip-compressed': ['.zip'],
  'multipart/x-zip': ['.zip'],
  'application/octet-stream': ['.zip', '.geojson', '.kml']
}

const lineTypes = ['LineString', 'MultiLineString']
const pointTypes = ['Point', 'MultiPoint']
const polygonTypes = ['Polygon', 'MultiPolygon']

type SiteAreaFeatureCollection = FeatureCollection<Geometry | null>

const isPolygon = (feature: Feature<Geometry | null>): feature is Feature<Polygon | MultiPolygon> =>
  !!feature.geometry && polygonTypes.includes(feature.geometry.type)

const countOfType = (features: Feature<Geometry | null>[], types: string[]) =>
  features.filter((feature) => !!feature.geometry && types.includes(feature.geometry.type)).length

type ProjectAreaMapProps = Omit<ComponentProps<'div'>, 'children'> & {
  /** [west, south, east, north] to fit the map to; undefined zooms out. */
  extent?: BBox | number[]
  setExtent: (extent: BBox | undefined) => void
  height?: string
  siteAreaFeatureCollection?: SiteAreaFeatureCollection
  setSiteAreaFeatureCollection: (featureCollection: SiteAreaFeatureCollection) => void
}

/** Draw the site area on a map, or upload it from a GeoJSON, KML or zipped shapefile. */
function ProjectAreaMap({
  extent,
  setExtent,
  height = '400px',
  siteAreaFeatureCollection = emptyFeatureCollection as unknown as SiteAreaFeatureCollection,
  setSiteAreaFeatureCollection,
  className,
  ...props
}: ProjectAreaMapProps) {
  const mapRef = useRef<MapRef>(null)
  // The MapboxDraw instance, set by MapDrawControl once the map has created it.
  const drawControlRef = useRef<MapboxDraw | null>(null)
  const [uploadedFileName, setUploadedFileName] = useState<string>()
  const [uploadLineCount, setUploadLineCount] = useState(0)
  const [uploadPointCount, setUploadPointCount] = useState(0)
  const [error, setError] = useState<string>()
  const containerRef = useRef<HTMLDivElement>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [pickedBasemap, setBasemap] = useState<Basemap>(DEFAULT_BASEMAP)
  // The picked Planet month; until one is picked, the newest.
  const [pickedPlanetMonth, setPickedPlanetMonth] = useState<string>()
  const [showExtent, setShowExtent] = useState(false)
  const isOnline = useOnlineStatus()
  const { data: planetAvailable = false } = useQuery(planetQueries.availability())
  // Planet tiles come through this app's proxy and are never kept on the device, so offline they
  // are not offered and satellite shows instead. The Mapbox content viewed online is kept
  // (lib/offline/mapCache.ts).
  const canUsePlanet = isOnline && planetAvailable
  const basemap: Basemap =
    !canUsePlanet && isPlanetBasemap(pickedBasemap) ? 'satellite' : pickedBasemap
  const planetBasemap = isPlanetBasemap(basemap) ? basemap : undefined
  const { location, isLocating, locate } = useDeviceLocation()
  const planetMonthsQuery = useQuery({
    ...planetQueries.months(planetBasemap ?? 'planet-visual'),
    enabled: !!planetBasemap
  })
  const planetMonths = planetBasemap ? planetMonthsQuery.data : undefined
  const planetMonth =
    pickedPlanetMonth && planetMonths?.includes(pickedPlanetMonth)
      ? pickedPlanetMonth
      : planetMonths?.[0]
  // The first label layer of the style; satellite imagery goes under it so names stay readable.
  const [labelLayerId, setLabelLayerId] = useState<string>()
  const [drawMode, setDrawMode] = useState<string>('draw_polygon')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const hasArea = siteAreaFeatureCollection.features.length > 0

  const isFullscreen = useSyncExternalStore(
    subscribeToFullscreen,
    () => !!containerRef.current && document.fullscreenElement === containerRef.current,
    () => false
  )

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const animationProps = { padding: 40, duration: 1000 }

    try {
      if (extent) {
        map.fitBounds(
          [new LngLat(extent[0]!, extent[1]!).wrap(), new LngLat(extent[2]!, extent[3]!).wrap()],
          animationProps
        )
      } else {
        map.zoomTo(0, animationProps)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [extent])

  const onMapLoad = () => {
    const layers = mapRef.current?.getStyle()?.layers ?? []
    setLabelLayerId(layers.find((layer) => layer.type === 'symbol')?.id)
    if (siteAreaFeatureCollection.features.length && drawControlRef.current) {
      // Saved site areas only hold drawn polygons, so every feature has a geometry.
      const saved = siteAreaFeatureCollection as FeatureCollection
      drawControlRef.current.add(saved)
      setExtent(turfBbox(saved))
    }
  }

  const onDrop = async (files: File[], rejections: FileRejection[]) => {
    const draw = drawControlRef.current
    if (rejections.length) {
      setError(`${language.projectAreaMap.uploadErrorPrefix}: ${rejections[0]!.errors[0]?.message}`)
      return
    }
    if (!draw || !files.length) return

    try {
      const result = await handleFileLoadEvent(files)
      if (!result) throw new Error('Unsupported file')
      // A zip with several shapefiles gives one collection per shapefile.
      const features = (Array.isArray(result) ? result : [result]).flatMap(
        (collection) => collection.features as Feature<Geometry | null>[]
      )

      setUploadLineCount(countOfType(features, lineTypes))
      setUploadPointCount(countOfType(features, pointTypes))

      draw.deleteAll()
      draw.add({ type: 'FeatureCollection', features: features.filter(isPolygon) })
      setUploadedFileName(files[0]!.name)
      setError(undefined)
    } catch (e) {
      setError(`${language.projectAreaMap.uploadErrorPrefix}: ${e}`)
    }
    setSiteAreaFeatureCollection(draw.getAll())
  }

  const onRemoveUpload = () => {
    drawControlRef.current?.deleteAll()
    setUploadedFileName(undefined)
    setUploadLineCount(0)
    setUploadPointCount(0)
    setSiteAreaFeatureCollection(emptyFeatureCollection as unknown as SiteAreaFeatureCollection)
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: acceptedFiles,
    maxFiles: 1,
    multiple: false
  })

  const syncFromDraw = useCallback(() => {
    if (drawControlRef.current) setSiteAreaFeatureCollection(drawControlRef.current.getAll())
  }, [setSiteAreaFeatureCollection])

  // Starts a new polygon; it is added to the site area next to the ones already drawn.
  const onDraw = () => {
    const draw = drawControlRef.current
    if (!draw) return
    draw.changeMode('draw_polygon')
    setDrawMode('draw_polygon')
  }

  // Edits the selected polygon, or the first one.
  const onEdit = () => {
    const draw = drawControlRef.current
    if (!draw) return
    const featureId = selectedIds[0] ?? draw.getAll().features[0]?.id
    if (featureId === undefined) return
    draw.changeMode('direct_select', { featureId: String(featureId) })
    setDrawMode('direct_select')
  }

  // Deletes the selected polygons, or the whole area when none is selected, then starts drawing.
  // draw.delete fires no draw.delete event, so the form is synced here.
  const onDelete = () => {
    const draw = drawControlRef.current
    if (!draw) return
    if (selectedIds.length) draw.delete(selectedIds)
    else draw.deleteAll()
    setSelectedIds([])
    syncFromDraw()
    draw.changeMode('draw_polygon')
    setDrawMode('draw_polygon')
  }

  const onToggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void containerRef.current?.requestFullscreen()
  }

  const onLocate = () =>
    locate(({ longitude, latitude }) => {
      mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 15 })
    })

  return (
    <div className={cn('flex flex-col gap-2.5', className)} {...props}>
      <p className='text-sm'>{language.projectAreaMap.siteAreaInstructions}</p>
      <div
        {...getRootProps({
          className: cn(
            'relative z-1 my-2.5 flex min-h-25 cursor-pointer flex-col items-center justify-center gap-2 rounded border-2 border-dashed border-black/25 bg-white p-5 text-center text-[10px] text-text transition-colors hover:border-brand-800 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:outline-none',
            isDragActive && 'border-brand-800 bg-brand-100'
          )
        })}>
        <input {...getInputProps()} aria-label={language.projectAreaMap.dropzoneText} />
        <LuUpload className='size-6 text-brand-800 shrink-0' aria-hidden='true' />
        <span>{language.projectAreaMap.dropzoneText}</span>
      </div>
      {uploadedFileName ? (
        <div className='flex items-center gap-2 text-sm'>
          <span>{uploadedFileName}</span>
          <button
            type='button'
            onClick={onRemoveUpload}
            aria-label={`Remove ${uploadedFileName}`}
            className='flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-text hover:bg-brand-100'>
            <LuX className='size-4 shrink-0' aria-hidden='true' />
          </button>
        </div>
      ) : null}
      <div
        ref={(element) => {
          containerRef.current = element
          setContainer(element)
        }}
        className='relative bg-white'>
        <Map
          ref={mapRef}
          mapboxAccessToken={MAPBOX_TOKEN}
          style={{ width: '100%', height: isFullscreen ? '100vh' : height }}
          initialViewState={{ longitude: 0, latitude: 0, zoom: 0.5 }}
          mapStyle={MAP_STYLE}
          projection='mercator'
          transformRequest={transformRequest}
          onLoad={onMapLoad}>
          {labelLayerId ? (
            <Source id='satellite' type='raster' url='mapbox://mapbox.satellite' tileSize={256}>
              <Layer
                id='satellite'
                type='raster'
                beforeId={labelLayerId}
                layout={{ visibility: basemap === 'satellite' ? 'visible' : 'none' }}
              />
            </Source>
          ) : null}
          {labelLayerId ? (
            <MangroveExtentLayer visible={showExtent} beforeId={labelLayerId} />
          ) : null}
          {labelLayerId && planetBasemap && planetMonth ? (
            <PlanetLayer basemap={planetBasemap} month={planetMonth} />
          ) : null}
          <MapDrawControl
            drawRef={drawControlRef}
            displayControlsDefault={false}
            controls={{}}
            styles={drawStyles}
            defaultMode='draw_polygon'
            onCreate={syncFromDraw}
            onUpdate={syncFromDraw}
            onDelete={syncFromDraw}
            onModeChange={({ mode }) => setDrawMode(mode)}
            onSelectionChange={({ features }) =>
              setSelectedIds(features.flatMap(({ id }) => (id === undefined ? [] : [String(id)])))
            }
          />
          {location ? (
            <Marker longitude={location.longitude} latitude={location.latitude}>
              <span
                role='img'
                aria-label={language.projectAreaMap.yourLocation}
                className='block size-4 rounded-full border-2 border-white bg-blue-600 shadow-[0_0_0_6px_rgb(37_99_235/0.25)]'
              />
            </Marker>
          ) : null}
          <ScaleControl position='bottom-left' style={scaleStyle} />
        </Map>
        <DrawControls
          hasArea={hasArea}
          isDrawing={drawMode === 'draw_polygon'}
          isEditing={drawMode === 'direct_select'}
          onDraw={onDraw}
          onEdit={onEdit}
          onDelete={onDelete}
        />
        <ViewControls
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
          onLocate={onLocate}
          isLocating={isLocating}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
          basemapSettings={{
            basemap,
            onBasemapChange: setBasemap,
            planetMonths,
            planetMonth,
            onPlanetMonthChange: setPickedPlanetMonth,
            canUsePlanet,
            planetError: !!planetBasemap && planetMonthsQuery.isError,
            canShowExtent: !!GMW_MAPBOX_TOKEN,
            showExtent,
            onShowExtentChange: setShowExtent
          }}
          menuContainer={container}
        />
      </div>
      {isOnline ? null : (
        <p role='status' className='text-sm text-text'>
          {language.projectAreaMap.offlineMapNote}
        </p>
      )}
      <MapDrawInfo
        polygons={siteAreaFeatureCollection.features.filter(isPolygon)}
        lineCount={uploadLineCount}
        pointCount={uploadPointCount}
        error={error}
      />
    </div>
  )
}

export default ProjectAreaMap
export type { ProjectAreaMapProps }
