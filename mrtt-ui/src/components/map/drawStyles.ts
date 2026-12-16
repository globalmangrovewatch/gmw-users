// Mapbox GL Draw layers for the site area. The default theme draws a thin light-blue line that
// disappears on satellite imagery; this one uses the brand teal over a white halo, so the polygon
// reads on both light and satellite basemaps. Colours mirror --color-brand-800 and --color-grey-400
// in globals.css (map paint properties cannot read CSS variables).

const teal = '#00857f'
const white = '#ffffff'
const grey = '#939393'

const isActive = ['==', ['get', 'active'], 'true']

const drawStyles = [
  {
    id: 'gl-draw-polygon-fill',
    type: 'fill',
    filter: ['all', ['==', '$type', 'Polygon']],
    paint: { 'fill-color': teal, 'fill-opacity': ['case', isActive, 0.2, 0.12] }
  },
  // Wider white line under the teal one, for contrast on dark imagery.
  {
    id: 'gl-draw-lines-halo',
    type: 'line',
    filter: ['any', ['==', '$type', 'LineString'], ['==', '$type', 'Polygon']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': white, 'line-width': 6, 'line-opacity': 0.7 }
  },
  {
    id: 'gl-draw-lines',
    type: 'line',
    filter: ['any', ['==', '$type', 'LineString'], ['==', '$type', 'Polygon']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': teal, 'line-width': 3 }
  },
  {
    id: 'gl-draw-point',
    type: 'circle',
    filter: ['all', ['==', '$type', 'Point'], ['==', 'meta', 'feature']],
    paint: {
      'circle-radius': ['case', isActive, 6, 5],
      'circle-color': white,
      'circle-stroke-color': grey,
      'circle-stroke-width': 1
    }
  },
  // Vertices show while drawing or editing.
  {
    id: 'gl-draw-vertex',
    type: 'circle',
    filter: [
      'all',
      ['==', '$type', 'Point'],
      ['==', 'meta', 'vertex'],
      ['!=', 'mode', 'simple_select']
    ],
    paint: {
      'circle-radius': ['case', isActive, 7, 5],
      'circle-color': white,
      'circle-stroke-color': ['case', isActive, teal, grey],
      'circle-stroke-width': ['case', isActive, 2, 1]
    }
  },
  // Dragging a midpoint adds a vertex.
  {
    id: 'gl-draw-midpoint',
    type: 'circle',
    filter: ['all', ['==', 'meta', 'midpoint']],
    paint: {
      'circle-radius': 4,
      'circle-color': teal,
      'circle-stroke-color': white,
      'circle-stroke-width': 1
    }
  }
]

export default drawStyles
