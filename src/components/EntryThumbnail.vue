<template>
  <span
    v-if="filename && !failed"
    ref="box"
    class="block rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700"
    data-test="entry-thumbnail"
  >
    <img
      v-if="url"
      :src="url"
      alt=""
      class="w-full h-full object-cover"
      :style="style"
      @load="onLoad"
    />
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useSmartCrop } from '@/composables/useSmartCrop'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import { entryPhotos } from '@/utils/entryPhotos'

/** A picture of an entry, read once it is about to be visible. */
const props = defineProps<{
  entry: Entry
  /** Which picture; the first one if not given */
  name?: string
}>()
const entriesStore = useEntriesStore()

const filename = computed(() => props.name ?? entryPhotos(props.entry)[0]?.name)

const box = useTemplateRef<HTMLElement>('box')
const near = ref(false)
const { stop } = useIntersectionObserver(
  box,
  ([{ isIntersecting }]) => {
    if (!isIntersecting) return
    near.value = true
    stop()
  },
  { rootMargin: '200px' },
)

const url = ref('')
const { style, onLoad } = useSmartCrop(() => `${props.entry._id}/${filename.value}`, {
  focus: () => props.entry.photoView?.focus?.[filename.value ?? ''],
})
const failed = ref(false)
function setUrl(value: string): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = value
}

watch([near, () => props.entry._id, filename], async ([isNear, id, name], _, onCleanup) => {
  if (!isNear || !name) return
  let stale = false
  onCleanup(() => (stale = true))
  failed.value = false
  try {
    const blob = (await entriesStore.getEntryImage(id, name)) as Blob
    if (!stale) setUrl(URL.createObjectURL(blob))
  } catch (e) {
    console.error('Failed to load the picture of an entry', e)
    if (!stale) failed.value = true
  }
})
onBeforeUnmount(() => setUrl(''))
</script>
