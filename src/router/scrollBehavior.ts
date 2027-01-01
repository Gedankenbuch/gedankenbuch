import { ENTRY_DOM_ID_PREFIX } from '@/utils/entryDomId'
import { START_LOCATION, type RouterScrollBehavior } from 'vue-router'

/** Where the page scrolls to after a navigation. */
export const scrollBehavior: RouterScrollBehavior = (to, from, savedPosition) => {
  // Closing an overlay goes back over its same-URL history entry (see
  // overlayStack.ts). The page never changed, so leave the scroll alone. A link
  // to the current page is different: the router passes the very same route
  // object twice then, and it should still scroll to the top.
  if (from !== START_LOCATION && to !== from && to.fullPath === from.fullPath) return false
  if (savedPosition) return savedPosition
  // The documentation can be read, and scrolled, before the app has started
  if (from === START_LOCATION && !to.hash && window.scrollY > 0) return false
  // The timeline scrolls to its entries itself, once they are loaded
  if (to.hash.startsWith('#' + ENTRY_DOM_ID_PREFIX)) return false
  if (to.hash) return { el: to.hash }
  return { top: 0 }
}
