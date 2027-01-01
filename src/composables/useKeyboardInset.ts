import { ref, onMounted, onUnmounted, type Ref } from 'vue'

// Below this many pixels we treat the difference as browser chrome (URL bar
// collapsing, rounding), not an on-screen keyboard.
const KEYBOARD_THRESHOLD = 80

/**
 * What is visible of the page while the on-screen keyboard is open.
 *
 * Mobile browsers (iOS Safari, Chrome on Android since v108) shrink only the
 * visual viewport when the keyboard opens, so `position: fixed; bottom: 0`
 * elements end up behind the keyboard.
 */
export function useVisualViewport(): {
  /** Height the keyboard covers in CSS pixels, or 0 when none is open */
  inset: Ref<number>
  /** How far the visible part is scrolled down within the page's area (iOS) */
  offsetTop: Ref<number>
} {
  const inset = ref(0)
  const offsetTop = ref(0)
  const vv = typeof window !== 'undefined' ? window.visualViewport : null

  const update = (): void => {
    if (!vv) return
    const covered = window.innerHeight - (vv.height + vv.offsetTop)
    inset.value = covered > KEYBOARD_THRESHOLD ? Math.round(covered) : 0
    offsetTop.value = Math.round(vv.offsetTop)
  }

  onMounted(() => {
    if (!vv) return
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
  })

  onUnmounted(() => {
    if (!vv) return
    vv.removeEventListener('resize', update)
    vv.removeEventListener('scroll', update)
  })

  return { inset, offsetTop }
}

/**
 * Height that the on-screen keyboard covers, or 0. Use it as the `bottom` of a
 * fixed element to keep it visible above the keyboard.
 */
export function useKeyboardInset(): Ref<number> {
  return useVisualViewport().inset
}
