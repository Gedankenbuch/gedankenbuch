<template>
  <BaseModal 
    :is-open="modelValue"
    :title="$t('onThisDay.titleWithDate', { date: formattedDate })" 
    max-width="max-w-5xl" 
    @close="close"
  >
    <div v-if="birthdays.length > 0" class="flex flex-wrap gap-3 px-4 sm:px-6 pt-4">
      <BirthdayChips :pages="birthdays" @open="close" />
    </div>
    <div class="flex-1  p-4 sm:p-6 h-[70vh]">
         <div v-if="loading" class="flex justify-center items-center h-full">
            <span class="loading-spinner">{{ $t('common.loading') }}</span>
         </div>
         
         <div v-else-if="entries.length === 0" class="flex justify-center items-center h-full text-gray-500">
            {{ $t('onThisDay.noEntries') }}
         </div>

         <!-- Horizontal Carousel -->
         <div v-else class="flex gap-6 h-full items-start min-w-min pl-4 overflow-x-auto overflow-y-hidden custom-scrollbar">
            <div v-for="yearGroup in entriesByYear" :key="yearGroup.year" class="flex flex-col h-full min-w-[300px] max-w-[320px]">
                <div class="mb-3 flex items-baseline justify-between px-1 shrink-0 sticky top-0  z-10 py-1">
                    <span class="text-lg font-bold text-gray-800 dark:text-gray-200">{{ yearGroup.year }}</span>
                    <span class="text-xs font-medium text-gray-500 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full">
                         {{ $t('onThisDay.yearsAgo', yearGroup.timeAgo) }}
                    </span>
                </div>
                
                <div class="flex flex-col gap-3 overflow-y-auto pr-1 pb-2 custom-scrollbar flex-1">
                    <EntryCard 
                        v-for="entry in yearGroup.entries" 
                        :key="entry._id" 
                        :entry="entry" 
                        class="hover:shadow-md transition-shadow duration-200 shrink-0"
                        :show-year="false"
                        @click="openEntry(entry)"
                    />
                </div>
            </div>
         </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import BirthdayChips from './BirthdayChips.vue'
import EntryCard from './EntryCard.vue'
import type { Entry } from '@/types'
import { useRouter } from 'vue-router'
import { entryDomId } from '@/utils/entryDomId'
import BaseModal from './BaseModal.vue'

import { entryDate } from '@/utils/entryTime'
const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const entriesStore = useEntriesStore()
const pagesStore = usePagesStore()
const { locale } = useI18n()
const router = useRouter()
const loading = ref(false)
const entries = ref<Entry[]>([])

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const birthdays = computed(() => pagesStore.birthdaysOn(new Date()))

const formattedDate = computed(() => {
    return new Date().toLocaleDateString(locale.value, { 
        weekday: 'long', 
        month: 'long', 
        day: 'numeric' 
    })
})

const entriesByYear = computed(() => {
    const grouped: Record<number, Entry[]> = {}
    entries.value.forEach(e => {
        const year = entryDate(e).getFullYear()
        if (!grouped[year]) grouped[year] = []
        grouped[year].push(e)
    })
    
    return Object.keys(grouped)
        .sort((a, b) => Number(b) - Number(a))
        .map(year => ({
            year: Number(year),
            entries: grouped[Number(year)],
            timeAgo: new Date().getFullYear() - Number(year)
        }))
})

watch(() => props.modelValue, (newVal) => {
    if (newVal) {
        pagesStore.preload()
        loadEntries()
    } else {
        entries.value = []
    }
}, { immediate: true })

async function loadEntries() {
    loading.value = true
    try {
        entries.value = await entriesStore.getOnThisDayEntries()
    } catch (e) {
        console.error("Failed to load On This Day entries", e)
    } finally {
        loading.value = false
    }
}

function close() {
    isOpen.value = false
}

function openEntry(entry: Entry) {
    emit('update:modelValue', false)
    // Use hash navigation to let Timeline handle the scrolling and data loading
    router.push({ 
        name: 'timeline',
        hash: '#' + entryDomId(entry._id) 
    })
}


</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: rgba(156, 163, 175, 0.3);
  border-radius: 3px;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: rgba(156, 163, 175, 0.5);
}
</style>
