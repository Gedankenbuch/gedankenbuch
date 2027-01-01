<template>
  <TagModal
    v-if="loaded"
    :title="$t('selection.tagsOf', { n: total }, total)"
    :tags="common"
    :partial="partial"
    :total="total"
    :fixed-tag="fixedTag"
    :busy="busy"
    :apply="apply"
    @close="emit('close', changed)"
  >
    <template #status>
      <!-- Above the field: the list of tags covers what is below it, and stays open
           as long as the field has the focus -->
      <div class="mb-2 flex min-h-9 items-center justify-between gap-3 text-sm">
        <p v-if="failed" class="text-red-600 dark:text-red-400" role="alert">
          {{ $t('selection.failed') }}
        </p>
        <p v-else class="min-w-0 break-words text-gray-600 dark:text-gray-400" role="status" :title="last && !busy ? fullTag(last.tag) : undefined">
          {{ status }}
        </p>
        <button
          v-if="last && !busy"
          type="button"
          class="btn-secondary shrink-0 !px-3 !py-1.5"
          data-test="tags-undo"
          @mousedown.prevent
          @click="undo"
        >
          {{ $t('selection.undo') }}
        </button>
      </div>
    </template>
  </TagModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useKnownTags } from '@/composables/useKnownTags'
import { useTagLabel } from '@/composables/useTagLabel'
import db from '@/services/db'
import { decryptEntry, useEntriesStore } from '@/stores/entries'
import TagModal from './TagModal.vue'

/** The tag dialog for several entries at once. */
const props = defineProps<{
  ids: string[]
  /** Can't be removed here: the collection the entries are in would lose them */
  fixedTag?: string
}>()
const emit = defineEmits<{ (e: 'close', changed: boolean): void }>()

const { t } = useI18n()
const entriesStore = useEntriesStore()
const { tags: knownTags } = useKnownTags()
const { labelOf, fullTag } = useTagLabel()

/** The tags of each entry; read again here, as the timeline may not have all of them loaded */
const tagsOf = ref(new Map<string, string[]>())
const total = computed(() => tagsOf.value.size)
const loaded = ref(false)
const failed = ref(false)
const changed = ref(false)

async function load(): Promise<void> {
  const entries = await Promise.all((await db.getEntriesByIds(props.ids)).map(decryptEntry))
  // One that can't be read can't be changed either
  tagsOf.value = new Map(
    entries.filter((e) => !e.isEncrypted).map((e) => [e._id, [...(e.tags ?? [])]]),
  )
}
load()
  .catch((e) => {
    console.error('Failed to read the tags of entries', e)
    failed.value = true
  })
  .finally(() => (loaded.value = true))

const counts = computed(() => {
  const counts = new Map<string, number>()
  for (const tag of [...tagsOf.value.values()].flat()) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return counts
})
const common = computed(() =>
  [...counts.value].filter(([, n]) => n === total.value).map(([tag]) => tag),
)
/**
 * Tags of only some of the entries. People come first: whoever was there on a
 * journey is often tagged on one of its entries already.
 */
const partial = computed(() => {
  const people = new Set(knownTags.value.filter((t) => t.kind === 'person').map((t) => t.name))
  return new Map(
    [...counts.value]
      .filter(([, n]) => n < total.value)
      .sort(([a, m], [b, n]) => +people.has(b) - +people.has(a) || n - m),
  )
})

/** The latest change, with only the entries it changed, so it can be taken back exactly */
const last = ref<{ tag: string; present: boolean; ids: string[] } | null>(null)
const progress = ref<{ done: number; total: number } | null>(null)
const busy = computed(() => !!progress.value)
const status = computed(() => {
  if (progress.value) return t('selection.saving', progress.value)
  if (!last.value) return t('selection.hint', { n: total.value }, total.value)
  const { tag, present, ids } = last.value
  return t(present ? 'selection.added' : 'selection.removed', { tag: labelOf(tag), n: ids.length }, ids.length)
})

async function setTag(ids: string[], tag: string, present: boolean): Promise<boolean> {
  failed.value = false
  changed.value = true
  progress.value = { done: 0, total: ids.length }
  try {
    await entriesStore.setTagOnEntries(ids, tag, present, (done, total) => {
      progress.value = { done, total }
    })
    for (const id of ids) {
      const others = tagsOf.value.get(id)!.filter((name) => name !== tag)
      tagsOf.value.set(id, present ? [...others, tag] : others)
    }
    return true
  } catch (e) {
    console.error('Failed to change the tags of entries', e)
    failed.value = true
    // Some of them may have been changed
    await load().catch(() => {})
    return false
  } finally {
    progress.value = null
  }
}

/** Resolves whether the tag is now on all of the entries, or on none. */
async function apply(tag: string, present: boolean): Promise<boolean> {
  if (!total.value) return false
  const ids = [...tagsOf.value].filter(([, tags]) => tags.includes(tag) !== present).map(([id]) => id)
  if (!ids.length) return true
  // Also when it fails halfway, what was done can be taken back
  last.value = { tag, present, ids }
  return setTag(ids, tag, present)
}

async function undo(): Promise<void> {
  if (!last.value) return
  const { tag, present, ids } = last.value
  if (await setTag(ids, tag, !present)) last.value = null
}
</script>
