<template>
  <div ref="el" class="relative w-full h-full">
    <div
      v-if="!loaded"
      class="absolute inset-0 rounded-3xl bg-neutral-200 dark:bg-neutral-700 animate-pulse"
    />
    <img
      v-if="imageData"
      :src="imageData"
      :style="imgComputedStyle"
      class="cursor-pointer"
      :alt="caption"
      loading="lazy"
      @load="onLoad"
      :title="`${entryDate(props.entry).toLocaleDateString()}: ${props.entry.title || '-'}`"
      @click="showModal = true"
    />
    <p
      v-if="loaded && !readonly && caption"
      class="caption absolute inset-x-1 bottom-1 truncate pl-4 pr-12 pt-8 pb-2 text-sm text-white pointer-events-none"
      data-test="image-caption"
    >
      {{ caption }}
    </p>
    <InlineDelete
      v-if="loaded && !props.readonly"
      :label="$t('attachments.deletePicture')"
      :action="removeImage"
      on-picture
      data-test="image-delete"
    />
    <Teleport to="body">
      <ImageModal
        v-if="showModal"
        :images="images"
        :start-index="startIndex"
        :editable="!readonly"
        :open-entry="openEntry && showEntry"
        @close="showModal = false"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { computedAsync, useIntersectionObserver } from '@vueuse/core'
import type { Entry, MediaAttachment } from '../types'
import { useEntriesStore } from '../stores/entries'
import ImageModal from './ImageModal.vue'
import InlineDelete from './InlineDelete.vue'
import { isImageAttachment } from '../utils/isImageAttachment'
import { useSmartCrop } from '@/composables/useSmartCrop'
import { overlayStack } from '@/utils/overlayStack'

import { entryDate } from '@/utils/entryTime'
interface ImageRef {
  entry: Entry
  filename: string
}

const entriesStore = useEntriesStore()

const props = defineProps<{
  entry: Entry
  image: string
  imgStyle?: Record<string, string>
  readonly?: boolean
  /** Finds the best part itself where the user hasn't chosen one */
  smartCrop?: boolean
  allImages?: ImageRef[]
  /** Shows an entry from the large view instead of going to it in the timeline */
  openEntry?: (id: string) => void
}>()

const { style: cropStyle, onLoad: crop } = useSmartCrop(
  () => `${props.entry._id}/${props.image}`,
  {
    focus: () => props.entry.photoView?.focus?.[props.image],
    automatic: () => props.smartCrop,
  },
)
const imgComputedStyle = computed(() => ({
  maxHeight: '60vh',
  ...props.imgStyle,
  ...cropStyle.value,
}))

const caption = computed(() => props.entry.attachmentTitles?.[props.image] ?? '')

const el = ref<HTMLElement | null>(null)
const loaded = ref(false)
const isVisible = ref(false)

const { stop } = useIntersectionObserver(
  el,
  ([{ isIntersecting }]) => {
    if (isIntersecting) {
      isVisible.value = true
      stop()
    }
  },
  {
    rootMargin: '200px',
  },
)

const imageData = computedAsync(async () => {
  if (!isVisible.value || !props.entry._attachments) return ''
  const attachment_name = props.image
  const blob = await entriesStore.getEntryImage(props.entry._id, attachment_name)
  if (!blob) return ''
  return URL.createObjectURL(new Blob([blob as BlobPart], { type: 'image/jpeg' }))
}, '')

const onLoad = async (event: Event): Promise<void> => {
  await crop(event)
  loaded.value = true
}

const images = computed<ImageRef[]>(() => {
  if (props.allImages) return props.allImages
  const atts = props.entry._attachments
    ? (Object.entries(props.entry._attachments) as [string, MediaAttachment][])
        .filter(([filename, meta]) => isImageAttachment(filename, meta.content_type))
        .map(([filename]) => filename)
    : []
  return atts.map((filename) => ({ entry: props.entry, filename }))
})

const startIndex = computed(() =>
  images.value.findIndex(
    (img) => img.entry._id === props.entry._id && img.filename === props.image,
  ),
)

const showModal = ref(false)

async function showEntry(id: string): Promise<void> {
  showModal.value = false
  await nextTick()
  await overlayStack.historySettled()
  props.openEntry?.(id)
}

const removeImage = async (): Promise<void> => {
  if (props.entry._attachments && props.image) {
    await entriesStore.deleteEntryImage(props.entry._id, props.image)
  }
}
</script>

<style scoped>
@reference "../assets/main.css";

img {
  @apply w-full h-full p-0 m-0 object-cover rounded-3xl dark:border-neutral-500 border-amber-50 border-4 drop-shadow-lg;
}

.caption {
  @apply bg-gradient-to-t from-black/70 to-transparent rounded-b-[1.25rem];
}
</style>
