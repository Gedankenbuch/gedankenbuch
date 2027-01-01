<!-- What helps so that the browser keeps the diary when space runs low. Only shown while it doesn't agree. -->
<template>
  <p v-if="asks">{{ $t('setup.storage.ask') }}</p>
  <template v-else>
    <p>{{ $t('setup.storage.text') }}</p>
    <ul class="space-y-1" data-test="setup-storage-help">
      <li v-for="{ id, done, action, run } in help" :key="id" class="flex items-start gap-3 py-1">
        <CheckCircleIcon v-if="done" class="size-6 shrink-0 text-green-700 dark:text-green-400" />
        <span v-else class="flex justify-center w-6 shrink-0" aria-hidden="true">•</span>
        <span class="flex-1">{{ $t(`setup.storage.${id}`) }}</span>
        <button
          v-if="action && !done"
          type="button"
          class="btn-secondary min-h-11"
          :data-test="`setup-storage-${id}`"
          @click="run"
        >
          {{ $t(action) }}
        </button>
      </li>
    </ul>
    <p>{{ $t('setup.storage.backup') }}</p>
  </template>
  <p v-if="refused" class="text-sm text-amber-700 dark:text-amber-400" role="status">
    {{ $t(asks ? 'setup.storage.refused' : 'setup.storage.still') }}
  </p>
  <div class="flex justify-end gap-2">
    <!-- The button to skip -->
    <slot />
    <button type="button" class="btn-primary min-h-11" data-test="setup-persist" @click="ask">
      {{ $t(asks ? 'setup.storage.action' : 'setup.storage.check') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckCircleIcon } from '@heroicons/vue/24/outline'
import { install, installed, installWay } from '@/composables/useInstall'
import { browserAsksToKeep, useSafetyStore } from '@/stores/safety'

const emit = defineEmits<{ kept: [] }>()
const safety = useSafetyStore()
const asks = browserAsksToKeep()
const refused = ref(false)
const permission = ref(globalThis.Notification?.permission)

interface Help {
  id: string
  done?: boolean
  action?: string
  run?: () => void
}

/** From Chromium's source (important_sites_util.cc). Safari only cares for the installed app. */
const help = computed<Help[]>(() => {
  const use = { id: 'use' }
  if (!('userAgentData' in navigator)) {
    if (installed.value) return [use]
    return [{ id: installWay() === 'share' ? 'homeScreen' : 'dock' }, use]
  }
  const way = installWay()
  return [
    way === 'button' || installed.value
      ? { id: 'install', done: installed.value, action: 'setup.install.action', run: installApp }
      : { id: 'installMenu' },
    permission.value === 'denied'
      ? { id: 'blocked' }
      : {
          id: 'notifications',
          done: permission.value === 'granted',
          action: 'setup.storage.allow',
          run: allowNotifications,
        },
    { id: 'bookmark' },
    use,
  ]
})

async function ask(): Promise<void> {
  refused.value = false
  if (await safety.requestPersistence().catch(() => false)) emit('kept')
  else refused.value = true
}

/** After a step that helps. It isn't worth a word if the browser wants more. */
async function askAgain(): Promise<void> {
  if (await safety.requestPersistence().catch(() => false)) emit('kept')
}

async function installApp(): Promise<void> {
  if (await install()) await askAgain()
}

async function allowNotifications(): Promise<void> {
  permission.value = await Notification.requestPermission()
  if (permission.value === 'granted') await askAgain()
}
</script>
