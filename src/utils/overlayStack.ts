import { nextTick, reactive } from 'vue'

export interface OverlayOptions {
  /** Stop the page behind from scrolling while this overlay is open. Default true. */
  lockScroll?: boolean
  /**
   * Let the browser/phone Back button close this overlay instead of leaving
   * the page. Default true.
   */
  closeOnBack?: boolean
}

interface OverlayItem {
  id: string
  close: () => unknown
  lockScroll: boolean
  closeOnBack: boolean
}

const stack = reactive<OverlayItem[]>([])

// --- Scroll lock -----------------------------------------------------------

let scrollLocked = false
let savedOverflow = ''
let savedPaddingRight = ''

function updateScrollLock(): void {
  if (typeof document === 'undefined') return
  const shouldLock = stack.some((i) => i.lockScroll)
  if (shouldLock === scrollLocked) return
  const root = document.documentElement
  if (shouldLock) {
    // Keep the layout from jumping when the desktop scrollbar disappears
    const scrollbar = window.innerWidth - root.clientWidth
    savedOverflow = root.style.overflow
    savedPaddingRight = root.style.paddingRight
    root.style.overflow = 'hidden'
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`
  } else {
    root.style.overflow = savedOverflow
    root.style.paddingRight = savedPaddingRight
  }
  scrollLocked = shouldLock
}

// --- Back button -------------------------------------------------------------
//
// While an overlay that closes on Back is open, one extra history entry with
// the same URL sits on top, so Back pops that entry (and closes the overlay)
// instead of leaving the page. Vue Router sees a popstate to the same URL,
// which changes nothing for it.

const MARKER = '__overlay'
// Whether our entry is the current history entry. Cleared before we pop it
// ourselves, so that popstate then closes nothing.
let markerPushed = false
// Set by the router while a navigation is running (see trackNavigation)
let navigationPending = false

function hasBackOverlay(): boolean {
  return stack.some((i) => i.closeOnBack)
}

function pushMarker(): void {
  if (markerPushed || typeof history === 'undefined') return
  // Keep the router's state fields so it doesn't think its state was lost
  history.pushState({ ...history.state, [MARKER]: true }, '')
  markerPushed = true
}

/** Remove our history entry after the last overlay was closed some other way. */
function dropMarker(): void {
  if (!markerPushed) return
  markerPushed = false
  // Wait a tick: a link inside the overlay may be starting a navigation,
  // which must not be undone by going back. If one runs, our entry stays
  // underneath it and is skipped when the user comes back to it.
  setTimeout(() => {
    if (navigationPending || hasBackOverlay()) return
    if (history.state?.[MARKER]) history.back()
  }, 0)
}

function onPopState(event: PopStateEvent): void {
  if (markerPushed) {
    // Back left our entry: close the top overlay that closes on Back
    markerPushed = false
    const top = [...stack].reverse().find((i) => i.closeOnBack)
    top?.close()
    // If it stayed open (e.g. it asked to confirm first), guard Back again
    setTimeout(updateHistory, 0)
    return
  }
  // Came back onto a stale entry of ours (left under a navigation): skip it
  if (event.state?.[MARKER] && !hasBackOverlay()) history.back()
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', onPopState)
}

function updateHistory(): void {
  if (hasBackOverlay()) pushMarker()
  else dropMarker()
}

// --- Public API ----------------------------------------------------------------

export const overlayStack = {
  register(id: string, close: () => unknown, options: OverlayOptions = {}) {
    // If already in stack, remove it first so we can move it to the top/end
    const idx = stack.findIndex((i) => i.id === id)
    if (idx !== -1) stack.splice(idx, 1)
    stack.push({
      id,
      close,
      lockScroll: options.lockScroll ?? true,
      closeOnBack: options.closeOnBack ?? true,
    })
    updateScrollLock()
    updateHistory()
  },

  unregister(id: string) {
    const idx = stack.findIndex((i) => i.id === id)
    if (idx !== -1) {
      stack.splice(idx, 1)
      updateScrollLock()
      updateHistory()
    }
  },

  /**
   * Resolves when the history entry of overlays that just closed is gone. Wait
   * for it before navigating on from an overlay, or the entry stays under the
   * new page.
   */
  async historySettled(): Promise<void> {
    if (hasBackOverlay() || !history.state?.[MARKER]) return
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timeout)
        window.removeEventListener('popstate', done)
        resolve()
      }
      const timeout = setTimeout(done, 500)
      window.addEventListener('popstate', done)
    })
  },

  /**
   * Closes one overlay if it is open. Resolves false when it stayed open,
   * e.g. because the user chose to keep editing.
   */
  async close(id: string): Promise<boolean> {
    await stack.find((i) => i.id === id)?.close()
    await nextTick()
    return !stack.some((i) => i.id === id)
  },

  /** Whether something that covers the page is open, apart from `except`. */
  blocked(except: string[] = []): boolean {
    return stack.some((i) => i.lockScroll && !except.includes(i.id))
  },

  /** Whether any overlay is open */
  get size(): number {
    return stack.length
  },
}

/** Lets the router tell the stack when a navigation is running. */
export function trackNavigation(router: {
  beforeEach: (guard: () => void) => unknown
  afterEach: (guard: () => void) => unknown
  onError: (handler: () => void) => unknown
}): void {
  router.beforeEach(() => {
    navigationPending = true
  })
  const done = () => {
    navigationPending = false
  }
  router.afterEach(done)
  router.onError(done)
}

// Escape closes the top-most overlay
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || stack.length === 0) return
    const top = stack[stack.length - 1]
    top.close()
    e.preventDefault()
    e.stopPropagation()
  })
}
