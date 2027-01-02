import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/** The element that scrolls `el`, or null for the page itself */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let parent = el.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body) return null
    if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) return parent
  }
  return null
}

/**
 * Whether the title has scrolled up behind the line that sticks above it, so
 * that the line can show the title instead. `near` turns the watching on, as a
 * diary has many entries.
 */
export function useTitleAway(
  title: Readonly<Ref<HTMLElement | null>>,
  line: Readonly<Ref<HTMLElement | null>>,
  near: Readonly<Ref<boolean>>,
  /** How much of the top is covered; otherwise all of the line */
  depth?: number,
): Ref<boolean> {
  const away = ref(false)
  let observer: IntersectionObserver | undefined

  const stop = () => {
    observer?.disconnect()
    observer = undefined
  }

  watch(
    [title, line, near],
    () => {
      stop()
      if (!title.value || !line.value || !near.value) {
        away.value = false
        return
      }
      const covered = (parseFloat(getComputedStyle(line.value).top) || 0) + (depth ?? line.value.offsetHeight)
      observer = new IntersectionObserver(
        ([entry]) => {
          const { bottom } = entry.boundingClientRect
          away.value = !entry.isIntersecting && bottom <= (entry.rootBounds?.top ?? 0) + 1
        },
        { root: scrollerOf(title.value), rootMargin: `${-Math.round(covered)}px 0px 0px 0px` },
      )
      observer.observe(title.value)
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(stop)
  return away
}
