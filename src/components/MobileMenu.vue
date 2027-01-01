<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { productUrl } from '@/data/site'
import { useRouter } from 'vue-router'
import { useDark, useToggle } from '@vueuse/core'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useNewFromImmich } from '@/composables/useNewFromImmich'
import ImmichIcon from './ImmichIcon.vue'
import { useLockDiary } from '@/composables/useLockDiary'
import AppLogo from './AppLogo.vue'
import SafetyShield from './SafetyShield.vue'
import TrialHint from './TrialHint.vue'

import {
  Cog8ToothIcon,
  XMarkIcon,
  SunIcon,
  MoonIcon,
  ArrowPathIcon,
  PauseIcon,
  NoSymbolIcon,
  ChartBarIcon,
  BookmarkIcon,
  MagnifyingGlassIcon,
  PhotoIcon,
  RectangleStackIcon,
  MapIcon,
  TableCellsIcon,
  ListBulletIcon,
  LockClosedIcon,
  SparklesIcon,
} from '@heroicons/vue/24/outline'
import AppVersion from './AppVersion.vue'
import UpdateNotice from './UpdateNotice.vue'

const emit = defineEmits<{ (e: 'close'): void }>()
const router = useRouter()
const isDark = useDark()
const toggleDark = useToggle(isDark)
const configStore = useConfigStore()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const lockDiary = useLockDiary()

const { open: openNewFromImmich } = useNewFromImmich()

function newFromImmich() {
  close()
  void openNewFromImmich()
}

let startY = 0

function openSettings() {
  router.push({ name: 'settings' })
  emit('close')
}

function close() {
  emit('close')
}

function onTouchStart(e: TouchEvent) {
  startY = e.touches[0].clientY
}

function onTouchEnd(e: TouchEvent) {
  const endY = e.changedTouches[0].clientY
  if (endY - startY > 50) {
    close()
  }
}

function openSearch() {
  // The search panel is part of the timeline page
  if (router.currentRoute.value.name !== 'timeline') {
    entriesStore.searchOpen = true
    router.push({ name: 'timeline' })
    return
  }
  entriesStore.toggleSearch()
}

async function toggleSync() {
  if (!configStore.remoteUrl) return
  if (!configStore.syncEnabled) {
    await configStore.enableSync()
    // The settings ask for what is missing
    if (configStore.syncNeeds) router.push('/settings?tab=sync')
  } else {
    configStore.disableSync()
  }
}

import { overlayStack } from '@/utils/overlayStack'
import { onMounted, onBeforeUnmount } from 'vue'

const { locale } = useI18n()

// ...

// Register with overlay stack
const overlayId = 'mobile-menu'

onMounted(() => {
    overlayStack.register(overlayId, close)
})

onBeforeUnmount(() => {
    overlayStack.unregister(overlayId)
})
</script>

<template>
  <div class="fixed inset-0 z-[150] flex items-end bg-black/50" @click.self="close">
    <!-- z-150 puts the menu above the bottom navigation (z-100), so its
         buttons can't be pressed while the menu is open -->
    <div
      class="w-full bg-gray-100 dark:bg-gray-800 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] rounded-t-lg shadow-lg flex flex-col gap-4 max-h-[80vh] overflow-y-auto"
      @touchstart="onTouchStart"
      @touchend="onTouchEnd"
    >
      <div class="flex justify-between items-center mb-2">
        <!-- In a tab of its own, so that the diary stays as it is -->
        <a
          :href="productUrl(locale)"
          target="_blank"
          rel="noopener"
          data-test="about"
          class="brand-text text-xl leading-none flex items-center gap-2"
          @click="close"
        >
          <AppLogo class="size-8 text-black dark:text-white" data-test="logo" />
          <span class="brand-name">{{ $t('common.diaryName') || 'Gedankenbuch' }}</span>
        </a>
        <div class="flex items-center gap-2">
          <SafetyShield
            label
            class="min-h-11 px-3 rounded-lg bg-white dark:bg-gray-700/50 text-sm"
            @click="close"
          />
          <button @click="close" :aria-label="$t('common.close')" class="tap-target -mr-2">
            <XMarkIcon class="w-6 h-6" />
          </button>
        </div>
      </div>

      <!-- Navigation Items -->
      <div class="flex flex-col gap-2">
        <UpdateNotice />
        <TrialHint look="row" @click="close" />
        <button
          v-if="configStore.immichAuth"
          @click="newFromImmich"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          data-test="menu-new-from-immich"
        >
          <ImmichIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('immich.newEntry') }}</span>
        </button>
        <button
          @click="
            () => {
              openSearch()
              close()
            }
          "
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          :aria-label="$t('common.searchFilter')"
        >
          <div class="relative">
            <MagnifyingGlassIcon class="w-6 h-6" />
            <div
              v-if="entriesStore.isFiltered"
              class="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-gray-100 dark:border-gray-800"
            ></div>
          </div>
          <span class="font-medium">{{ $t('common.searchFilter') }}</span>
        </button>

        <RouterLink
          to="/collections"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          @click="close"
        >
          <BookmarkIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('nav.collections') }}</span>
        </RouterLink>

        <RouterLink
          to="/life"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          data-test="menu-life"
          @click="close"
        >
          <RectangleStackIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('nav.life') }}</span>
        </RouterLink>

        <RouterLink
          to="/gallery"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          @click="close"
        >
          <PhotoIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('nav.gallery') }}</span>
        </RouterLink>

        <RouterLink
          to="/map"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          @click="close"
        >
          <MapIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('nav.map') }}</span>
        </RouterLink>

        <RouterLink
          to="/stats"
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          @click="close"
          :aria-label="$t('nav.stats')"
        >
          <ChartBarIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('nav.stats') }}</span>
        </RouterLink>

        <button
          @click="
            () => {
              lockStore.setShowOnThisDay(true)
              close()
            }
          "
          class="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
          :aria-label="$t('common.onThisDay')"
        >
          <SparklesIcon class="w-6 h-6" />
          <span class="font-medium">{{ $t('common.onThisDay') }}</span>
        </button>
      </div>

      <div class="h-px bg-gray-300 dark:bg-gray-700 my-1"></div>

      <!-- System Actions -->
      <div class="grid grid-cols-2 gap-2">
        <button
          @click="toggleSync"
          :disabled="!configStore.remoteUrl"
          :title="configStore.remoteUrl ? '' : $t('common.setSyncUrlFirst')"
          class="flex flex-col items-center justify-center gap-1 p-3 rounded-lg bg-white dark:bg-gray-700/50 hover:bg-white/80 dark:hover:bg-gray-700"
          :class="!configStore.remoteUrl && 'opacity-50 cursor-not-allowed'"
          :aria-label="$t('common.toggleSync')"
        >
          <ArrowPathIcon
            v-if="['active', 'connecting'].includes(configStore.syncStatus)"
            class="w-6 h-6 animate-spin"
          />
          <PauseIcon
            v-else-if="['paused', 'connected'].includes(configStore.syncStatus)"
            class="w-6 h-6 text-green-500"
          />
          <NoSymbolIcon
            v-else
            class="w-6 h-6"
            :class="configStore.syncStatus === 'offline' ? 'text-amber-500' : 'text-gray-400'"
          />
          <span class="text-xs">{{ $t('settings.sync.title') }}</span>
        </button>

        <button
          @click="toggleDark()"
          class="flex flex-col items-center justify-center gap-1 p-3 rounded-lg bg-white dark:bg-gray-700/50 hover:bg-white/80 dark:hover:bg-gray-700"
          :aria-label="$t('common.toggleTheme')"
        >
          <SunIcon v-if="isDark" class="w-6 h-6" />
          <MoonIcon v-else class="w-6 h-6" />
          <span class="text-xs">{{ isDark ? $t('common.light') : $t('common.dark') }}</span>
        </button>

        <button
          @click="
            () => {
              configStore.toggleTimelineViewMode()
              close()
            }
          "
          class="flex flex-col items-center justify-center gap-1 p-3 rounded-lg bg-white dark:bg-gray-700/50 hover:bg-white/80 dark:hover:bg-gray-700"
          :aria-label="$t('common.toggleView')"
        >
          <TableCellsIcon v-if="configStore.timelineViewMode === 'list'" class="w-6 h-6" />
          <ListBulletIcon v-else class="w-6 h-6" />
          <span class="text-xs">{{ $t('common.view') }}</span>
        </button>

        <button
          @click="openSettings"
          class="flex flex-col items-center justify-center gap-1 p-3 rounded-lg bg-white dark:bg-gray-700/50 hover:bg-white/80 dark:hover:bg-gray-700"
          :aria-label="$t('nav.settings')"
        >
          <Cog8ToothIcon class="w-6 h-6" />
          <span class="text-xs">{{ $t('nav.settings') }}</span>
        </button>
      </div>

       <button
          @click="
            () => {
              lockDiary()
              close()
            }
          "
          class="flex items-center justify-center gap-2 p-3 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 font-medium mt-2"
        >
          <LockClosedIcon class="w-5 h-5" />
          <span>{{ $t('common.lockDiary') }}</span>
        </button>

      <AppVersion class="self-start -mt-4" />
    </div>
  </div>
</template>

<style scoped>
.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}
.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.3s ease;
}
</style>
