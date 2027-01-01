<template>
  <div
    v-if="shown"
    class="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[38] flex justify-center px-4 pointer-events-none"
  >
    <p
      class="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
      role="status"
      data-test="backup-running"
    >
      {{ $t('backup.keepOpen') }}
      <!-- Not read out at every step -->
      <span v-if="percent !== null" aria-hidden="true">{{ percent }} %</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useEventListener, useWakeLock } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { useBackupStore } from '@/stores/backup'
import { migration } from '@/utils/migration'

/** Small diaries are done before anyone could read a notice */
const SHOW_AFTER_MS = 2000

const backup = useBackupStore()
const route = useRoute()
const slow = ref(false)
// The backup page shows it itself
const shown = computed(() => slow.value && route.query.tab !== 'backup')
const percent = computed(() => {
  const p = backup.progress
  return p?.total ? Math.floor((p.done / p.total) * 100) : null
})

/** Encrypting all entries needs the app open as well, but shows its own progress */
const busy = computed(() => backup.running || !!migration.value)

// A phone that turns its screen off pauses the app, and with it the work
const wakeLock = useWakeLock()
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => backup.running,
  (running) => {
    clearTimeout(timer)
    slow.value = false
    if (running) timer = setTimeout(() => (slow.value = true), SHOW_AFTER_MS)
  },
)
watch(busy, (is) => {
  void (is ? wakeLock.request('screen') : wakeLock.release()).catch(() => {})
})

// The browser asks before it closes the app
useEventListener(window, 'beforeunload', (e: BeforeUnloadEvent) => {
  if (busy.value) e.preventDefault()
})
</script>
