// @ts-check
// Builds the service worker (src/sw.ts) after `next build`, precaching the build output and the
// prerendered pages. See docs/planning/OFFLINE_PLAN.md §4.1.
import { serwist } from '@serwist/next/config'

export default serwist({
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js'
})
