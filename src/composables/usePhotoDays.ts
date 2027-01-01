import { computed, ref, watch, type ComputedRef } from 'vue'
import { useDocumentVisibility } from '@vueuse/core'
import { getPhotosOfDay, type ImmichPhoto } from '@/services/immich'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'
import { entryTime } from '@/utils/entryTime'
import { localDateKey, localDay } from '@/utils/localDate'
import { livedDay } from '@/utils/writingTime'

export interface PhotoDay {
  /** YYYY-MM-DD */
  day: string
  /**
   * In the order they were taken. Without those after midnight, which belong to
   * the evening before: their entry would leave this day without one.
   */
  photos: ImmichPhoto[]
  /** How many there are on this date in all */
  count: number
}

/** How far back to look, today included */
const DAYS_BACK = 7
const MAX_DAYS = 3
/** On coming back to the app after this time, photos are looked for again */
const FRESH_MS = 5 * 60 * 1000

/**
 * The most recent days that have photos in Immich but no entry in the diary.
 * Immich is only asked while `wanted` is true, and only about days without an
 * entry.
 */
export function usePhotoDays(wanted: () => boolean): ComputedRef<PhotoDay[]> {
  const config = useConfigStore()
  const entries = useEntriesStore()

  const today = ref(livedDay(new Date()))
  const known = ref(new Map<string, Omit<PhotoDay, 'day'>>())
  /** Counts how often to start over, forgetting what is known */
  const round = ref(0)
  let lookedAt = 0

  const active = computed(() => wanted() && !!config.immichAuth && config.immichSuggest)

  /** Newest first; null while the diary isn't loaded far enough back to tell. */
  const emptyDays = computed<string[] | null>(() => {
    if (!active.value) return null
    const recent: string[] = []
    const date = localDay(today.value)
    for (let i = 0; i < DAYS_BACK; i++) {
      recent.push(localDateKey(date))
      date.setDate(date.getDate() - 1)
    }
    // Clocks on earth are up to 26 hours apart, and a day ends in the early morning
    const before = +localDay(recent.at(-1)!) - 2 * 24 * 60 * 60 * 1000
    const index = entries.entryIndex
    const reachesBack =
      entries.indexFullyLoaded || (index.length > 0 && index.at(-1)!.timestamp < before)
    if (!reachesBack) return null
    const written = new Set<string>()
    for (const entry of index) {
      // The index is sorted, newest first
      if (entry.timestamp < before) break
      written.add(livedDay(entryTime(entry)))
    }
    return recent.filter((day) => !written.has(day))
  })

  watch(
    [() => emptyDays.value?.join(), () => config.immichAuth, round],
    async ([, auth, newRound], [, , oldRound], onCleanup) => {
      if (!emptyDays.value || !auth) return
      const request = new AbortController()
      onCleanup(() => request.abort())
      const found = new Map(newRound === oldRound ? known.value : [])
      if (!found.size) lookedAt = Date.now()
      let count = 0
      try {
        // One after another, as the newest days are often enough
        for (const day of emptyDays.value) {
          if (!found.has(day)) {
            const all = await getPhotosOfDay(auth, day, request.signal)
            const photos = all.filter(({ takenAt }) => livedDay(new Date(takenAt)) === day)
            found.set(day, { photos, count: all.length })
          }
          if (request.signal.aborted) return
          if (found.get(day)!.photos.length && ++count === MAX_DAYS) break
        }
        known.value = found
      } catch (e) {
        // Only a suggestion, so being offline is no reason for a message
        if (!request.signal.aborted) console.warn('No photos from Immich to suggest', e)
      }
    },
    { immediate: true },
  )

  // An installed app stays open for days, and phones upload photos late
  const visibility = useDocumentVisibility()
  watch(visibility, (state) => {
    if (state !== 'visible') return
    today.value = livedDay(new Date())
    if (Date.now() - lookedAt > FRESH_MS) round.value++
  })

  return computed(() =>
    (emptyDays.value ?? [])
      .map((day) => ({ day, photos: [], count: 0, ...known.value.get(day) }))
      .filter(({ photos }) => photos.length > 0)
      .slice(0, MAX_DAYS),
  )
}
