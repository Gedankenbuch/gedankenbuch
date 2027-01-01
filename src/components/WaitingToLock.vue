<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useBackupStore } from '@/stores/backup'
import { useLockStore } from '@/stores/lock'
import { countUnsynced, isSyncReachable, waitingToLock } from '@/composables/useLockDiary'
import { activeRecording } from '@/utils/activeRecording'
import { migration } from '@/utils/migration'
import { overlayStack } from '@/utils/overlayStack'
import AppLogo from './AppLogo.vue'

const LOOK_MS = 500
/** Whoever locked may have left, so without progress it doesn't stay open longer than this */
const GIVE_UP_MS = 5 * 60 * 1000

const lock = useLockStore()
const backup = useBackupStore()
const backingUp = ref(backup.running)
const percent = computed(() => {
  const p = migration.value ?? backup.progress
  return p?.total ? Math.floor((p.done / p.total) * 100) : 0
})
const count = ref(0)
const reachable = ref(isSyncReachable())
/** Changes don't keep the diary open if the server was out of reach all along */
let canUpload = false
const lockButton = useTemplateRef<HTMLButtonElement>('lockButton')

let timer: ReturnType<typeof setTimeout> | undefined
let progressAt = Date.now()
let doneBefore = 0
let closed = false

async function look(): Promise<void> {
  // Saving it is a change to upload as well
  if (activeRecording.exists()) await activeRecording.finish()
  canUpload ||= isSyncReachable()
  const unsynced = canUpload ? await countUnsynced() : 0
  if (closed) return
  const done = (backup.progress?.done ?? 0) + (migration.value?.done ?? 0)
  if (unsynced !== count.value || done !== doneBefore) progressAt = Date.now()
  doneBefore = done
  count.value = unsynced
  backingUp.value = backup.running
  reachable.value = isSyncReachable()
  if (!(unsynced || backingUp.value || migration.value) || Date.now() - progressAt > GIVE_UP_MS) lock.lock()
  else timer = setTimeout(look, LOOK_MS)
}

const stayOpen = () => {
  waitingToLock.value = false
}

const overlayId = 'waiting-to-lock'
onMounted(() => {
  overlayStack.register(overlayId, stayOpen)
  lockButton.value?.focus()
  void look()
})
onBeforeUnmount(() => {
  closed = true
  clearTimeout(timer)
  overlayStack.unregister(overlayId)
  // Also if the diary locked by itself meanwhile
  waitingToLock.value = false
})
</script>

<template>
  <!-- Covers everything: whoever locks the diary doesn't want it to be seen -->
  <div
    class="fixed inset-0 z-[2500] flex items-center justify-center overflow-y-auto p-6 bg-white dark:bg-gray-900"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="waiting-to-lock-title"
    aria-describedby="waiting-to-lock-info"
    data-test="waiting-to-lock"
  >
    <div class="max-w-sm w-full space-y-4 text-center">
      <AppLogo class="w-24 h-24 mx-auto text-gray-800 dark:text-gray-200" />
      <h2
        id="waiting-to-lock-title"
        class="text-lg font-semibold text-gray-900 dark:text-gray-100"
        aria-live="polite"
      >
        <span v-if="migration" class="block">{{ $t(`e2e.${migration.kind}`) }}</span>
        <span v-if="backingUp" class="block">{{ $t('waitingToLock.backup') }}</span>
        <span v-if="count" class="block">{{
          $t(reachable ? 'waitingToLock.title' : 'waitingToLock.titleOffline', { n: count }, count)
        }}</span>
        <span v-if="!migration && !backingUp && !count">{{ $t('waitingToLock.checking') }}</span>
      </h2>
      <!-- Not read out at every step -->
      <p
        v-if="migration || backingUp"
        class="text-sm tabular-nums text-gray-600 dark:text-gray-400"
        aria-hidden="true"
      >
        {{ percent }} %
      </p>
      <p id="waiting-to-lock-info" class="text-sm text-gray-600 dark:text-gray-400">
        {{
          migration
            ? $t('waitingToLock.migrationInfo')
            : backingUp
              ? $t('waitingToLock.backupInfo')
              : reachable
                ? $t('waitingToLock.info')
                : $t('waitingToLock.offline')
        }}
      </p>
      <div class="flex flex-wrap justify-center gap-3 pt-2">
        <button type="button" class="btn-secondary" data-test="stay-open" @click="stayOpen">
          {{ $t('waitingToLock.stayOpen') }}
        </button>
        <button
          ref="lockButton"
          type="button"
          class="btn-primary"
          data-test="lock-anyway"
          @click="lock.lock()"
        >
          {{ $t('waitingToLock.lockNow') }}
        </button>
      </div>
    </div>
  </div>
</template>
