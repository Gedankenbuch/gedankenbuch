<template>
  <img
    v-if="url"
    :src="url"
    alt=""
    class="w-full h-full object-cover"
    :style="style"
    @load="onLoad"
  />
  <slot v-else />
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useSmartCrop } from '@/composables/useSmartCrop'
import { usePagesStore } from '@/stores/pages'
import type { Page } from '@/types/page'

const props = defineProps<{ page: Page }>()
const pagesStore = usePagesStore()

const url = ref('')
const { style, onLoad } = useSmartCrop(() => `${props.page._id}/${props.page.cover}`)

function setUrl(value: string): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = value
}

watch(
  () => [props.page._id, props.page.cover],
  async (_, __, onCleanup) => {
    let stale = false
    onCleanup(() => (stale = true))
    try {
      const blob = await pagesStore.getCover(props.page)
      if (!stale) setUrl(blob ? URL.createObjectURL(blob) : '')
    } catch (e) {
      console.error('Failed to load the picture of a page', e)
      if (!stale) setUrl('')
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => setUrl(''))
</script>
