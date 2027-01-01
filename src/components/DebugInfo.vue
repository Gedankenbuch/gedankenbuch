<template>
  <div v-if="appMode.DEV" class="fixed right-4 top-4 z-50 flex flex-col items-end pointer-events-none font-sans">
    <!-- Toggle Button -->
    <button
      @click="isOpen = !isOpen"
      class="pointer-events-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-gray-800 text-gray-200 shadow-lg transition-all hover:bg-gray-700 hover:scale-110 active:scale-95 border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
      :title="isOpen ? $t('debug.hideInfo') : $t('debug.showInfo')"
    >
      <span v-if="isOpen" class="text-xs">✕</span>
      <span v-else class="text-sm">🐞</span>
    </button>

    <!-- Content Panel -->
    <div
      v-if="isOpen"
      class="pointer-events-auto w-72 rounded-lg border border-gray-700 bg-gray-900/95 p-4 text-xs shadow-2xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 duration-200"
    >
      <div class="mb-3 flex items-center justify-between border-b border-gray-700 pb-2">
        <h3 class="font-bold text-blue-400">{{ $t('debug.title') }}</h3>
        <span class="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] text-gray-400">{{ appMode.MODE }}</span>
      </div>

      <div class="space-y-4">
        <!-- Store Stats -->
        <div>
          <div class="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">{{ $t('debug.entriesStore') }}</div>
          <div class="grid grid-cols-2 gap-y-1 gap-x-2">
            <div class="flex justify-between border-b border-gray-800 pb-0.5">
              <span class="text-gray-400">{{ $t('debug.totalLoaded') }}</span>
              <span class="font-mono font-bold text-white">{{ entriesStore.entries.length }}</span>
            </div>
            <div class="flex justify-between border-b border-gray-800 pb-0.5">
              <span class="text-gray-400">{{ $t('debug.indexed') }}</span>
              <span class="font-mono text-white">{{ entriesStore.entryIndex.length }}</span>
            </div>
            <div class="col-span-2 flex justify-between border-b border-gray-800 pb-0.5 pt-0.5">
              <span class="text-gray-400">{{ $t('debug.indexStatus') }}</span>
              <span 
                class="font-mono font-bold"
                :class="entriesStore.indexFullyLoaded ? 'text-emerald-400' : 'text-amber-400'"
              >
                {{ entriesStore.indexFullyLoaded ? $t('debug.complete') : $t('debug.loading') }}
              </span>
            </div>
          </div>
        </div>

        <!-- Pagination -->
        <div>
          <div class="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">{{ $t('debug.pagination') }}</div>
          <div class="flex space-x-2">
            <div 
              class="flex-1 rounded border px-2 py-1 text-center"
              :class="entriesStore.hasMore ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-gray-700 bg-gray-800/50 text-gray-600'"
            >
              {{ $t('debug.older') }}
            </div>
            <div 
              class="flex-1 rounded border px-2 py-1 text-center"
              :class="entriesStore.hasNewer ? 'border-blue-500/30 bg-blue-500/10 text-blue-400' : 'border-gray-700 bg-gray-800/50 text-gray-600'"
            >
              {{ $t('debug.newer') }}
            </div>
          </div>
        </div>

        <!-- Timeline -->
        <div>
          <div class="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">{{ $t('debug.timelineRange') }}</div>
          <div class="space-y-2 rounded bg-gray-800/50 p-2 font-mono text-[10px]">
            <div class="flex flex-col gap-0.5">
              <span class="text-blue-300">{{ $t('debug.newestLoaded') }}:</span>
              <span class="truncate text-gray-300">{{ formatDate(entriesStore.entries[0]?.timestamp) }}</span>
            </div>
            <div class="flex flex-col gap-0.5 border-t border-gray-700 pt-1">
              <span class="text-emerald-300">{{ $t('debug.oldestLoaded') }}:</span>
              <span class="truncate text-gray-300">{{ formatDate(entriesStore.entries[entriesStore.entries.length - 1]?.timestamp) }}</span>
            </div>
            <div class="flex flex-col gap-0.5 border-t border-gray-700 pt-1">
              <span class="text-purple-300">{{ $t('debug.absoluteFirst') }}:</span>
              <span class="truncate text-gray-300">{{ entriesStore.firstTimestamp ? formatDate(entriesStore.firstTimestamp) : 'N/A' }}</span>
            </div>
          </div>
        </div>

        <!-- Remote Stats -->
        <div v-if="config.syncEnabled">
             <button @click="showRemoteStats = !showRemoteStats" class="w-full flex items-center justify-between mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500 hover:text-gray-300">
                <span>{{ $t('debug.remoteDatabase') }}</span>
                <span>{{ showRemoteStats ? '[-]' : '[+]' }}</span>
             </button>
             
             <div v-if="showRemoteStats && remoteInfo" class="space-y-1 rounded bg-gray-800/50 p-2 font-mono text-[10px]">
                <div v-for="(val, key) in remoteInfo" :key="key" class="flex justify-between border-b last:border-0 border-gray-700 pb-0.5">
                   <span class="text-gray-400 truncate mr-2">{{ key }}</span>
                   <span class="text-white truncate">{{ val }}</span>
                </div>
             </div>
             <div v-else-if="showRemoteStats" class="text-[10px] text-gray-500 italic px-2">
                 {{ $t('common.loading') }}
             </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEntriesStore } from '@/stores/entries'
import { useConfigStore } from '@/stores/config'
import db from '@/services/db'
import { computed, ref, watch, onUnmounted } from 'vue'

const entriesStore = useEntriesStore()
const config = useConfigStore()
const isOpen = ref(false)
const showRemoteStats = ref(false)

const appMode = computed(() => import.meta.env)

if (appMode.value.MODE === 'development') {
  document.title = `Timeline - ${appMode.value.MODE}`
}

function formatDate(ts: number | string | undefined) {
  if (!ts) return 'Waiting...'
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
  } catch {
    return 'Invalid Date'
  }
}

// Remote Stats Logic
const remoteInfo = ref<Record<string, unknown> | null>(null)
let statsTimer: ReturnType<typeof setInterval> | undefined

const fetchStats = async () => {
    if (!config.remoteUrl) return
    try {
        const info = (await db.getRemoteInfo(
            config.remoteUrl,
            config.remoteUsername,
            config.remotePassword
        )) as unknown as Record<string, unknown>
        
        // Simplify sequence IDs
        if (typeof info.update_seq === 'string') info.update_seq = info.update_seq.split('-')[0]
        if (typeof info.purge_seq === 'string') info.purge_seq = info.purge_seq.split('-')[0]
        
        remoteInfo.value = info
    } catch {
        // Silent fail in debug
    }
}

watch(
    [() => config.syncStatus, () => config.syncEnabled, isOpen, showRemoteStats],
    () => {
        // Clear existing timer
        if (statsTimer) {
            clearInterval(statsTimer)
            statsTimer = undefined
        }

        // Only poll if:
        // 1. Debug panel is open
        // 2. Remote stats section is expanded
        // 3. Sync is active or paused (not disabled/error state generally implies we might want to see specific error, but user asked for active/paused)
        // actually user said: "only poll them when sync is active or paused"
        const shouldPoll = 
            isOpen.value && 
            showRemoteStats.value && 
            config.syncEnabled &&
            ['connected', 'active', 'paused'].includes(config.syncStatus)

        if (shouldPoll) {
            fetchStats() // Initial fetch
            statsTimer = setInterval(fetchStats, 2000)
        }
    },
    { immediate: true }
)

onUnmounted(() => {
    if (statsTimer) clearInterval(statsTimer)
})
</script>
