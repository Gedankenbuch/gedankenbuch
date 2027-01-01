<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import {
  diaryFileName,
  getPhotoFile,
  getPhotosOfDay,
  ImmichError,
  photoMoment,
  type ImmichAuth,
  type ImmichPhoto,
} from '@/services/immich'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import { localDateKey, localDay } from '@/utils/localDate'
import { newEntryDetails } from '@/utils/photoDetails'
import { pictureErrorKey } from '@/utils/pictureError'
import BaseModal from './BaseModal.vue'
import ImmichThumbnail from './ImmichThumbnail.vue'

import { entryTime } from '@/utils/entryTime'
const props = defineProps<{
  auth: ImmichAuth
  /** Without one, the pictures start a new entry */
  entry?: Entry
  /** Choose one picture, which is handed on instead of added to an entry */
  single?: boolean
  /** The day to begin with (YYYY-MM-DD), if there is no entry */
  startDay?: string
  /** For the new entry. With tags it is not shown in the timeline right away. */
  tags?: string[]
}>()
const emit = defineEmits<{
  /** With the pictures that were added, in the order they were taken */
  (e: 'close', added: ImmichPhoto[], entryId?: string): void
  /** With `single` */
  (e: 'choose', file: File, photo: ImmichPhoto): void
}>()

const { t } = useI18n()
const clockLocale = useTimeLocale()
const entriesStore = useEntriesStore()

const day = ref(
  props.entry ? localDateKey(entryTime(props.entry)) : (props.startDay ?? localDateKey(Date.now())),
)
const photos = ref<ImmichPhoto[]>([])
/** Ticked pictures, kept from one day to the next */
const selected = ref(new Map<string, ImmichPhoto>())
const loading = ref(false)
const error = ref('')
/** While adding: how many are done, of how many */
const progress = ref<{ n: number; count: number } | null>(null)

const added: ImmichPhoto[] = []
let entryId = props.entry?._id
const close = (): void =>
  emit(
    'close',
    added.sort((a, b) => a.takenAt.localeCompare(b.takenAt)),
    entryId,
  )

const title = computed(() => {
  if (props.single) return t('immich.choosePicture')
  return t(props.entry ? 'immich.addTo' : 'immich.newEntry')
})

const attached = computed(() => new Set(Object.keys(props.entry?._attachments ?? {})))
const isAttached = (photo: ImmichPhoto): boolean => attached.value.has(diaryFileName(photo))

function describeError(e: unknown): string {
  if (!(e instanceof ImmichError)) return t(pictureErrorKey(e))
  return t(`immich.problems.${e.problem}`, {
    origin: window.location.origin,
    status: e.status ?? '',
  })
}

watch(
  day,
  async (value, _, onCleanup) => {
    const request = new AbortController()
    onCleanup(() => request.abort())
    photos.value = []
    error.value = ''
    loading.value = !!value
    if (!value) return
    try {
      const found = await getPhotosOfDay(props.auth, value, request.signal)
      if (!request.signal.aborted) photos.value = found
    } catch (e) {
      if (request.signal.aborted) return
      console.error('Failed to read photos from Immich', e)
      error.value = e instanceof ImmichError ? describeError(e) : t('immich.problems.unknown')
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  },
  { immediate: true },
)

function moveDay(by: number): void {
  const date = localDay(day.value)
  date.setDate(date.getDate() + by)
  day.value = localDateKey(date)
}

function toggle(photo: ImmichPhoto): void {
  if (props.single) {
    void choose(photo)
    return
  }
  if (!selected.value.delete(photo.id)) selected.value.set(photo.id, photo)
}

function describe(photo: ImmichPhoto): string {
  const time = new Date(photo.takenAt).toLocaleTimeString(clockLocale.value, { timeStyle: 'short' })
  return `${photo.fileName}, ${time}`
}

// Closing the dialog stops after the picture that is being stored
const closed = new AbortController()
onBeforeUnmount(() => closed.abort())

const DOWNLOADS_AHEAD = 4

/** An entry at the time the first picture was taken, and where one of them was. */
async function createEntry(chosen: ImmichPhoto[]): Promise<string> {
  const place = chosen.find((photo) => photo.place)?.place ?? null
  const details = await newEntryDetails(photoMoment(chosen[0]!), place)
  closed.signal.throwIfAborted()
  // Added while the index is still filling, it could be left out of it
  if (props.tags) await entriesStore.ensureEntryIndexFullyLoaded()
  const entry = await entriesStore.addEntry(
    { timestamp: Date.now(), title: '', content: '', tags: props.tags, ...details },
    { show: !props.tags },
  )
  return entry._id
}

async function choose(photo: ImmichPhoto): Promise<void> {
  error.value = ''
  selected.value = new Map([[photo.id, photo]])
  progress.value = { n: 1, count: 1 }
  try {
    const file = await getPhotoFile(props.auth, photo, closed.signal)
    if (!closed.signal.aborted) emit('choose', file, photo)
  } catch (e) {
    if (closed.signal.aborted) return
    console.error('Failed to load a photo from Immich', e)
    error.value = `${t('immich.someFailed', 1)} ${describeError(e)}`
    selected.value.clear()
  } finally {
    progress.value = null
  }
}

async function add(): Promise<void> {
  const chosen = [...selected.value.values()].sort((a, b) => a.takenAt.localeCompare(b.takenAt))
  error.value = ''
  let failures = 0
  let lastError: unknown
  // Fetches the next ones while one is being stored
  const downloads = new Map<string, Promise<File>>()
  const download = (photo: ImmichPhoto): Promise<File> => {
    let file = downloads.get(photo.id)
    if (!file) {
      file = getPhotoFile(props.auth, photo, closed.signal)
      file.catch(() => {}) // handled when its turn comes
      downloads.set(photo.id, file)
    }
    return file
  }
  await entriesStore.uploadEntryImages(async (store) => {
    for (const [i, photo] of chosen.entries()) {
      chosen.slice(i, i + DOWNLOADS_AHEAD + 1).forEach(download)
      progress.value = { n: i + 1, count: chosen.length }
      try {
        const file = await download(photo)
        downloads.delete(photo.id)
        if (closed.signal.aborted) return
        // Only now, so that nothing is left behind if Immich can't be reached
        entryId ??= await createEntry(chosen)
        await store(entryId, file, photo.id)
        added.push(photo)
        selected.value.delete(photo.id)
      } catch (e) {
        if (closed.signal.aborted) return
        console.error('Failed to add a photo from Immich', e)
        failures++
        lastError = e
      }
    }
  })
  if (closed.signal.aborted) return
  progress.value = null
  // What failed stays ticked, to try again
  if (failures) {
    error.value = `${t('immich.someFailed', { n: failures }, failures)} ${describeError(lastError)}`
  } else {
    close()
  }
}
</script>

<template>
  <BaseModal :title="title" max-width="max-w-2xl" @close="close">
    <div class="p-4 sm:p-6 space-y-4 min-h-[50vh]">
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="btn-secondary !px-3 min-h-11"
          :disabled="!day || !!progress"
          :title="$t('immich.previousDay')"
          :aria-label="$t('immich.previousDay')"
          data-test="immich-previous-day"
          @click="moveDay(-1)"
        >
          <ChevronLeftIcon />
        </button>
        <input
          v-model.lazy="day"
          type="date"
          class="input-field min-h-11 text-center"
          :aria-label="$t('immich.day')"
          :disabled="!!progress"
          data-test="immich-day"
        />
        <button
          type="button"
          class="btn-secondary !px-3 min-h-11"
          :disabled="!day || !!progress"
          :title="$t('immich.nextDay')"
          :aria-label="$t('immich.nextDay')"
          data-test="immich-next-day"
          @click="moveDay(1)"
        >
          <ChevronRightIcon />
        </button>
      </div>

      <p
        v-if="error"
        class="text-sm text-red-600 dark:text-red-400 break-words"
        role="alert"
        data-test="immich-picker-error"
      >
        {{ error }}
      </p>
      <p
        v-else-if="loading || (day && !photos.length)"
        class="text-sm text-gray-500 dark:text-gray-400"
        role="status"
        data-test="immich-status"
      >
        {{ $t(loading ? 'common.loading' : 'immich.noneOnDay') }}
      </p>

      <ul v-if="photos.length" class="grid grid-cols-3 sm:grid-cols-4 gap-2">
        <li v-for="photo in photos" :key="photo.id">
          <label class="relative block cursor-pointer" :title="describe(photo)">
            <input
              type="checkbox"
              class="peer"
              :class="single ? 'sr-only' : 'toggle-checkbox absolute top-2 left-2 z-10'"
              :checked="selected.has(photo.id)"
              :disabled="!!progress"
              :aria-label="describe(photo)"
              data-test="immich-photo"
              @change="toggle(photo)"
            />
            <ImmichThumbnail
              :auth="auth"
              :photo="photo"
              class="ring-amber-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-900 peer-checked:ring-2 peer-focus-visible:ring-2"
            />
            <span
              v-if="isAttached(photo)"
              class="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/60 px-1.5 py-1 text-xs text-white text-center"
              data-test="immich-in-entry"
            >
              {{ $t('immich.inEntry') }}
            </span>
          </label>
        </li>
      </ul>
    </div>
    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-3">
        <p class="text-xs text-gray-500 dark:text-gray-400 flex-1 min-w-48">
          {{ $t('immich.copyHint') }}
        </p>
        <button
          v-if="!single"
          type="button"
          class="btn-primary min-h-11"
          :disabled="!selected.size || !!progress"
          data-test="immich-add"
          @click="add"
        >
          <template v-if="progress">{{ $t('immich.adding', progress) }}</template>
          <template v-else-if="selected.size">{{
            $t(entry ? 'immich.add' : 'immich.create', { n: selected.size }, selected.size)
          }}</template>
          <template v-else>{{ $t('immich.choose') }}</template>
        </button>
      </div>
    </template>
  </BaseModal>
</template>
