import { onBeforeUnmount, watch } from 'vue'
import { findRanges } from '@/utils/textSearch'

const HIGHLIGHT_NAME = 'diary-search'

/**
 * Marks search words in the text of all elements matching `selector`.
 *
 * Uses the CSS Custom Highlight API, which paints over the text without
 * changing the DOM, so entry HTML and the editor never contain marks. Older
 * browsers show the text without highlights. Styled in main.css.
 */
export function useTextHighlight(terms: () => string[], selector: string): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS)) return

  let observer: MutationObserver | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function paint(words: string[]): void {
    const highlight = new Highlight()
    for (const el of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        for (const [start, end] of findRanges(node.data, words)) {
          const range = new Range()
          range.setStart(node, start)
          range.setEnd(node, end)
          highlight.add(range)
        }
      }
    }
    CSS.highlights.set(HIGHLIGHT_NAME, highlight)
  }

  function stop(): void {
    observer?.disconnect()
    observer = null
    clearTimeout(timer)
    CSS.highlights.delete(HIGHLIGHT_NAME)
  }

  watch(
    terms,
    (words) => {
      stop()
      if (!words.length) return
      const schedule = () => {
        clearTimeout(timer)
        timer = setTimeout(() => paint(words), 50)
      }
      // Entries load while scrolling, and the grid's panel sits in <body>
      observer = new MutationObserver(schedule)
      observer.observe(document.body, { childList: true, characterData: true, subtree: true })
      schedule()
    },
    { immediate: true },
  )

  onBeforeUnmount(stop)
}
