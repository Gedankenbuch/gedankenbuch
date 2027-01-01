<template>
  <div class="w-full h-full">
    <img 
      v-if="imageUrl" 
      :src="imageUrl" 
      class="w-full h-full object-cover"
      :style="style"
      @load="onLoad"
    />
    <div 
      v-else 
      class="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-500 opacity-20 flex items-center justify-center"
    >
      <span class="text-[10px] text-white font-bold">{{ year }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { Entry } from '@/types'
import { useSmartCrop } from '@/composables/useSmartCrop'
import { entryPhotos } from '@/utils/entryPhotos'
import { useEntriesStore } from '@/stores/entries'

import { entryDate } from '@/utils/entryTime'
const props = defineProps<{
  entry: Entry
}>()

const entriesStore = useEntriesStore()
const imageUrl = ref<string | null>(null)

const year = computed(() => entryDate(props.entry).getFullYear())

const filename = computed(() => entryPhotos(props.entry)[0]?.name)
const { style, onLoad } = useSmartCrop(() => `${props.entry._id}/${filename.value}`, {
  focus: () => props.entry.photoView?.focus?.[filename.value ?? ''],
})

onMounted(async () => {
    if (filename.value) {
        const blob = await entriesStore.getEntryImage(props.entry._id, filename.value)
        if (blob) {
            imageUrl.value = URL.createObjectURL(blob as Blob)
        }
    }
})
</script>
