import { findShownEntry } from '@/utils/entryDomId'

/** How long the entry is kept in place while pictures above it load */
const HOLD_MS = 5000

const USER_EVENTS = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const

let releaseHold: (() => void) | null = null
let heldId = ''

/** The entry the timeline just jumped to, until the user does something else. */
export function isHoldingEntry(): boolean {
  return releaseHold !== null
}

/** The heading of the day if the entry is the first below it, otherwise the entry. */
function topOf(entryId: string): HTMLElement | null {
  const entry = findShownEntry(entryId)
  const day = entry?.closest<HTMLElement>('.day-container')
  return day && day.querySelector('.day-entries > *') === entry ? day : entry
}

function align(entryId: string): boolean {
  const target = topOf(entryId)
  if (!target) return false
  const timeline = target.closest<HTMLElement>('.timeline')
  if (timeline) {
    // The last entries of the diary have too little below them to reach the
    // top of the window, so an older entry would be on show instead
    const above = target.getBoundingClientRect().top - timeline.getBoundingClientRect().top
    timeline.style.minHeight = `${Math.ceil(above + window.innerHeight)}px`
  }
  target.scrollIntoView({ block: 'start' })
  return true
}

/** Puts the entry back in its place, if it is still kept there. */
export function realignEntry(): void {
  if (isHoldingEntry()) align(heldId)
}

/** Takes back the room that scrollToEntry() made below the last entries. */
export function clearRoomBelow(timeline: HTMLElement | null | undefined): void {
  if (timeline) timeline.style.minHeight = ''
}

/**
 * Scrolls the timeline so that an entry is at the top of the window, also when
 * it is the oldest one. It stays there while what is above it changes height,
 * until the user scrolls, taps or types.
 */
export function scrollToEntry(entryId: string): boolean {
  releaseHold?.()
  if (!align(entryId)) return false

  const timeline = findShownEntry(entryId)?.closest('.timeline')
  if (!timeline || typeof ResizeObserver === 'undefined') return true

  const observer = new ResizeObserver(() => {
    if (timeline.isConnected) align(entryId)
    else release()
  })
  const timer = setTimeout(release, HOLD_MS)

  function release() {
    observer.disconnect()
    clearTimeout(timer)
    for (const name of USER_EVENTS) window.removeEventListener(name, release, true)
    releaseHold = null
  }

  releaseHold = release
  heldId = entryId
  for (const name of USER_EVENTS) {
    window.addEventListener(name, release, { capture: true, passive: true })
  }
  // The timeline itself keeps its height while the room below it is in use
  for (const part of timeline.children) observer.observe(part)
  return true
}
