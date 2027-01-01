<template>
  <template v-if="entries.length">
    <PictureGallery
      :entries="entries"
      years
      months
      class="p-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
    />
    <div ref="loadTrigger" class="h-1"></div>
  </template>
  <div v-else class="p-8 text-center text-gray-500 italic">
    {{ $t('gallery.noImages') }}
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import PictureGallery from '@/components/PictureGallery.vue'

const entriesStore = useEntriesStore()

/** Those with pictures, as far as the diary has been searched for them */
const entries = ref<Entry[]>([])
/** Where to go on in entriesStore.entryIndex */
const dbScanIndex = ref(0)
const loading = ref(false)
const finished = ref(false)

const loadTrigger = ref<HTMLElement | null>(null)

async function loadMore() {
  if (loading.value || finished.value) return
  loading.value = true

  try {
    // Goes on until it has some pictures or reaches the end
    const found = await entriesStore.scanForImages(dbScanIndex.value)
    entries.value.push(...found.entries)
    dbScanIndex.value = found.nextIndex
    if (!found.entries.length || found.nextIndex >= entriesStore.entryIndex.length) {
      finished.value = true
    }
  } catch (e) {
    console.error('Error loading gallery images:', e)
  } finally {
    loading.value = false
  }
}

onMounted(loadMore)

useIntersectionObserver(loadTrigger, ([{ isIntersecting }]) => {
  if (isIntersecting) loadMore()
})
</script>
