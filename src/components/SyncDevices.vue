<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ComputerDesktopIcon, DevicePhoneMobileIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { useConfigStore } from '@/stores/config'
import { useDevicesStore, type Device } from '@/stores/devices'
import { useDialogStore } from '@/stores/dialog'
import { timeAgo } from '@/utils/timeAgo'

const { t, locale } = useI18n()
const clockLocale = useTimeLocale()
const config = useConfigStore()
const store = useDevicesStore()
const dialog = useDialogStore()

const now = ref(Date.now())
let clock: ReturnType<typeof setInterval>
onMounted(() => {
  store.load().catch((e) => console.error('Failed to load devices', e))
  clock = setInterval(() => (now.value = Date.now()), 60 * 1000)
})
onUnmounted(() => clearInterval(clock))

const isPhone = (device: Device) => ['Android', 'iPhone', 'iPad'].includes(device.info?.os ?? '')

function platform({ info }: Device): string {
  if (info?.browser && info.os) {
    return t('settings.sync.devices.browserOn', { browser: info.browser, os: info.os })
  }
  return info?.browser || info?.os || ''
}

const label = (device: Device) =>
  device.info?.name ||
  device.info?.model ||
  platform(device) ||
  t('settings.sync.devices.unknown')

function details(device: Device): string {
  const ago = timeAgo(device.lastSyncAt, now.value, locale.value)
  const lastSync = ago
    ? t('settings.sync.devices.lastSync', { ago })
    : t('settings.sync.devices.lastSyncRecent')
  return [
    platform(device) === label(device) ? '' : platform(device),
    device.current && config.syncEnabled ? '' : lastSync,
    device.waiting ? t('settings.sync.devices.waiting') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

const dates = (device: Device) => {
  const format = (at: number) =>
    new Date(at).toLocaleString(clockLocale.value, { dateStyle: 'medium', timeStyle: 'short' })
  return t('settings.sync.devices.dates', {
    added: format(device.addedAt),
    last: format(device.lastSyncAt),
  })
}

async function rename(device: Device, event: Event) {
  const input = event.target as HTMLInputElement
  const name = input.value.trim()
  try {
    if (name !== label(device)) await store.rename(device.id, name)
  } catch (e) {
    console.error('Failed to rename device', e)
  }
  // Shows what is stored now, also if the name was cleared or not saved
  const stored = store.devices.find((d) => d.id === device.id)
  if (stored) input.value = label(stored)
}

async function remove(device: Device) {
  const confirmed = await dialog.open({
    type: 'confirm',
    title: t('settings.sync.devices.removeTitle'),
    message: t('settings.sync.devices.removeConfirm', { name: label(device) }),
    confirmText: t('settings.sync.devices.remove'),
    cancelText: t('common.cancel'),
  })
  if (!confirmed) return
  try {
    await store.remove(device.id)
  } catch (e) {
    console.error('Failed to remove device', e)
  }
}
</script>

<template>
  <section
    v-if="config.syncEnabled || store.devices.length"
    class="space-y-2 pt-6 border-t border-gray-100 dark:border-gray-800"
    data-test="sync-devices"
  >
    <h3 class="text-base font-medium text-gray-900 dark:text-gray-100">
      {{ $t('settings.sync.devices.title') }}
    </h3>
    <p class="text-sm text-gray-500 dark:text-gray-400">
      {{ $t('settings.sync.devices.hint') }}
    </p>
    <ul class="space-y-2">
      <li
        v-for="device in store.devices"
        :key="device.id"
        class="flex items-center gap-2 p-2 min-h-15 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800"
        data-test="sync-device"
      >
        <component
          :is="isPhone(device) ? DevicePhoneMobileIcon : ComputerDesktopIcon"
          class="w-5 h-5 shrink-0 text-amber-600"
        />
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <input
              :value="label(device)"
              :disabled="!device.info"
              :aria-label="$t('settings.sync.devices.name')"
              class="flex-1 min-w-0 bg-transparent text-sm font-medium text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500 rounded px-1 py-1"
              data-test="sync-device-name"
              @change="rename(device, $event)"
              @keyup.enter="($event.target as HTMLInputElement).blur()"
            />
            <span
              v-if="device.current"
              class="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
            >
              {{ $t('settings.sync.devices.current') }}
            </span>
          </div>
          <div class="text-xs text-gray-500 dark:text-gray-400 px-1" :title="dates(device)">
            {{ details(device) }}
          </div>
        </div>
        <!-- While this device syncs, it would be back in the list at once -->
        <button
          v-if="!device.current || !config.syncEnabled"
          type="button"
          class="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
          :title="$t('settings.sync.devices.removeTitle')"
          :aria-label="$t('settings.sync.devices.removeTitle')"
          data-test="sync-device-remove"
          @click="remove(device)"
        >
          <TrashIcon class="w-5 h-5" />
        </button>
      </li>
    </ul>
  </section>
</template>
