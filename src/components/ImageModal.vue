<template>
  <div
    class="image-modal font-sans fixed inset-0 bg-black/90 flex items-center justify-center z-900"
    @click.self="emit('close')"
    @touchstart="onTouchStart"
    @touchend="onTouchEnd"
  >
    <button
      class="image-modal-btn absolute top-3 right-3"
      :aria-label="$t('common.close')"
      data-test="image-modal-close"
      @click="emit('close')"
    >
      <XMarkIcon />
    </button>
    <button
      v-if="images.length > 1 && !choosingFocus"
      class="image-modal-btn absolute left-3"
      data-test="image-modal-prev"
      @click.stop="prevImage"
    >
      <ChevronLeftIcon />
    </button>
    <div class="flex flex-col items-center">
      <div class="relative" :class="{ 'cursor-crosshair': choosingFocus }">
        <img
          :src="currentImageUrl"
          class="max-h-[70vh] max-w-[90vw] object-contain rounded-lg"
          :alt="currentImage.entry.attachmentTitles?.[currentName] ?? ''"
          data-test="image-modal-picture"
          @click="onPictureClick"
        />
        <span
          v-if="choosingFocus && focus"
          class="focus-marker"
          :style="{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }"
          data-test="focus-marker"
        ></span>
      </div>
      <div class="text-white mt-4 text-center">
        <!-- A new one for each picture, so a caption being written isn't given to the next -->
        <div v-if="!choosingFocus" class="mb-1 px-4 max-w-[90vw]">
          <AttachmentTitle
            :key="`${currentId}/${currentName}`"
            :entry="currentImage.entry"
            :name="currentName"
            :placeholder="$t('attachments.addCaption')"
            :editable="editable"
          />
        </div>
        <p class="text-sm opacity-80">
          <LockedMark
            v-if="currentImage.entry.restricted"
            class="inline-block align-[-2px] mr-1"
          />{{ formattedDate }} - {{ currentImage.entry.title }}
        </p>
        <div v-if="choosingFocus" class="mt-3 px-4" data-test="focus-hint">
          <p class="text-sm">{{ $t('photoView.focusHint') }}</p>
          <div class="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              class="image-modal-action"
              :disabled="!focus"
              data-test="focus-automatic"
              @click="save({ focus: null })"
            >
              {{ $t('photoView.automatic') }}
            </button>
            <button
              type="button"
              class="image-modal-action"
              data-test="focus-done"
              @click="choosingFocus = false"
            >
              {{ $t('photoView.done') }}
            </button>
          </div>
        </div>
        <div v-else class="mt-3 px-4 flex flex-wrap justify-center gap-2">
          <template v-if="editable">
            <button
              v-if="images.length > 1"
              type="button"
              class="image-modal-action"
              :class="{ 'bg-white/30': isMain }"
              :aria-pressed="isMain"
              data-test="main-picture"
              @click="save({ main: !isMain })"
            >
              <CheckIcon v-if="isMain" class="inline-block mr-1 align-text-bottom" />
              {{ $t('photoView.main') }}
            </button>
            <button
              type="button"
              class="image-modal-action"
              data-test="choose-focus"
              @click="choosingFocus = true"
            >
              {{ $t('photoView.chooseFocus') }}
            </button>
          </template>
          <button type="button" class="image-modal-action" @click="goToEntry">
            {{ $t('entry.viewEntry') }}
          </button>
          <a
            v-if="immichUrl"
            :href="immichUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="image-modal-action"
            data-test="image-modal-immich"
          >
            <ImmichIcon />
            {{ $t('immich.openPhoto') }}
          </a>
        </div>
      </div>
    </div>
    <button
      v-if="images.length > 1 && !choosingFocus"
      class="image-modal-btn absolute right-3"
      data-test="image-modal-next"
      @click.stop="nextImage"
    >
      <ChevronRightIcon />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import LockedMark from './LockedMark.vue'
import { overlayStack } from '@/utils/overlayStack'
import { computedAsync, useEventListener } from '@vueuse/core'
import { useEntriesStore } from '../stores/entries'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import { immichPageUrl } from '@/services/immich'
import type { Entry, PhotoFocus } from '../types'
import AttachmentTitle from './AttachmentTitle.vue'
import { readImmichId } from '@/utils/immichMark'
import ImmichIcon from './ImmichIcon.vue'
import { useDialogStore } from '@/stores/dialog'
import { XMarkIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import { entryDomId } from '@/utils/entryDomId'
import { useRouter } from 'vue-router'

import { entryDate } from '@/utils/entryTime'
const { t, locale } = useI18n()

interface ImageRef {
  entry: Entry
  filename: string
}

const props = defineProps<{
  images: ImageRef[]
  startIndex: number
  /** Offers to change how the pictures are shown in their entry */
  editable?: boolean
  /** Shows an entry instead of going to it in the timeline */
  openEntry?: (id: string) => void
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const entriesStore = useEntriesStore()
const config = useConfigStore()
const lockStore = useLockStore()
const dialog = useDialogStore()
const router = useRouter()

const currentIndex = ref(props.startIndex)

// Synced changes can shorten the list while a picture is open
const currentImage = computed(
  () => props.images[Math.min(currentIndex.value, props.images.length - 1)],
)

const currentId = computed(() => currentImage.value.entry._id)
const currentName = computed(() => currentImage.value.filename)

const focus = computed(() => currentImage.value.entry.photoView?.focus?.[currentName.value])
const isMain = computed(() => currentImage.value.entry.photoView?.main === currentName.value)
const choosingFocus = ref(false)

async function save(change: { main?: boolean; focus?: PhotoFocus | null }): Promise<void> {
  try {
    await entriesStore.setPhotoView(currentId.value, currentName.value, change)
  } catch (e) {
    console.error('Failed to change how a picture is shown', e)
    dialog.alert(t('entry.failedToSave'))
  }
}

function onPictureClick(e: MouseEvent): void {
  if (!choosingFocus.value) return
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const share = (part: number, whole: number) =>
    Math.round(Math.min(1, Math.max(0, part / whole)) * 1000) / 1000
  void save({
    focus: {
      x: share(e.clientX - box.left, box.width),
      y: share(e.clientY - box.top, box.height),
    },
  })
}

// By name, so saving a change of the entry doesn't load the picture again
const currentImageBlob = computedAsync(async () => {
  const blob = await entriesStore.getEntryImage(currentId.value, currentName.value)
  return blob ? new Blob([blob as BlobPart], { type: 'image/jpeg' }) : null
}, null)
const currentImageUrl = computed(() =>
  currentImageBlob.value ? URL.createObjectURL(currentImageBlob.value) : '',
)
/** The picture on the Immich server, if it is from there and this device is connected */
const immichUrl = computedAsync(async () => {
  const auth = config.immichAuth
  if (!auth || !currentImageBlob.value) return ''
  const id = await readImmichId(currentImageBlob.value)
  return id ? immichPageUrl(auth, id) : ''
}, '')

const formattedDate = computed(() => {
  const date = entryDate(currentImage.value.entry)
  return date.toLocaleDateString(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
})

const nextImage = () => {
  choosingFocus.value = false
  let nextIndex = (currentIndex.value + 1) % props.images.length
  let attempts = 0
  while (attempts < props.images.length) {
    const img = props.images[nextIndex]
    const isLocked = img.entry.restricted && !lockStore.entriesUnlocked
    if (!isLocked) {
      currentIndex.value = nextIndex
      return
    }
    nextIndex = (nextIndex + 1) % props.images.length
    attempts++
  }
}

const prevImage = () => {
  choosingFocus.value = false
  let prevIndex = (currentIndex.value - 1 + props.images.length) % props.images.length
  let attempts = 0
  while (attempts < props.images.length) {
    const img = props.images[prevIndex]
    const isLocked = img.entry.restricted && !lockStore.entriesUnlocked
    if (!isLocked) {
      currentIndex.value = prevIndex
      return
    }
    prevIndex = (prevIndex - 1 + props.images.length) % props.images.length
    attempts++
  }
}

async function goToEntry() {
  if (props.openEntry) return props.openEntry(currentId.value)
  await entriesStore.jumpToEntry(currentImage.value.entry._id)
  await router.push({
    name: 'timeline',
    hash: '#' + entryDomId(currentImage.value.entry._id),
  })
}



// Swipe left/right for the next/previous photo, swipe down to close.
// Two-finger gestures (pinch) are left alone.
let touchStart: { x: number; y: number } | null = null

function onTouchStart(e: TouchEvent): void {
  touchStart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
}

function onTouchEnd(e: TouchEvent): void {
  if (!touchStart || e.changedTouches.length !== 1 || choosingFocus.value) return
  const dx = e.changedTouches[0].clientX - touchStart.x
  const dy = e.changedTouches[0].clientY - touchStart.y
  touchStart = null
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (props.images.length > 1) {
      if (dx < 0) nextImage()
      else prevImage()
    }
  } else if (dy > 80 && dy > Math.abs(dx) * 1.5) {
    emit('close')
  }
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'ArrowRight') nextImage()
  else if (e.key === 'ArrowLeft') prevImage()
}

useEventListener(window, 'keydown', handleKeydown)

// Register with overlay stack
const overlayId = 'image-modal'

onMounted(() => {
    overlayStack.register(overlayId, () => emit('close'))
})

onBeforeUnmount(() => {
    overlayStack.unregister(overlayId)
})
</script>

<style scoped>
@reference "../assets/main.css";

.image-modal-action {
  @apply px-4 py-2 min-h-11 rounded-md border border-white/40 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-sm font-medium;
}

.focus-marker {
  @apply absolute w-10 h-10 -ml-5 -mt-5 rounded-full border-2 border-white pointer-events-none;
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 0.6),
    inset 0 0 0 1px rgb(0 0 0 / 0.6);
}

.image-modal-btn {
  @apply flex items-center justify-center w-11 h-11 rounded-full bg-black/50 text-white hover:bg-black/70;
}

a.image-modal-action {
  @apply flex items-center gap-2 text-white;
}
</style>

<style>
/* Unlayered, to beat the global 16px icon size */
.image-modal .image-modal-btn [data-slot='icon'] {
  width: 1.75rem;
  height: 1.75rem;
}
</style>
