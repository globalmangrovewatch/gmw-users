import area from '@turf/area'
import { render, screen } from '@testing-library/react'
import type { Feature, Polygon } from 'geojson'

import MapDrawInfo from '@/components/MapDrawInfo'

// About 111 m × 111 m at the equator: roughly 1.24 hectares.
const smallSquare: Feature<Polygon> = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [0.001, 0],
        [0.001, 0.001],
        [0, 0.001],
        [0, 0]
      ]
    ]
  }
}

describe('MapDrawInfo', () => {
  it('shows the site area in hectares rounded to two decimals', () => {
    const hectares = area(smallSquare) / 10_000
    expect(hectares).toBeCloseTo(1.24, 2)

    render(<MapDrawInfo polygons={[smallSquare]} lineCount={0} pointCount={0} />)
    expect(
      screen.getByText(`Site Area: ${Math.round(hectares * 100) / 100} ha`)
    ).toBeInTheDocument()
  })

  it('adds up every polygon and separates thousands', () => {
    // 1,000 copies of the square: about 1,236 hectares.
    const polygons = Array.from({ length: 1000 }, () => smallSquare)
    const hectares = (area(smallSquare) * 1000) / 10_000

    render(<MapDrawInfo polygons={polygons} lineCount={0} pointCount={0} />)
    expect(
      screen.getByText(
        `Site Area: ${hectares.toLocaleString('en-US', { maximumFractionDigits: 2 })} ha`
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/km²/)).not.toBeInTheDocument()
  })

  it('reports dropped lines and points and the upload error', () => {
    render(<MapDrawInfo polygons={[]} lineCount={2} pointCount={1} error='Bad file' />)
    expect(screen.queryByText(/Site Area/)).not.toBeInTheDocument()
    expect(screen.getByText(/Uploaded file contains/)).toBeInTheDocument()
    expect(screen.getByText('Bad file')).toBeInTheDocument()
  })
})
