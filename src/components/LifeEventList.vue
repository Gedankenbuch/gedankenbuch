<template>
  <!-- The date column fits the longest date. Where there is room it has a
       minimum width too, so that the titles of all decades line up. -->
  <div
    v-if="events.length || bars?.length || $slots.heading"
    class="life-events grid gap-x-3"
    :class="
      lanes
        ? 'grid-cols-[var(--lanes)_auto_minmax(0,1fr)] sm:grid-cols-[var(--lanes)_minmax(8.5rem,auto)_minmax(0,1fr)]'
        : 'grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[minmax(8.5rem,auto)_minmax(0,1fr)]'
    "
    :style="lanes ? { '--lanes': `${lanes * LANE_WIDTH - LANE_GAP}rem` } : undefined"
  >
    <div v-if="$slots.above" class="col-[-3/-1] row-start-1"><slot name="above" /></div>
    <!-- What sticks has to span the rows it stays above, so another element
         keeps the room for it in its own row -->
    <template v-if="$slots.heading">
      <div class="col-[-3/-1] row-start-2 h-[var(--heading-height)]" aria-hidden="true"></div>
      <div
        class="sticky top-[var(--list-top,0px)] z-[6] col-[-3/-1] self-start h-[var(--heading-height)] bg-[var(--color-background-soft)]"
        :style="{ gridRow: `2 / ${headingRow(groups.length)}` }"
      >
        <slot name="heading" />
      </div>
    </template>
    <div v-if="$slots.default" class="col-[-3/-1] row-start-3"><slot /></div>
    <!-- Lines of the chapters, beside the rows of the years they cover -->
    <LifeChapterLine
      v-for="bar in bars"
      :key="bar.chapter.id"
      :chapter="bar.chapter"
      :dates="datesOf(bar.chapter)"
      :color="colors?.get(bar.chapter.id)"
      :starts-above="bar.top === null"
      :ends-below="bar.bottom === null"
      :branch="beginsAt(bar) ? branchWidth(bar.lane) : undefined"
      class="col-start-1"
      :class="{
        // Reaches over the gap to the next decade
        '-mb-5': bar.bottom === null,
        // Down to the middle of the first line of the chapter's own row
        'mb-[calc(-0.84375rem-var(--row-pad))]': beginsAt(bar),
      }"
      :style="barStyle(bar)"
    />
    <template v-for="(group, i) in groups" :key="group.year">
      <div
        v-if="byYear"
        class="col-[-3/-1] h-7"
        :style="{ gridRow: headingRow(i) }"
        aria-hidden="true"
      ></div>
      <h3
        v-if="byYear"
        class="col-[-3/-1] self-start h-7 pt-2 flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400"
        :class="{
          'sticky top-[calc(var(--list-top,0px)+var(--heading-height)-1px)] z-[5] bg-[var(--color-background-soft)]':
            $slots.heading,
        }"
        :style="{ gridRow: `${headingRow(i)} / ${headingRow(i + 1)}` }"
        data-test="life-year-break"
      >
        {{ group.year }}
        <span v-if="birthYear !== undefined && group.year > birthYear" data-test="life-age">
          {{ $t('life.age', { n: group.year - birthYear }, group.year - birthYear) }}
        </span>
        <span class="h-px flex-1 bg-gray-300 dark:bg-gray-700" aria-hidden="true"></span>
      </h3>
      <ul
        v-if="group.events.length"
        class="relative col-[-3/-1] grid grid-cols-subgrid grid-rows-subgrid"
        :style="{ gridRow: `${headingRow(i) + 1} / span ${group.events.length}` }"
      >
        <li
          v-for="event in group.events"
          :key="event.id"
          class="relative col-span-2 grid grid-cols-subgrid"
          :class="{ 'life-event': !beginnings.has(event.id) && !barsOf(event).length }"
        >
          <component
            :is="event.kind === 'period' ? RouterLink : 'button'"
            v-bind="event.kind === 'period' ? { to: pageRoute(event.id) } : { type: 'button' }"
            class="relative scroll-mt-[calc(var(--list-top,0px)+4rem)] col-span-2 grid grid-cols-subgrid items-baseline text-left py-[var(--row-pad)] pl-6 rounded hover:bg-gray-200 dark:hover:bg-gray-800"
            data-test="life-event"
            @click="event.kind === 'milestone' && openEntry(event.id)"
          >
            <span
              v-if="event.kind === 'period'"
              v-show="!beginnings.has(event.id)"
              class="absolute inset-y-[var(--row-pad)] rounded-full bg-current"
              :class="
                colors?.has(event.id)
                  ? ['left-1.5 w-1', colors.get(event.id)]
                  : 'left-1.5 w-1 text-blue-700/70 dark:text-blue-300/70'
              "
              aria-hidden="true"
            ></span>
            <template v-else-if="barsOf(event).length">
              <!-- On the lines of its chapters -->
              <span
                v-for="{ lane, chapter } in barsOf(event)"
                :key="lane"
                class="absolute z-[2] top-[calc(var(--row-pad)+0.4375rem)] size-2.5 -translate-x-1/2 rounded-full bg-current"
                :class="colors?.get(chapter.id)"
                :style="{ left: `calc(${laneLeft(lane)}rem + 1.5px)` }"
                aria-hidden="true"
                data-test="life-chapter-dot"
              ></span>
            </template>
            <span
              v-else
              class="absolute left-0.5 top-[calc(var(--row-pad)+0.375rem)] size-3 rounded-full bg-gray-900 dark:bg-gray-100"
              aria-hidden="true"
            ></span>
            <span
              class="whitespace-pre text-sm text-gray-600 dark:text-gray-400"
              v-text="datesInColumn(event)"
            ></span>
            <!-- People who don't fit beside the title move below it together. The line before
                 them is then outside of this box, which cuts it off. -->
            <span class="min-w-0 flex flex-wrap items-center gap-x-5 gap-y-1 overflow-x-clip">
              <span
                class="min-w-0 break-words"
                :class="
                  isQuiet(event)
                    ? 'text-sm/6 text-gray-600 dark:text-gray-400'
                    : 'text-gray-900 dark:text-gray-100'
                "
              >
                <LockedMark
                  v-if="event.restricted"
                  class="inline-block align-[-2px] mr-1 text-red-600 dark:text-red-400"
                />
                {{ event.title || $t('common.untitled') }}
              </span>
              <PeopleNames
                v-if="people?.has(event.id)"
                :people="people.get(event.id)!"
                class="relative before:absolute before:-left-2.5 before:top-0.5 before:h-3 before:w-px before:bg-gray-400 dark:before:bg-gray-600"
              />
            </span>
          </component>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useOpenEntry } from '@/composables/useOpenEntry'
import type { Page } from '@/types/page'
import { formatEventDates, type LifeEvent } from '@/utils/lifeEvents'
import type { ChapterBar } from '@/utils/lifeChapters'
import { pageRoute } from '@/utils/pageRoute'
import LockedMark from './LockedMark.vue'
import LifeChapterLine from './LifeChapterLine.vue'
import PeopleNames from './PeopleNames.vue'

const props = defineProps<{
  events: LifeEvent[]
  /** Puts a line with the year above the events that began in it */
  byYear?: boolean
  /** Adds to that line how old someone born then turned in the year */
  birthYear?: number
  /** Chapters to draw beside the years; needs `byYear` */
  bars?: ChapterBar[]
  /** How many bars there is room for side by side */
  lanes?: number
  /** Colors of the chapters, by id */
  colors?: Map<string, string>
  /** The chapters each milestone belongs to, by their ids */
  chaptersOf?: Map<string, string[]>
  /** Who took part, by the id of the milestone or journey */
  people?: Map<string, Page[]>
}>()

defineSlots<{
  /** Scrolls away, unlike the heading */
  above?(): unknown
  /** Stays in sight above the list, at `--list-top`, and the year below it */
  heading?(): unknown
  /** Between the heading and the first year */
  default?(): unknown
}>()

const { t, locale } = useI18n()
const { openEntry } = useOpenEntry()

const groups = computed(() => {
  if (!props.byYear) return [{ year: 0, events: props.events }]
  const years = new Map<number, LifeEvent[]>()
  for (const event of props.events) {
    const list = years.get(event.start.year)
    if (list) list.push(event)
    else years.set(event.start.year, [event])
  }
  // A bar needs the years it ends at, also those without events
  for (const { top, bottom } of props.bars ?? []) {
    for (const year of [top, bottom]) if (year !== null && !years.has(year)) years.set(year, [])
  }
  return [...years].map(([year, events]) => ({ year, events })).sort((a, b) => b.year - a.year)
})

/** Rows 1 to 3 are for the slots; each group has one for its heading and one for each event. */
const headingRow = (group: number) =>
  4 + groups.value.slice(0, group).reduce((rows, g) => rows + 1 + g.events.length, 0)

/** The rows of the events, by id */
const eventRows = computed(
  () =>
    new Map(
      groups.value.flatMap((g, i) =>
        g.events.map((e, n) => [e.id, headingRow(i) + 1 + n] as const),
      ),
    ),
)

/** The row a chapter begins in, if it begins in this list */
const beginsAt = (bar: ChapterBar) =>
  bar.bottom === null ? undefined : eventRows.value.get(bar.chapter.id)

/** Chapters whose line bends into their row, so the row needs no mark of its own */
const beginnings = computed(
  () => new Set((props.bars ?? []).filter(beginsAt).map((bar) => bar.chapter.id)),
)

/** The lines a milestone is on */
function barsOf(event: LifeEvent): ChapterBar[] {
  const ids = props.chaptersOf?.get(event.id)
  if (!ids) return []
  return (props.bars ?? []).filter((bar) => ids.includes(bar.chapter.id))
}

/** Journeys and the like stay behind the milestones and chapters, which make up the story */
const isQuiet = (event: LifeEvent) => event.kind === 'period' && !event.chapter && !event.long

/** In rem */
const LANE_WIDTH = 0.625
const LANE_GAP = 0.4375
/** Between the columns */
const GAP = 0.75
/** From the top of a year's row to the middle of its text */
const HEADING_MIDDLE = 1.125
/** Between the lists of two decades */
const DECADE_GAP = 1.25

/** Where a lane begins, seen from the left edge of the events */
const laneLeft = (lane: number) => (lane - (props.lanes ?? 0)) * LANE_WIDTH + LANE_GAP - GAP

/** From a lane to shortly before the dates */
const branchWidth = (lane: number) => `${1.125 - laneLeft(lane)}rem`

/** Where a line begins, given the group of the year its chapter ended in, and the row it ends before. */
function topStyle(group: number | null, to: number, end: number) {
  if (group === null) return { gridRow: `1 / ${end}` }
  const later = groups.value[group].events.filter((e) => e.from > to).length
  const heading = headingRow(group)
  // Nothing came after it that year, so it ends beside the year
  if (!later) return { gridRow: `${heading} / ${end}`, marginTop: `${HEADING_MIDDLE}rem` }
  const row = heading + 1 + later
  if (row < end) return { gridRow: `${row} / ${end}` }
  // Below the last row there is only the gap to the next decade
  return { gridRow: `${end - 1} / ${end}`, alignSelf: 'end', height: `${DECADE_GAP}rem` }
}

function barStyle(bar: ChapterBar) {
  const { lane, top, bottom } = bar
  const groupOf = (year: number) => groups.value.findIndex((g) => g.year === year)
  // Without a row of its own it reaches to the end of its first year
  const end =
    beginsAt(bar) ?? headingRow(bottom === null ? groups.value.length : groupOf(bottom) + 1)
  return {
    ...topStyle(top === null ? null : groupOf(top), bar.chapter.to, end),
    width: `${LANE_WIDTH}rem`,
    marginLeft: `${lane * LANE_WIDTH}rem`,
  }
}

function datesOf(event: LifeEvent, underYear = false) {
  const date = formatEventDates(event, locale.value, underYear)
  return event.ongoing ? t('life.since', { date }) : date
}

/**
 * The dates beside the title. Those of a chapter across years name two months
 * and years, so the end goes on a line of its own: the column is as wide as its
 * longest line, which would leave all titles less room.
 */
function datesInColumn(event: LifeEvent) {
  const dates = datesOf(event, props.byYear)
  const { start, end } = event
  const isWide = end && end.year !== start.year && (start.month ?? end.month) !== undefined
  return isWide && (event.chapter || event.long) ? dates.replace(/\s*–\s*/, ' –\n') : dates
}
</script>

<style scoped>
/* Above and below the text of a row; more where fingers need it */
.life-events {
  --row-pad: 0.375rem;
  --heading-height: 2.0625rem;
}
@media (min-width: 640px) {
  .life-events {
    --row-pad: 0.1875rem;
  }
}

/* The line the dots and bars sit on, unless they are on the lines of chapters */
.life-event:not(:last-child)::before,
.life-event:not(:first-child)::before {
  content: '';
  position: absolute;
  left: 7px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--color-border-hover);
}
</style>
