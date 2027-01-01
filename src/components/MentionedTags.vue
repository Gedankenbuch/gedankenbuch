<template>
  <!-- Laid out by the row of tags it is in -->
  <div v-if="suggested.length" class="contents">
    <button
      v-for="tag in suggested"
      :key="tag"
      type="button"
      class="inline-flex max-w-full items-center gap-1 px-2 py-1 relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 pointer-coarse:after:content-[''] rounded border border-dashed border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
      :title="$t('tags.addNamed', { tag })"
      :aria-label="$t('tags.addNamed', { tag })"
      data-test="suggested-tag"
      @mousedown.prevent
      @click="emit('add', tag)"
    >
      <PlusIcon class="shrink-0" />
      <span class="truncate">{{ labelOf(tag) }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PlusIcon } from '@heroicons/vue/24/outline'
import { useTagLabel } from '@/composables/useTagLabel'
import { useKnownTags } from '@/composables/useKnownTags'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import { spanOf } from '@/utils/lifeEvents'
import { isDuringJourney } from '@/utils/tagConvention'
import { findTag, mentionedTags, tagMatchers } from '@/utils/tags'

/** Offers the tags and people that a text newly mentions. */
const props = defineProps<{
  text: string
  /** The text before it was edited: what it mentions isn't offered again */
  before: string
  /** Tags not to offer, such as those the entry has */
  except: string[]
  /** When the entry is from. Journeys are only offered around their time. */
  time?: number
}>()
const emit = defineEmits<{ (e: 'add', tag: string): void }>()

const { tags, load } = useKnownTags()
load()

const pagesStore = usePagesStore()
const { labelOf } = useTagLabel()
// A journey also has the entries of the collections inside it
const journeyTags = computed(() => [
  ...new Set(
    pagesStore.pages
      .filter((p) => p.kind === 'journey' && p.tag)
      .flatMap((p) => pagesStore.tagsWithin(p)),
  ),
])
/** The entries of the journeys, which tell when they were; null until they are read */
const ofJourneys = ref<Map<string, EntryRef[]> | null>(null)
watch(
  () => journeyTags.value.join('\n'),
  async () => {
    if (!journeyTags.value.length) return
    try {
      ofJourneys.value = await pagesStore.entriesByTag(journeyTags.value)
    } catch (e) {
      console.error('Failed to read when the journeys were', e)
    }
  },
  { immediate: true },
)

function fitsTime(tag: string): boolean {
  const page = pagesStore.byTag.get(tag)
  if (page?.kind !== 'journey' || props.time === undefined) return true
  if (!ofJourneys.value) return false
  return isDuringJourney(page, spanOf(pagesStore.entriesOn(page, ofJourneys.value)), props.time)
}

const allMatchers = computed(() => tagMatchers(tags.value))
const mentionedBefore = computed(() => mentionedTags(props.before, allMatchers.value, Infinity))
const matchers = computed(() =>
  allMatchers.value.filter(
    ({ name }) =>
      !findTag(name, props.except) && !mentionedBefore.value.includes(name) && fitsTime(name),
  ),
)
const suggested = computed(() => mentionedTags(props.text, matchers.value))
</script>
