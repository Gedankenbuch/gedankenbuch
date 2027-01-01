<template>
  <BaseModal :title="$t('pages.choosePicture')" max-width="max-w-lg" @close="emit('close')">
    <div class="p-6 space-y-4">
      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t('pages.pictureFailed') }}
      </p>
      <p
        v-if="lockedCount"
        class="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400"
        data-test="cover-locked"
      >
        <LockClosedIcon class="shrink-0 mt-0.5" />
        {{ $t('pages.lockedPictures', { n: lockedCount }, lockedCount) }}
      </p>
      <ul v-if="photos.length" class="grid grid-cols-3 sm:grid-cols-4 gap-2">
        <li v-for="photo in photos" :key="`${photo.entry._id}/${photo.name}`">
          <button
            type="button"
            class="block w-full rounded-lg disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            :disabled="busy"
            :aria-label="describe(photo.entry)"
            :title="describe(photo.entry)"
            data-test="cover-photo"
            @click="choose(photo)"
          >
            <EntryThumbnail
              :entry="photo.entry"
              :name="photo.name"
              class="w-full aspect-square hover:opacity-80 transition-opacity"
            />
          </button>
        </li>
      </ul>
    </div>
    <template #footer>
      <div class="flex justify-end">
        <button
          type="button"
          class="btn-secondary"
          :disabled="busy"
          data-test="cover-upload"
          @click="emit('upload')"
        >
          <ArrowUpTrayIcon class="mr-1.5" />
          {{ $t('pages.uploadPicture') }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpTrayIcon, LockClosedIcon } from '@heroicons/vue/24/outline'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import type { EntryPhoto } from '@/utils/entryPhotos'
import BaseModal from './BaseModal.vue'
import EntryThumbnail from './EntryThumbnail.vue'

import { entryLabel } from '@/utils/entryLabel'
defineProps<{
  photos: EntryPhoto[]
  /** How many can't be chosen because their entry is locked */
  lockedCount?: number
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'choose', file: File): void
  (e: 'upload'): void
}>()

const { locale } = useI18n()
const entriesStore = useEntriesStore()

const busy = ref(false)
const failed = ref(false)

/** Hands on a copy, so the page keeps it if the entry changes. */
async function choose({ entry, name }: EntryPhoto): Promise<void> {
  busy.value = true
  failed.value = false
  try {
    const blob = (await entriesStore.getEntryImage(entry._id, name)) as Blob
    const type = blob.type.startsWith('image/') ? blob.type : 'image/jpeg'
    emit('choose', new File([blob], name, { type }))
  } catch (e) {
    console.error('Failed to read a picture', e)
    failed.value = true
    busy.value = false
  }
}

const describe = (entry: Entry) => entryLabel(entry, locale.value)
</script>
