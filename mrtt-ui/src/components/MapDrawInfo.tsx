import area from '@turf/area'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import { memo, type ComponentProps } from 'react'

import { ErrorText } from '@/components/ui/typography'
import language from '@/language'
import { cn } from '@/lib/cn'

type MapDrawInfoProps = Omit<ComponentProps<'div'>, 'children'> & {
  polygons: Feature<Polygon | MultiPolygon>[]
  /** Lines and points in the last uploaded file, which the site area leaves out. */
  lineCount: number
  pointCount: number
  error?: string
}

const SQUARE_METRES_PER_HECTARE = 10_000
const hectareFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** Site area in hectares under the map, plus what an upload left out and any upload error. */
function MapDrawInfo({
  polygons,
  lineCount,
  pointCount,
  error,
  className,
  ...props
}: MapDrawInfoProps) {
  const polygonAreaHectares = polygons.reduce(
    (sum, polygon) => sum + area(polygon) / SQUARE_METRES_PER_HECTARE,
    0
  )

  return (
    <div className={cn('flex flex-col gap-1 text-sm', className)} {...props}>
      {polygonAreaHectares > 0 && (
        <p>
          {language.projectAreaMap.siteArea}: {hectareFormat.format(polygonAreaHectares)} ha
        </p>
      )}
      {!!(lineCount || pointCount) && (
        <p>{language.projectAreaMap.getLineAndPointCounts(lineCount, pointCount)}</p>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </div>
  )
}

export default memo(MapDrawInfo)
export type { MapDrawInfoProps }
