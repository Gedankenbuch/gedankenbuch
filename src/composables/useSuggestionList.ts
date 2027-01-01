import { nextTick, ref, watch, type Ref } from 'vue'

/**
 * Keyboard handling for a list that opens while typing in the editor. The
 * focus stays in the text, so the editor passes its key presses on.
 */
export function useSuggestionList<T>(
  items: () => T[],
  select: (item: T) => void,
  options: Readonly<Ref<HTMLElement[] | null>>,
): { selected: Ref<number>; onKeyDown: (event: KeyboardEvent) => boolean } {
  const selected = ref(0)
  watch(items, () => (selected.value = 0))

  function move(step: number): void {
    selected.value = (selected.value + step + items().length) % items().length
    nextTick(() => options.value?.[selected.value]?.scrollIntoView({ block: 'nearest' }))
  }

  /** Handles a key pressed in the editor; true if the list used it. */
  function onKeyDown(event: KeyboardEvent): boolean {
    if (items().length === 0) return false
    // Leave shortcuts such as Ctrl+Enter (save) alone
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false
    if (event.key === 'ArrowDown') move(1)
    else if (event.key === 'ArrowUp') move(-1)
    else if (event.key === 'Enter' || event.key === 'Tab') select(items()[selected.value])
    else return false
    return true
  }

  return { selected, onKeyDown }
}
