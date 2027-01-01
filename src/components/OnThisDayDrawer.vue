<template>
  <div 
    v-if="isVisible && (entries.length > 0 || birthdays.length > 0)"
    ref="banner"
    class="on-this-day-drawer sticky top-0 z-[100] bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm border-b border-gray-200 dark:border-gray-700 shadow-sm"
  >
    <div class="max-w-7xl mx-auto px-4 py-2 flex items-center gap-4 sm:gap-6">
      <!-- Summary Section -->
      <div class="flex-shrink-0">
        <h2 class="text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-0.5">
          {{ $t('common.onThisDay') }}
        </h2>
        <p v-if="entries.length > 0" class="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 whitespace-nowrap">
          {{ $t('common.memories', { n: entries.length }) }}
        </p>
      </div>

      <!-- Teasers Section -->
      <div class="flex-1 flex gap-3 overflow-x-auto py-1 no-scrollbar items-center">
        <BirthdayChips :pages="birthdays" />
        <div 
          v-for="entry in entries" 
          :key="entry._id"
          class="flex-shrink-0 flex items-center gap-2 p-1.5 pr-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors max-w-[180px] sm:max-w-[220px]"
          @click="scrollToEntry(entry)"
        >
          <div
            class="w-10 h-10 sm:w-12 sm:h-12 rounded bg-gray-200 dark:bg-gray-700 flex-shrink-0 overflow-hidden relative"
          >
            <div
              v-if="isHidden(entry)"
              class="w-full h-full flex items-center justify-center text-gray-500 dark:text-gray-400"
            >
              <LockedMark />
            </div>
            <OnThisDayTeaserImage v-else :entry="entry" />
          </div>
          <div class="min-w-0">
            <div class="text-[9px] sm:text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
              {{ entryDate(entry).getFullYear() }}
            </div>
            <div class="text-xs font-medium text-gray-800 dark:text-gray-200 truncate">
              <LockedMark
                v-if="entry.restricted && !isHidden(entry)"
                class="inline-block align-[-2px] mr-1 text-red-600 dark:text-red-400"
              />
              {{
                entry.title ||
                (isHidden(entry) ? $t('common.locked') : plainText(entry.content)) ||
                $t('common.untitled')
              }}
            </div>
          </div>
        </div>
      </div>

      <!-- Actions Section -->
      <div class="flex-shrink-0 flex items-center gap-2 border-l border-gray-200 dark:border-gray-700 pl-4">
        <button 
          v-if="entries.length > 0"
          class="hidden sm:block px-3 py-1.5 text-xs font-semibold bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-full transition-colors whitespace-nowrap"
          @click="$emit('viewAll')"
        >
          {{ $t('common.viewAll') }}
        </button>
        <button 
          v-if="entries.length > 0"
          class="sm:hidden px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
          @click="$emit('viewAll')"
        >
           <span class="text-xs font-bold">{{ $t('common.all') }}</span>
        </button>
        <button 
          class="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full transition-colors"
          @click="dismiss"
        >
          <XMarkIcon class="w-4 h-4" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import { entryDomId } from '@/utils/entryDomId'
import { htmlToPlainText } from '@/utils/sanitizeHtml'
import { useRouter } from 'vue-router'
import BirthdayChips from './BirthdayChips.vue'
import LockedMark from './LockedMark.vue'
import OnThisDayTeaserImage from './OnThisDayTeaserImage.vue'

import { entryDate } from '@/utils/entryTime'
defineEmits<{
  (e: 'viewAll'): void
}>()

/** How much of the top of the window the banner covers, 0 while it is hidden */
const height = defineModel<number>('height', { default: 0 })
const banner = ref<HTMLElement | null>(null)
const { height: measured } = useElementSize(banner, undefined, { box: 'border-box' })
watch(measured, (value) => (height.value = Math.round(value)))

const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const pagesStore = usePagesStore()
const router = useRouter()

const isVisible = computed(() => lockStore.showOnThisDay)
const entries = computed(() => entriesStore.onThisDayEntries)
const isHidden = (entry: Entry) => !!entry.restricted && !lockStore.entriesUnlocked
const birthdays = computed(() => pagesStore.birthdaysOn(new Date()))

onMounted(async () => {
    pagesStore.preload()
    await entriesStore.getOnThisDayEntries()
})

function dismiss() {
    lockStore.setShowOnThisDay(false)
}

function scrollToEntry(entry: Entry) {
    // Use hash navigation to let Timeline handle the scrolling and data loading
    router.push({ 
        name: 'timeline',
        hash: '#' + entryDomId(entry._id) 
    })
}

function plainText(content: string) {
    return htmlToPlainText(content)
}
</script>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
