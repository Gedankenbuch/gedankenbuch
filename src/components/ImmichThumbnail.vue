<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { PhotoIcon } from '@heroicons/vue/24/outline'
import type { ImmichAuth, ImmichPhoto } from '@/services/immich'
import { getThumbnail } from '@/services/immichThumbnails'

const props = defineProps<{ auth: ImmichAuth; photo: ImmichPhoto }>()

const src = ref('')
const failed = ref(false)
const box = useTemplateRef<HTMLElement>('box')
let request: AbortController | null = null

// The margin only counts for the element that scrolls, which is the dialog
const scroller = shallowRef<HTMLElement | null>()
onMounted(() => {
  let el = box.value?.parentElement ?? null
  while (el && !['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) el = el.parentElement
  scroller.value = el
})

const MARGIN_ABOVE = 200
// Only what is in sight or about to be, as a day can have hundreds of pictures
const { stop } = useIntersectionObserver(
  () => (scroller.value === undefined ? null : box.value),
  async (changes) => {
    request?.abort()
    request = null
    const change = changes.at(-1)
    if (!change?.isIntersecting) return
    const top = (change.rootBounds?.top ?? 0) + MARGIN_ABOVE
    const distance = Math.abs(change.boundingClientRect.top - top)
    const current = (request = new AbortController())
    try {
      const image = await getThumbnail(props.auth, props.photo.id, distance, current.signal)
      if (current.signal.aborted) return
      src.value = URL.createObjectURL(image)
    } catch {
      if (current.signal.aborted) return
      failed.value = true
    }
    stop()
  },
  { root: scroller, rootMargin: `${MARGIN_ABOVE}px 0px 1000px` },
)

onBeforeUnmount(() => {
  request?.abort()
  if (src.value) URL.revokeObjectURL(src.value)
})
</script>

<template>
  <span
    ref="box"
    class="flex items-center justify-center aspect-square w-full rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800"
  >
    <img v-if="src" :src="src" alt="" class="w-full h-full object-cover" />
    <PhotoIcon v-else-if="failed" class="text-gray-400" :title="$t('immich.failedPhoto')" />
  </span>
</template>
