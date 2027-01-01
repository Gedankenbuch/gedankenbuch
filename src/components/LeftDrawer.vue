<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { productUrl } from '@/data/site'
import { computed, watch } from 'vue'
import { useRouter, RouterLink } from 'vue-router'
import EntryCalendar from './EntryCalendar.vue'
import EntryLocationMap from './EntryLocationMap.vue'
import AppLogo from './AppLogo.vue'
import LockedVisibleNotice from './LockedVisibleNotice.vue'
import SafetyShield from './SafetyShield.vue'
import TrialHint from './TrialHint.vue'
import { useDark, useToggle } from '@vueuse/core'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useConfigStore } from '@/stores/config'
import {
  PlusIcon,
  QueueListIcon,
  Cog8ToothIcon,
  SunIcon,
  MoonIcon,
  LockClosedIcon,
  PhotoIcon,
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowPathIcon,
  PauseIcon,
  NoSymbolIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  MapIcon,
  MagnifyingGlassIcon,
  ChartBarIcon,
  RectangleStackIcon,
  TableCellsIcon,
  ListBulletIcon,
  SparklesIcon,
} from '@heroicons/vue/24/outline'
import AppVersion from './AppVersion.vue'
import UpdateNotice from './UpdateNotice.vue'
import { useAddEntry } from '@/composables/useAddEntry'
import { useNewFromImmich } from '@/composables/useNewFromImmich'
import ImmichIcon from './ImmichIcon.vue'
import { useLockDiary } from '@/composables/useLockDiary'
import { useShowNewest } from '@/composables/useShowNewest'
import { SHORTCUT_KEYS, withKeys } from '@/utils/shortcuts'

const { locale } = useI18n()

const props = defineProps<{ collapsed: boolean; distractionFree: boolean }>()
const emit = defineEmits<{
  (e: 'update:collapsed', value: boolean): void
  (e: 'toggleDistractionFree'): void
}>()

const isDark = useDark()
const toggleDark = useToggle(isDark)

// switch manifest theme-color meta tag on dark mode change
watch(isDark, (dark) => {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#222222' : '#f8f8f8'); 
})

const router = useRouter()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const configStore = useConfigStore()
const activeEntry = computed(() => entriesStore.activeEntry)
// The map must not show where a hidden entry was written
const activeLocation = computed(() =>
  activeEntry.value?.restricted && !lockStore.entriesUnlocked
    ? undefined
    : activeEntry.value?.location,
)

const addEntry = useAddEntry()
const { open: openNewFromImmich } = useNewFromImmich()

const showNewest = useShowNewest()

function toggleMap() {
  if (router.currentRoute.value.name === 'map') {
    router.push({ name: 'timeline' })
    return
  }
  router.push({ name: 'map' })
}

const lockDiary = useLockDiary()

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

function toggleCollapse() {
  emit('update:collapsed', !props.collapsed)
}

function toggleDistractionFree() {
  emit('toggleDistractionFree')
}
</script>

<template>
  <aside
    class="fixed top-0 left-0 h-screen flex flex-col bg-gray-200 dark:bg-gray-800 transition-all duration-300 z-10"
    :class="props.collapsed ? 'w-14' : 'w-80'"
  >
    <button
      class="absolute top-7 -right-3 bg-gray-200 dark:bg-gray-800 rounded-full p-1"
      @click="toggleCollapse"
      :aria-label="$t('common.toggleDrawer')"
      :title="withKeys($t('common.toggleDrawer'), SHORTCUT_KEYS.sidebar)"
    >
      <ChevronLeftIcon v-if="!props.collapsed" class="w-4 h-4" />
      <ChevronRightIcon v-else class="w-4 h-4" />
    </button>

    <div class="px-3 py-4 flex flex-col gap-2" :class="props.collapsed ? 'items-center' : 'items-start'">
      <div class="flex items-center w-full" :class="props.collapsed && 'flex-col'">
        <!-- In a tab of its own, so that the diary stays as it is -->
        <a
          :href="productUrl(locale)"
          target="_blank"
          rel="noopener"
          data-test="about"
          class="flex items-center overflow-hidden"
          :class="props.collapsed ? 'justify-center' : 'justify-start'"
        >
          <div class="flex items-center gap-2 pt-2">
               <AppLogo class="size-12 -mt-2 text-black dark:text-white" />
               <span v-if="!props.collapsed" class="text-3xl text-gray-900 dark:text-white brand-text brand-name -mt-3">
                 {{ $t('common.diaryName') || 'Gedankenbuch' }}
              </span>
          </div>
        </a>
        <TrialHint :look="props.collapsed ? 'icon' : 'text'" :class="!props.collapsed && 'ml-auto mr-3'" />
      </div>

      <div class="flex w-full" :class="props.collapsed ? 'flex-col items-center gap-2' : 'items-center gap-1'">
        <button
          @click="addEntry()"
          :aria-label="$t('common.addEntry')"
          :title="withKeys($t('common.addEntry'), SHORTCUT_KEYS.newEntry)"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
              <PlusIcon class="w-6 h-6 p-1 scale-250" />

          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('common.addEntry') || 'Add Entry' }}</span
          >
        </button>
        <button
          v-if="configStore.immichAuth"
          class="shrink-0 rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700"
          :aria-label="$t('immich.newEntry')"
          :title="$t('immich.newEntry')"
          data-test="new-from-immich"
          @click="openNewFromImmich"
        >
          <ImmichIcon />
        </button>
      </div>

      <button
        @click="showNewest"
        :aria-label="$t('nav.timeline')"
        :title="$t('calendar.newestEntry')"
        data-test="nav-timeline"
        class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
        :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
      >
        <QueueListIcon class="w-6 h-6 flex-shrink-0" />
        <span
          v-if="!props.collapsed"
          class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
          >{{ $t('nav.timeline') }}</span
        >
      </button>

      <button
        @click="openSearch"
        :aria-label="$t('common.searchFilter')"
        :title="withKeys($t('common.searchFilter'), SHORTCUT_KEYS.search)"
        class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group relative"
        :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
      >
        <div class="relative">
            <MagnifyingGlassIcon class="w-6 h-6 flex-shrink-0" />
            <div v-if="entriesStore.isFiltered" class="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-gray-200 dark:border-gray-800"></div>
        </div>
        <span
          v-if="!props.collapsed"
          class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
          >{{ $t('common.searchFilter') }}</span
        >
        <div v-if="!props.collapsed && entriesStore.isFiltered" class="ml-auto w-2 h-2 bg-blue-500 rounded-full mr-2"></div>
      </button>
    </div>

    <div v-if="props.collapsed" class="flex flex-col items-center gap-2 p-2">
      <button
        @click="toggleMap"
        :aria-label="$t('common.openMapView')"
        class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
      >
        <MapIcon class="w-6 h-6" />
      </button>
    </div>
    <div v-else class="flex-1 flex flex-col overflow-hidden">

      <EntryCalendar show-controls />
      <div class="mt-2 flex-1 flex flex-col px-3 overflow-hidden">
        <button
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group gap-2 mb-2"
          @click="toggleMap"
          :aria-label="$t('common.openMapView')"
        >
          <MapIcon class="w-6 h-6 flex-shrink-0" />
          <span class="transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300">{{ $t('common.location') }}</span>
        </button>
        <div class="flex-1">
          <EntryLocationMap
            :location="activeLocation"
            class="border-1 rounded-xl border-slate-300 dark:border-slate-700 w-full h-full"
            v-if="activeLocation"
          />
          <div class="h-full flex items-center justify-center" v-else>
            <p>{{ $t('common.noLocationAvailable') }}</p>
          </div>
        </div>
      </div>
    </div>

    <div
      class="mt-auto px-3 py-4 flex flex-col"
      :class="props.collapsed ? 'items-center gap-2' : 'items-start'"
    >
      <!-- Side by side, to leave the height to the map above -->
      <div class="w-full gap-2" :class="props.collapsed ? 'flex flex-col' : 'grid grid-cols-2'">
        <RouterLink
          to="/life"
          :aria-label="$t('nav.life')"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
          <RectangleStackIcon class="w-6 h-6 flex-shrink-0" />
          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('nav.life') }}</span
          >
        </RouterLink>
        <RouterLink
          to="/gallery"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
          <PhotoIcon class="w-6 h-6 flex-shrink-0" />
          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('nav.gallery') }}</span
          >
        </RouterLink>
        <RouterLink
          to="/collections"
          :aria-label="$t('nav.collections')"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
          <BookmarkIcon class="w-6 h-6 flex-shrink-0" />
          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('nav.collections') }}</span
          >
        </RouterLink>
        <RouterLink
          to="/stats"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
          <ChartBarIcon class="w-6 h-6 flex-shrink-0" />
          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('nav.stats') }}</span
          >
        </RouterLink>
      </div>
      <UpdateNotice :look="props.collapsed ? 'icon' : 'row'" />
      <div class="w-full gap-2" :class="props.collapsed ? 'flex flex-col' : 'grid grid-cols-2'">
        <RouterLink
          to="/settings"
          class="flex items-center w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700 group"
          :class="props.collapsed ? 'justify-center' : 'justify-start gap-2'"
        >
          <Cog8ToothIcon class="w-6 h-6 flex-shrink-0" />
          <span
            v-if="!props.collapsed"
            class="whitespace-nowrap transition-colors group-hover:text-gray-700 dark:group-hover:text-gray-300"
            >{{ $t('nav.settings') }}</span
          >
        </RouterLink>
        <SafetyShield
          :label="!props.collapsed"
          class="w-full overflow-hidden rounded p-2 hover:bg-gray-300 dark:hover:bg-gray-700"
          :class="props.collapsed ? 'justify-center' : 'justify-start'"
        />
      </div>
      <div v-if="props.collapsed" class="flex flex-col gap-2 items-center w-full">
        <button
          @click="toggleSync"
          :disabled="!configStore.remoteUrl"
          :title="configStore.remoteUrl ? $t('common.toggleSync') : $t('common.setSyncUrlFirst')"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :class="!configStore.remoteUrl && 'opacity-50 cursor-not-allowed'"
          :aria-label="$t('common.toggleSync')"
        >
          <ArrowPathIcon
            v-if="['active', 'connecting'].includes(configStore.syncStatus)"
            class="w-6 h-6 flex-shrink-0 animate-spin"
          />
          <PauseIcon
            v-else-if="['paused', 'connected'].includes(configStore.syncStatus)"
            class="w-6 h-6 flex-shrink-0 text-green-500"
          />
          <NoSymbolIcon v-else class="w-6 h-6 flex-shrink-0" :class="configStore.syncStatus === 'offline' ? 'text-amber-500' : 'text-gray-400'" />
        </button>
        <button
          @click="toggleDistractionFree"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :title="withKeys($t('common.toggleFocusMode'), SHORTCUT_KEYS.focusMode)"
          :aria-label="$t('common.toggleFocusMode')"
        >
          <ArrowsPointingInIcon v-if="props.distractionFree" class="w-6 h-6 flex-shrink-0" />
          <ArrowsPointingOutIcon v-else class="w-6 h-6 flex-shrink-0" />
        </button>

        <button
          @click="lockStore.setShowOnThisDay(true)"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :aria-label="$t('common.onThisDay')"
          :title="$t('common.onThisDay')"
        >
          <SparklesIcon class="w-6 h-6 flex-shrink-0" />
        </button>
        <button
          @click="toggleDark()"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :aria-label="$t('common.toggleTheme')"
        >
          <MoonIcon v-if="!isDark" class="w-6 h-6 flex-shrink-0" />
          <SunIcon v-else class="w-6 h-6 flex-shrink-0" />
        </button>
        <button
          @click="configStore.toggleTimelineViewMode()"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :aria-label="$t('common.toggleView')"
          :title="configStore.timelineViewMode === 'list' ? $t('common.switchToGridView') : $t('common.switchToListView')"
        >
          <TableCellsIcon v-if="configStore.timelineViewMode === 'list'" class="w-6 h-6 flex-shrink-0" />
          <ListBulletIcon v-else class="w-6 h-6 flex-shrink-0" />
        </button>
        <LockedVisibleNotice v-if="lockStore.entriesUnlocked" icon-only />
        <button
          @click="lockDiary"
          :title="withKeys($t('common.lockDiary'), SHORTCUT_KEYS.lock)"
          class="p-2 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
          :aria-label="$t('common.lockDiary')"
        >
          <LockClosedIcon class="w-6 h-6 flex-shrink-0" />
        </button>
      </div>
      <div v-else class="w-full flex flex-col gap-2 mt-2">
        <!-- Quick Settings Toolbar -->
        <div class="flex items-center justify-between bg-gray-100 dark:bg-gray-800 rounded-lg p-1 border border-gray-200 dark:border-gray-700">
          <!-- Sync -->
          <button
            @click="toggleSync"
            :disabled="!configStore.remoteUrl"
            :title="configStore.remoteUrl ? $t('common.toggleSync') : $t('common.setSyncUrlFirst')"
            class="p-2 rounded hover:bg-white dark:hover:bg-gray-600 transition-colors relative"
            :class="!configStore.remoteUrl && 'opacity-50 cursor-not-allowed'"
            :aria-label="$t('common.toggleSync')"
          >
            <ArrowPathIcon
              v-if="['active', 'connecting'].includes(configStore.syncStatus)"
              class="w-5 h-5 animate-spin"
            />
            <PauseIcon
              v-else-if="['paused', 'connected'].includes(configStore.syncStatus)"
              class="w-5 h-5 text-green-500"
            />
            <NoSymbolIcon v-else class="w-5 h-5" :class="configStore.syncStatus === 'offline' ? 'text-amber-500' : 'text-gray-400'" />
          </button>

          <!-- Theme -->
          <button
            @click="toggleDark()"
            class="p-2 rounded hover:bg-white dark:hover:bg-gray-600 transition-colors"
            :title="$t('common.toggleTheme')"
            :aria-label="$t('common.toggleTheme')"
          >
            <MoonIcon v-if="!isDark" class="w-5 h-5" />
            <SunIcon v-else class="w-5 h-5" />
          </button>

          <!-- View Mode -->
          <button
            @click="configStore.toggleTimelineViewMode()"
            class="p-2 rounded hover:bg-white dark:hover:bg-gray-600 transition-colors"
            :aria-label="$t('common.toggleView')"
            :title="configStore.timelineViewMode === 'list' ? $t('common.switchToGridView') : $t('common.switchToListView')"
          >
            <TableCellsIcon v-if="configStore.timelineViewMode === 'list'" class="w-5 h-5" />
            <ListBulletIcon v-else class="w-5 h-5" />
          </button>

          <!-- Focus Mode -->
          <button
            @click="toggleDistractionFree"
            class="p-2 rounded hover:bg-white dark:hover:bg-gray-600 transition-colors"
            :title="withKeys($t('common.toggleFocusMode'), SHORTCUT_KEYS.focusMode)"
            :aria-label="$t('common.toggleFocusMode')"
          >
            <ArrowsPointingInIcon v-if="props.distractionFree" class="w-5 h-5" />
            <ArrowsPointingOutIcon v-else class="w-5 h-5" />
          </button>

          <!-- On This Day -->
          <button
            @click="lockStore.setShowOnThisDay(true)"
            class="p-2 rounded hover:bg-white dark:hover:bg-gray-600 transition-colors"
            :title="$t('common.onThisDay')"
            :aria-label="$t('common.onThisDay')"
          >
            <SparklesIcon class="w-5 h-5" />
          </button>
        </div>

        <LockedVisibleNotice v-if="lockStore.entriesUnlocked" class="w-full mt-2" />

        <!-- Lock Button (Separate) -->
        <button
          @click="lockDiary"
          :title="withKeys($t('common.lockDiary'), SHORTCUT_KEYS.lock)"
          class="flex items-center justify-center p-3 rounded-lg bg-red-100 hover:bg-red-200 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 font-medium transition-colors gap-2 mt-2 w-full"
          :aria-label="$t('common.lockDiary')"
        >
          <LockClosedIcon class="w-5 h-5" />
          <span>{{ $t('common.lockDiary') }}</span>
        </button>
      </div>
      <AppVersion :narrow="props.collapsed" :class="props.collapsed && '-mt-2'" />
    </div>
  </aside>
</template>

<style scoped></style>
