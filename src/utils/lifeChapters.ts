/**
 * Chapters of a life: long periods, such as a job or a relationship, drawn as
 * bars beside the years they cover. The list runs from the newest year down,
 * so a bar has its end at the top.
 */
import type { LifeEvent } from './lifeEvents'

/** More bars than this leave too little room for the list. */
export const MAX_LANES = { phone: 5, wide: 6 }

/** Muted tones; each keeps a contrast of at least 3:1 to the page. */
const COLORS = [
  'text-[#a67c2e] dark:text-[#d0ac6a]', // ochre
  'text-[#7b5678] dark:text-[#b493b1]', // plum
  'text-[#5f8064] dark:text-[#93b397]', // sage
  'text-[#b0583f] dark:text-[#d58f78]', // terracotta
  'text-[#3f7f86] dark:text-[#7db3b8]', // teal
  'text-[#5b6699] dark:text-[#9ba5d0]', // slate
  'text-[#b06a80] dark:text-[#d9a0b0]', // old rose
  'text-[#6b6a70] dark:text-[#bdbcc2]', // graphite
]

/** Classes that set the text color, for `bg-current` and the like. Give it all chapters, oldest first, so hiding one changes no color. */
export const chapterColors = (chapters: LifeEvent[]) =>
  new Map(chapters.map((c, i) => [c.id, COLORS[i % COLORS.length]]))

export interface ChapterBar {
  chapter: LifeEvent
  /** Which of the bars side by side it is, from 0 */
  lane: number
  /** Year at its upper end, or null if it goes on above */
  top: number | null
  /** Year at its lower end, or null if it goes on below */
  bottom: number | null
}

/** What to store as `chapter` for a choice: nothing if it is the same without one. */
export const chapterChoice = (on: boolean, isLong: boolean) => (on === isLong ? undefined : on)

const lastYear = (e: LifeEvent) => (e.ongoing ? Infinity : Math.floor(e.to / 10000))

/**
 * Gives chapters that share a year different lanes, and each the same one
 * throughout. Those that find no lane free are left out.
 */
export function chapterLanes(events: LifeEvent[], max = MAX_LANES.wide): Map<string, number> {
  const lanes = new Map<string, number>()
  const takenUntil: number[] = []
  const chapters = events.filter((e) => e.chapter).sort((a, b) => a.from - b.from || b.to - a.to)
  for (const chapter of chapters) {
    let lane = takenUntil.findIndex((year) => year < chapter.start.year)
    if (lane === -1) lane = takenUntil.length
    if (lane >= max) continue
    takenUntil[lane] = lastYear(chapter)
    lanes.set(chapter.id, lane)
  }
  return lanes
}

/** The parts of the chapters that lie in the years from `first` to `last`. */
export function chapterBars(
  events: LifeEvent[],
  lanes: Map<string, number>,
  first: number,
  last: number,
): ChapterBar[] {
  return events
    .filter((e) => lanes.has(e.id) && e.start.year <= last && lastYear(e) >= first)
    .map((chapter) => ({
      chapter,
      lane: lanes.get(chapter.id)!,
      top: lastYear(chapter) > last ? null : lastYear(chapter),
      bottom: chapter.start.year < first ? null : chapter.start.year,
    }))
}
