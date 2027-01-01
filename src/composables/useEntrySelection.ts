import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  provide,
  ref,
  watch,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'
import { editSession } from '@/utils/editSession'
import { findShownEntry } from '@/utils/entryDomId'
import { overlayStack } from '@/utils/overlayStack'

/** Ticking entries in a view that lists them, to change them together. */
export interface EntrySelection {
  active: Ref<boolean>
  ids: Ref<ReadonlySet<string>>
  /** Entries between the first and the last ticked one that aren't ticked */
  between: ComputedRef<string[]>
  /** Whether the view can offer to tick everything, and whether it is ticked */
  canSelectAll: ComputedRef<boolean>
  allSelected: ComputedRef<boolean>
  /** Begins, with one entry ticked if given. Asks about unsaved text first. */
  start: (id?: string) => Promise<void>
  stop: () => void
  toggle: (id: string) => void
  selectBetween: () => void
  /** Ticks everything, or nothing if everything is ticked */
  toggleAll: () => void
}

interface Options {
  /** Ids of all listed entries in their order, or null while they aren't known */
  order: () => string[] | null
  /** Whether the list is short enough to know what "all" means. Default: always. */
  hasAll?: () => boolean
  /** Makes room, such as closing an entry's side panel */
  onStart?: () => void
}

const KEY: InjectionKey<EntrySelection> = Symbol('entry-selection')
const OVERLAY = 'entry-selection'

/** Entries in full are shortened while selecting: keeps one of them where it is on the screen. */
async function keepInPlace(entry: Element | null | undefined): Promise<void> {
  if (!entry) return nextTick()
  const { top } = entry.getBoundingClientRect()
  await nextTick()
  if (entry.isConnected) window.scrollBy(0, entry.getBoundingClientRect().top - top)
}

/** For the view that lists the entries; what is in it can use `useEntrySelection`. */
export function provideEntrySelection({ order, hasAll, onStart }: Options): EntrySelection {
  const active = ref(false)
  const ids = ref<ReadonlySet<string>>(new Set())
  const listed = computed(() => (active.value ? order() : null))

  const between = computed(() => {
    const all = listed.value ?? []
    const ticked = all.flatMap((id, i) => (ids.value.has(id) ? [i] : []))
    return ticked.length < 2
      ? []
      : all.slice(ticked[0], ticked.at(-1)).filter((id) => !ids.value.has(id))
  })
  const canSelectAll = computed(() => !!listed.value?.length && (hasAll?.() ?? true))
  const allSelected = computed(() => !!listed.value?.every((id) => ids.value.has(id)))

  // Nothing out of sight may be changed: an entry that leaves the list isn't ticked any more
  watch(listed, (all) => {
    if (!all || !ids.value.size) return
    const known = new Set(all)
    const kept = [...ids.value].filter((id) => known.has(id))
    if (kept.length < ids.value.size) ids.value = new Set(kept)
  })

  async function start(id?: string): Promise<void> {
    if (!(await editSession.leave())) return
    onStart?.()
    ids.value = new Set(id ? [id] : [])
    if (active.value) return
    active.value = true
    // Esc and the phone's Back button end it
    overlayStack.register(OVERLAY, stop, { lockScroll: false })
    await keepInPlace(id ? findShownEntry(id) : topEntry())
  }

  function stop(): void {
    if (!active.value) return
    active.value = false
    ids.value = new Set()
    overlayStack.unregister(OVERLAY)
    void keepInPlace(topEntry())
  }

  function toggle(id: string): void {
    const next = new Set(ids.value)
    if (!next.delete(id)) next.add(id)
    ids.value = next
  }

  function selectBetween(): void {
    ids.value = new Set([...ids.value, ...between.value])
  }

  function toggleAll(): void {
    ids.value = new Set(allSelected.value ? [] : listed.value)
  }

  onBeforeUnmount(() => {
    if (active.value) overlayStack.unregister(OVERLAY)
  })

  const selection: EntrySelection = {
    active,
    ids,
    between,
    canSelectAll,
    allSelected,
    start,
    stop,
    toggle,
    selectBetween,
    toggleAll,
  }
  provide(KEY, selection)
  return selection
}

/** The first entry in full that is on the screen, below what sticks to its top. */
function topEntry(): Element | undefined {
  return [...document.querySelectorAll('.entry-container')].find(
    (entry) => entry.getBoundingClientRect().bottom > 120,
  )
}

/** The selection of the view around a component, if entries can be selected there. */
export function useEntrySelection(): EntrySelection | null {
  return inject(KEY, null)
}
