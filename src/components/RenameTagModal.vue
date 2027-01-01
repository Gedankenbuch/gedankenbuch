<template>
  <BaseModal :title="$t(adjustment ? 'pages.adjustTag' : 'pages.renameTag')" max-width="max-w-md" @close="close">
    <form class="p-6 space-y-4" @submit.prevent="rename">
      <label v-if="adjustment?.title !== undefined" class="block">
        <span class="block text-sm font-medium mb-1">{{ $t('pages.calledName') }}</span>
        <input
          v-model="called"
          class="input-field"
          autocomplete="off"
          :disabled="busy"
          data-test="rename-called"
        />
      </label>
      <label class="block">
        <span class="block text-sm font-medium mb-1">{{
          $t(adjustment?.title !== undefined ? 'pages.fullName' : 'pages.tag')
        }}</span>
        <input
          ref="input"
          v-model="text"
          class="input-field"
          autocomplete="off"
          :disabled="busy"
          data-test="rename-tag"
        />
        <span
          class="block mt-1 text-xs"
          :class="{
            'text-red-600 dark:text-red-400': takenBy,
            'text-amber-700 dark:text-amber-400': !takenBy && shown.merges,
            'text-gray-500 dark:text-gray-400': !takenBy && !shown.merges,
          }"
          data-test="rename-hint"
        >
          {{ shown.hint }}
        </span>
      </label>
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('pages.renameFailed') }}
      </p>
      <p v-else-if="busy" class="text-sm text-gray-500 dark:text-gray-400" role="status">
        {{ $t('pages.renaming', progress) }}
      </p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" :disabled="busy" @click="close">
          {{ $t('common.cancel') }}
        </button>
        <button
          type="submit"
          class="btn-primary"
          :disabled="busy || !target || target === tag || !!takenBy"
          data-test="rename-confirm"
        >
          {{ $t(shown.merges && !takenBy ? 'pages.mergeTags' : 'pages.rename') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { canMergePages } from '@/utils/mergePages'
import type { TagAdjustment } from '@/utils/tagConvention'
import { findTag } from '@/utils/tags'
import BaseModal from './BaseModal.vue'

const props = defineProps<{
  /** The page the tag belongs to, if it has one */
  pageId?: string
  tag: string
  /** Number of entries that have the tag */
  count: number
  /** What to fill in, to make the tag follow the convention */
  adjustment?: TagAdjustment
}>()
const emit = defineEmits<{
  /** With the page that has the tag now, after renaming it */
  (e: 'close', pageId?: string): void
}>()

const { t } = useI18n()

const entriesStore = useEntriesStore()
const pagesStore = usePagesStore()

const text = ref(props.adjustment?.tag ?? props.tag)
const called = ref(props.adjustment?.title ?? '')

// Tags of entries and of the other pages; a page can have one no entry has yet
const otherTags = computed(() =>
  [...new Set([...entriesStore.allTags, ...pagesStore.tags])].filter((t) => t !== props.tag),
)
const typed = computed(() => text.value.trim())
/** The tag this one would be merged into */
const existing = computed(() =>
  typed.value === props.tag ? undefined : findTag(typed.value, otherTags.value),
)
const target = computed(() => existing.value ?? typed.value)
const ownPage = computed(() => (props.pageId ? pagesStore.byId.get(props.pageId) : undefined))
/** The page that already has the new tag */
const owner = computed(() =>
  pagesStore.pages.find((p) => p.tag === target.value && p._id !== props.pageId),
)
/** Set if the two pages are too different to become one */
const takenBy = computed(() =>
  ownPage.value && owner.value && !canMergePages(ownPage.value, owner.value)
    ? owner.value
    : undefined,
)

const existingCount = ref(0)
watch(existing, async (tag, _, onCleanup) => {
  let stale = false
  onCleanup(() => (stale = true))
  existingCount.value = 0
  if (!tag) return
  const refs = await pagesStore.entriesByTag([tag])
  if (!stale) existingCount.value = refs.get(tag)?.length ?? 0
})

const hint = computed(() => {
  const title = owner.value?.title || owner.value?.tag
  const tag = existing.value
  if (takenBy.value) return t('pages.tagTakenKind', { title })
  if (owner.value) {
    const key = ownPage.value ? 'pages.renameMergesPages' : 'pages.renameJoins'
    return t(key, { tag: target.value, title, n: props.count }, props.count)
  }
  if (tag) {
    const key = ownPage.value ? 'pages.renameMerges' : 'pages.renameMergesTags'
    return t(key, { tag, n: existingCount.value }, existingCount.value)
  }
  return t('pages.renameHint', { n: props.count }, props.count)
})

/**
 * What the dialog said when renaming started. While it runs, the entries it has
 * done already have the new tag, which would look like a tag to merge with. Also
 * kept if it fails, since trying again only finishes the same change.
 */
const started = ref<{ merges: boolean; hint: string } | null>(null)
const shown = computed(() => started.value ?? { merges: !!existing.value, hint: hint.value })
watch(text, () => (started.value = null))

const busy = ref(false)
const failed = ref(false)
const progress = ref({ done: 0, total: props.count })

async function rename(): Promise<void> {
  if (busy.value || !target.value || target.value === props.tag || takenBy.value) return
  started.value = shown.value
  busy.value = true
  failed.value = false
  try {
    const pageId = await pagesStore.renameTag(props.tag, target.value, {
      pageId: props.pageId,
      onProgress: (done, total) => (progress.value = { done, total }),
    })
    // A page that became part of another one takes that one's name
    const title = called.value.trim()
    if (title && pageId && pageId === props.pageId && title !== ownPage.value?.title) {
      await pagesStore.update(pageId, { title })
    }
    emit('close', pageId)
  } catch (e) {
    console.error('Failed to rename a tag', e)
    failed.value = true
  } finally {
    busy.value = false
  }
}

function close(): void {
  if (!busy.value) emit('close')
}

const input = useTemplateRef<HTMLInputElement>('input')
onMounted(() => {
  void entriesStore.loadAllTags()
  input.value?.select()
})
</script>
