<template>
  <Transition name="fade">
    <div
      v-if="isVisible"
      class="fixed inset-0 z-[2000] flex items-center justify-center cursor-default bg-white/30 dark:bg-black/30 backdrop-blur-sm"
      @click="isVisible = false"
    >
      <div class="text-center transform transition-all duration-1200 ease-out select-none w-[75%]">
        <h1 class="text-xl md:text-3xl font-light tracking-wide text-gray-900 dark:text-gray-100">
          {{ rewardText }}
        </h1>
        <div class="mt-6 mx-auto w-12 h-1 bg-gray-900 dark:bg-gray-100 opacity-60 rounded-full"></div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { useEntriesStore } from '../stores/entries'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventBus } from '@vueuse/core'
import { ENTRY_UPDATED_EVENT, type EntryUpdatedEvent } from '../types'
import { isEntryCompleted } from '../utils/isEntryCompleted'
import { isRecent, writingAbout } from '../utils/writingTime'

import { entryTime } from '@/utils/entryTime'
const store = useEntriesStore()
const { tm } = useI18n()
const rewardText = ref('')
const isVisible = ref(false)

const bus = useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT)

bus.on((event: EntryUpdatedEvent) => {
  const { entry: newEntry } = event
  
  // The store hasn't been updated yet, so we can get the "old" state
  const oldEntry = event.before ?? store.entries.find(e => e._id === newEntry._id)
  
  const wasCompleted = oldEntry ? isEntryCompleted(oldEntry) : false
  const nowCompleted = isEntryCompleted(newEntry)

  if (!wasCompleted && nowCompleted) {
    const now = Date.now()

    if (isRecent(entryTime(newEntry), now)) {
      // A filter hides entries, which doesn't mean that nothing was written
      const others = store.isFiltered ? [] : store.entries.filter(e => e._id !== newEntry._id)
      const about = writingAbout(now, others.map(entryTime))
      const phrases = tm(`reward.phrases.${about}`) as string[]
      rewardText.value = phrases[Math.floor(Math.random() * phrases.length)]
      isVisible.value = true
      
      // Auto-dismiss after 2 seconds
      setTimeout(() => {
        isVisible.value = false
      }, 2000)
    }
  }
})
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.8s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
