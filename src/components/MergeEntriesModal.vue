<template>
  <BaseModal :title="$t(result ? 'merge.doneTitle' : 'merge.title')" max-width="max-w-2xl" @close="close">
    <div class="p-5 space-y-5 text-gray-900 dark:text-gray-100">
      <p v-if="error" class="text-sm text-red-600 dark:text-red-400" role="alert" data-test="merge-error">
        {{ $t(error) }}
      </p>

      <template v-if="result">
        <p role="status" data-test="merge-done">
          {{ $t(undone ? 'merge.undone' : 'merge.done', { n: result.originals.length }) }}
        </p>
        <p
          v-if="result.remaining.length && !undone"
          class="text-sm text-amber-700 dark:text-amber-400"
          data-test="merge-remaining"
        >
          {{ $t('merge.remaining', { n: result.remaining.length }, result.remaining.length) }}
        </p>
        <p v-if="!undone" class="text-sm text-gray-600 dark:text-gray-400">
          {{ $t('merge.undoHint') }}
        </p>
      </template>

      <p v-else-if="ids.length > MAX_ENTRIES">{{ $t('merge.tooMany', { n: MAX_ENTRIES }) }}</p>

      <div v-else-if="hasHidden" class="space-y-3" data-test="merge-locked">
        <p>{{ $t('merge.locked') }}</p>
        <button
          type="button"
          class="btn-secondary gap-2"
          data-test="merge-unlock"
          @click="showLocked"
        >
          <LockOpenIcon />
          {{ $t('merge.unlock') }}
        </button>
      </div>

      <template v-else-if="plan">
        <fieldset :disabled="busy">
          <legend class="mb-2 text-sm text-gray-600 dark:text-gray-400">
            {{ $t('merge.chooseMain') }}
          </legend>
          <ul class="space-y-2">
            <li v-for="entry in entries" :key="entry._id">
              <label
                class="flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm cursor-pointer"
                :class="
                  entry._id === mainId
                    ? 'border-blue-600 bg-blue-500/10'
                    : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                "
                data-test="merge-main"
              >
                <input v-model="mainId" type="radio" name="merge-main" class="mt-1" :value="entry._id" />
                <span class="min-w-0 flex-1">
                  <span class="block text-xs text-gray-500 dark:text-gray-400">{{
                    formatTime(entry)
                  }}</span>
                  <span v-if="entry.title" class="block font-medium break-words">{{ entry.title }}</span>
                  <span class="line-clamp-2 break-words text-gray-600 dark:text-gray-300">{{
                    excerpt(entry) || $t('merge.noText')
                  }}</span>
                  <span v-if="filesOf(entry)" class="block text-xs text-gray-500 dark:text-gray-400">{{
                    filesOf(entry)
                  }}</span>
                </span>
              </label>
            </li>
          </ul>
        </fieldset>

        <section :aria-label="$t('merge.preview')">
          <h3 class="mb-2 text-sm text-gray-600 dark:text-gray-400">{{ $t('merge.preview') }}</h3>
          <div
            class="space-y-3 rounded-lg border border-gray-200 dark:border-gray-700 p-4"
            data-test="merge-preview"
          >
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ formatTime(plan.entry)
              }}<template v-if="plan.entry.location"> · {{ locationLabel(plan.entry.location) }}</template>
            </p>
            <p v-if="plan.entry.title" class="text-xl break-words">{{ plan.entry.title }}</p>
            <div v-if="photos.length" class="flex flex-wrap gap-2">
              <EntryThumbnail
                v-for="photo in photos"
                :key="photo.newName"
                :entry="photo.entry"
                :name="photo.name"
                class="size-16"
              />
            </div>
            <ul v-if="otherFiles.length" class="space-y-1 text-sm">
              <li
                v-for="file in otherFiles"
                :key="file.newName"
                class="flex items-center gap-1.5 break-all"
              >
                <SpeakerWaveIcon v-if="isAudioAttachment(file.name, file.contentType)" class="shrink-0" />
                <PaperClipIcon v-else class="shrink-0" />
                {{ plan.entry.attachmentTitles?.[file.newName] ?? file.newName }}
              </li>
            </ul>
            <!-- eslint-disable vue/no-v-html -- sanitized -->
            <div
              v-if="plan.entry.content"
              class="prose dark:prose-invert max-w-none break-words"
              v-html="previewHtml"
            />
            <!-- eslint-enable vue/no-v-html -->
            <p
              v-if="shownTags.length"
              class="flex flex-wrap gap-x-2 text-xs text-gray-500 dark:text-gray-400"
            >
              <span v-for="tag in shownTags" :key="tag" :title="fullTag(tag)"
                >#{{ labelOf(tag) }}</span
              >
            </p>
          </div>
          <ul v-if="notes.length" class="mt-3 space-y-1 text-sm text-amber-700 dark:text-amber-400" data-test="merge-notes">
            <li v-for="note in notes" :key="note">{{ note }}</li>
          </ul>
        </section>
      </template>

      <p v-else-if="!error" role="status" class="text-sm text-gray-500">{{ $t('common.loading') }}</p>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-3">
        <template v-if="result">
          <button
            v-if="!undone"
            type="button"
            class="btn-secondary"
            :disabled="busy"
            data-test="merge-undo"
            @click="undo"
          >
            {{ $t(busy ? 'merge.undoing' : 'selection.undo') }}
          </button>
          <button type="button" class="btn-primary" :disabled="busy" data-test="merge-close" @click="close">
            {{ $t('merge.finish') }}
          </button>
        </template>
        <template v-else>
          <button type="button" class="btn-secondary" :disabled="busy" @click="close">
            {{ $t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="busy || !plan || hasHidden"
            data-test="merge-confirm"
            @click="merge"
          >
            {{ busy ? $t('merge.merging') : $t('merge.confirm', { n: ids.length }) }}
          </button>
        </template>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { LockOpenIcon, PaperClipIcon, SpeakerWaveIcon } from '@heroicons/vue/24/outline'
import { useTagLabel } from '@/composables/useTagLabel'
import { useTimeLocale } from '@/composables/useTimeLocale'
import db from '@/services/db'
import { useDraftsStore } from '@/stores/drafts'
import { decryptEntry, EntryChangedError, useEntriesStore, type MergeResult } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { useShowLocked } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import { isAudioAttachment } from '@/utils/audioAttachment'
import { isImageAttachment } from '@/utils/isImageAttachment'
import { locationLabel } from '@/utils/locationLabel'
import { planMerge, suggestMain } from '@/utils/mergeEntries'
import { sanitizeEntryHtml } from '@/utils/sanitizeHtml'
import { htmlToSearchText } from '@/utils/textSearch'
import BaseModal from './BaseModal.vue'
import EntryThumbnail from './EntryThumbnail.vue'

import { entryDate, oldestFirst, type EntryMoment } from '@/utils/entryTime'
/** Shows what merging entries gives, merges them, and can take it back until it is closed. */
const props = defineProps<{ ids: string[] }>()
const emit = defineEmits<{ (e: 'close', changed: boolean): void }>()

// All of them are held in memory with their files, and a slip with "All" shouldn't cost much
const MAX_ENTRIES = 20

const { t, locale } = useI18n()
const clockLocale = useTimeLocale()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const showLocked = useShowLocked()
const draftsStore = useDraftsStore()
const { labelOf, fullTag } = useTagLabel()
const pagesStore = usePagesStore()

// The ticks go away along with the merged entries
const ids = [...props.ids]

/** Oldest first */
const entries = shallowRef<Entry[]>([])
const mainId = ref('')
const error = ref('')
const busy = ref(false)
const result = shallowRef<MergeResult | null>(null)
const undone = ref(false)

const hasHidden = computed(
  () => !lockStore.entriesUnlocked && entries.value.some((e) => e.restricted),
)

async function load(): Promise<void> {
  if (ids.length > MAX_ENTRIES) return
  const found = await Promise.all((await db.getEntriesByIds(ids)).map(decryptEntry))
  if (found.length < ids.length || found.some((e) => e.isEncrypted)) {
    entries.value = []
    error.value = 'merge.unreadable'
    return
  }
  if (draftsStore.collect().some((d) => ids.includes(d.entryId))) {
    error.value = 'merge.unsaved'
    return
  }
  entries.value = found.sort(oldestFirst)
  if (!mainId.value) mainId.value = suggestMain(found)._id
}
load().catch((e) => {
  console.error('Failed to read the entries to merge', e)
  error.value = 'merge.unreadable'
})

const formatDay = (entry: EntryMoment) =>
  entryDate(entry).toLocaleDateString(locale.value, { dateStyle: 'long' })
const formatTime = (entry: EntryMoment & Pick<Entry, 'timeUnknown'>) =>
  entry.timeUnknown
    ? formatDay(entry)
    : entryDate(entry).toLocaleString(clockLocale.value, { dateStyle: 'long', timeStyle: 'short' })
const excerpt = (entry: Entry) => htmlToSearchText(entry.content).slice(0, 200)

function filesOf(entry: Entry): string {
  const files = Object.entries(entry._attachments ?? {})
  const pictures = files.filter(([name, a]) => isImageAttachment(name, a.content_type)).length
  const audio = files.filter(([name, a]) => isAudioAttachment(name, a.content_type)).length
  const others = files.length - pictures - audio
  return [
    pictures && t('merge.pictures', { n: pictures }, pictures),
    audio && t('merge.audio', { n: audio }, audio),
    others && t('merge.files', { n: others }, others),
  ]
    .filter(Boolean)
    .join(' · ')
}

const shownTags = computed(() =>
  (plan.value?.entry.tags ?? []).filter((tag) => !pagesStore.isTagHidden(tag)),
)
const plan = computed(() =>
  mainId.value && entries.value.length > 1 && !hasHidden.value
    ? planMerge(entries.value, mainId.value, formatDay)
    : null,
)
const previewHtml = computed(() => sanitizeEntryHtml(plan.value?.entry.content))
const photos = computed(() =>
  (plan.value?.attachments ?? [])
    .filter((a) => isImageAttachment(a.name, a.contentType))
    .map((a) => ({ ...a, entry: entries.value.find((e) => e._id === a.entryId)! })),
)
const otherFiles = computed(() =>
  (plan.value?.attachments ?? []).filter((a) => !isImageAttachment(a.name, a.contentType)),
)
const notes = computed(() => {
  if (!plan.value) return []
  const { entry, severalDays, droppedPlaces } = plan.value
  const notes: string[] = []
  if (severalDays) notes.push(t('merge.severalDays', { date: formatDay(entry) }))
  if (droppedPlaces.length) {
    notes.push(t('merge.places', { places: droppedPlaces.map(locationLabel).join('; ') }))
  }
  if (entry.restricted && entries.value.some((e) => !e.restricted)) notes.push(t('merge.restricted'))
  return notes
})

async function merge(): Promise<void> {
  if (busy.value || !plan.value) return
  busy.value = true
  error.value = ''
  try {
    result.value = await entriesStore.mergeEntries(entries.value, mainId.value, formatDay)
  } catch (e) {
    console.error('Failed to merge entries', e)
    const changed = e instanceof EntryChangedError
    error.value = changed ? 'merge.changed' : 'merge.failed'
    if (changed) await load().catch(() => (entries.value = []))
  } finally {
    busy.value = false
  }
}

async function undo(): Promise<void> {
  if (busy.value || !result.value) return
  busy.value = true
  error.value = ''
  try {
    if (!(await entriesStore.undoMerge(result.value))) error.value = 'merge.undoKept'
    undone.value = true
  } catch (e) {
    console.error('Failed to undo a merge', e)
    error.value = 'merge.undoFailed'
  } finally {
    busy.value = false
  }
}

function close(): void {
  if (!busy.value) emit('close', !!result.value)
}
</script>
