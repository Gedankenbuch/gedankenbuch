import { computed, type ComputedRef, type Ref } from 'vue'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import type { Page } from '@/types/page'

type Tagged = Ref<Map<string, EntryRef[]>>
type PeopleById = ComputedRef<Map<string, Page[]>>

/** What may be shown: while the diary is locked, hidden pages and entries tell nothing. */
function useShown(tagged: Tagged) {
  const pagesStore = usePagesStore()
  const lockStore = useLockStore()
  const isShown = (item: { restricted?: boolean }) => !item.restricted || lockStore.entriesUnlocked
  const entriesOf = (page: Page) => ((page.tag && tagged.value.get(page.tag)) || []).filter(isShown)
  /** Also those of the collections inside it */
  const allEntriesOf = (page: Page) => pagesStore.entriesOn(page, tagged.value).filter(isShown)
  return { isShown, entriesOf, allEntriesOf }
}

/**
 * The people whose tag is on each entry, by the entry's id. `tagged` holds the
 * entries of the tags of people.
 */
export function useEntryPeople(tagged: Tagged): PeopleById {
  const pagesStore = usePagesStore()
  const { isShown, entriesOf } = useShown(tagged)

  return computed(() => {
    const found = new Map<string, Page[]>()
    for (const person of pagesStore.pages) {
      // The diary's keeper was on all of them
      if (person.kind !== 'person' || person._id === pagesStore.me?._id || !isShown(person))
        continue
      for (const { id } of entriesOf(person)) {
        const list = found.get(id)
        if (list) list.push(person)
        else found.set(id, [person])
      }
    }
    return found
  })
}

/**
 * Who took part in each journey, by the journey's id: the people whose tag is
 * on its entries, those on most of them first. `tagged` holds the entries of
 * the tags of people and of all within the journeys.
 */
export function useJourneyPeople(
  tagged: Tagged,
  peopleOn: PeopleById = useEntryPeople(tagged),
): PeopleById {
  const pagesStore = usePagesStore()
  const { isShown, allEntriesOf } = useShown(tagged)

  return computed(() => {
    const found = new Map<string, Page[]>()
    for (const journey of pagesStore.pages) {
      if (journey.kind !== 'journey' || !isShown(journey)) continue
      const counts = new Map<Page, number>()
      for (const { id } of allEntriesOf(journey)) {
        for (const person of peopleOn.value.get(id) ?? []) {
          counts.set(person, (counts.get(person) ?? 0) + 1)
        }
      }
      if (counts.size) {
        found.set(
          journey._id,
          [...counts].sort((a, b) => b[1] - a[1]).map(([person]) => person),
        )
      }
    }
    return found
  })
}
