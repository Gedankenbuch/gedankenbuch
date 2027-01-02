import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/** Left out at the top and bottom of the window, where bars lie on top of the timeline */
const COVERED = 64

/** Where the entry being written is, once the timeline was scrolled so far that it is out of sight */
export function useEntryAway(
  entry: () => HTMLElement | null | undefined,
): Ref<'above' | 'below' | null> {
  const away = ref<'above' | 'below' | null>(null)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    const el = entry()
    if (!el || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver(
      (changes) => {
        const { isIntersecting, boundingClientRect } = changes[changes.length - 1]
        away.value = isIntersecting ? null : boundingClientRect.top < COVERED ? 'above' : 'below'
      },
      { rootMargin: `-${COVERED}px 0px -${COVERED}px 0px` },
    )
    observer.observe(el)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return away
}
