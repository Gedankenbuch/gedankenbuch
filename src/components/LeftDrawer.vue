<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Cog8ToothIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PlusIcon,
  QueueListIcon,
} from '@heroicons/vue/24/outline'
import { productUrl } from '@/data/site'
import AppLogo from './AppLogo.vue'
import AppVersion from './AppVersion.vue'
import EntryCalendar from './EntryCalendar.vue'
import EntryLocationMap from './EntryLocationMap.vue'
import ImmichIcon from './ImmichIcon.vue'
import LockedVisibleNotice from './LockedVisibleNotice.vue'
import StatusIcons from './StatusIcons.vue'
import TrialHint from './TrialHint.vue'
import TroubleNotice from './TroubleNotice.vue'
import UpdateNotice from './UpdateNotice.vue'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useConfigStore } from '@/stores/config'
import { useAddEntry } from '@/composables/useAddEntry'
import { useLockDiary } from '@/composables/useLockDiary'
import { useNewFromImmich } from '@/composables/useNewFromImmich'
import { places, useCurrentPlace } from '@/composables/usePlaces'
import { useSearchPanel } from '@/composables/useSearchPanel'
import { useShowNewest } from '@/composables/useShowNewest'
import { locationLabel } from '@/utils/locationLabel'
import { SHORTCUT_KEYS, withKeys } from '@/utils/shortcuts'

/** Whether calendar and map are folded away. The bar with the pages always stays. */
const collapsed = defineModel<boolean>('collapsed', { required: true })

const { locale } = useI18n()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const configStore = useConfigStore()

// The map must not show where a hidden entry was written
const activeLocation = computed(() => {
  const entry = entriesStore.activeEntry
  return entry?.restricted && !lockStore.entriesUnlocked ? undefined : entry?.location
})

const addEntry = useAddEntry()
const { open: openNewFromImmich } = useNewFromImmich()
const showNewest = useShowNewest()
const lockDiary = useLockDiary()
const { toggleSearch, isFiltered } = useSearchPanel()
const current = useCurrentPlace()
</script>

<template>
  <aside class="fixed top-0 left-0 h-screen z-10 flex" data-test="sidebar">
    <div class="bar" data-test="sidebar-bar">
      <!-- In a tab of its own, so that the diary stays as it is -->
      <a
        :href="productUrl(locale)"
        target="_blank"
        rel="noopener"
        class="shrink-0"
        :aria-label="$t('common.diaryName')"
        data-test="about"
      >
        <AppLogo class="size-11 text-black dark:text-white" />
      </a>

      <!-- Both ways to start an entry, as one button -->
      <div
        class="new shrink-0 w-full overflow-hidden rounded-xl bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900"
      >
        <button
          type="button"
          class="item font-semibold hover:bg-black dark:hover:bg-white"
          :aria-label="$t('common.addEntry')"
          :title="withKeys($t('common.addEntry'), SHORTCUT_KEYS.newEntry)"
          data-test="new-entry"
          @click="addEntry()"
        >
          <PlusIcon class="no-global-icon-hover" />
          {{ $t('common.newEntry') }}
        </button>
        <button
          v-if="configStore.immichAuth"
          type="button"
          class="item border-t border-white/20 dark:border-black/15 hover:bg-black dark:hover:bg-white"
          :aria-label="$t('immich.newEntry')"
          :title="$t('immich.newEntry')"
          data-test="new-from-immich"
          @click="openNewFromImmich"
        >
          <ImmichIcon class="no-global-icon-hover" />
          Immich
        </button>
      </div>

      <nav class="w-full flex flex-col" :aria-label="$t('nav.menu')">
        <button
          type="button"
          class="item"
          :title="withKeys($t('common.searchFilter'), SHORTCUT_KEYS.search)"
          data-test="nav-search"
          @click="toggleSearch"
        >
          <span class="relative">
            <MagnifyingGlassIcon />
            <span
              v-if="isFiltered"
              class="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-gray-200 dark:border-gray-800"
              data-test="search-filtered"
            ></span>
          </span>
          {{ $t('nav.search') }}
        </button>
        <button
          type="button"
          class="item"
          :class="{ current: current === 'timeline' }"
          :aria-current="current === 'timeline' ? 'page' : undefined"
          data-test="nav-timeline"
          @click="showNewest"
        >
          <QueueListIcon />
          {{ $t('nav.timeline') }}
        </button>
        <RouterLink
          v-for="place in places"
          :key="place.id"
          :to="place.to"
          class="item"
          :class="{ current: current === place.id }"
          :aria-current="current === place.id ? 'page' : undefined"
          :data-test="`nav-${place.id}`"
        >
          <component :is="place.icon" />
          {{ $t(place.label) }}
        </RouterLink>
      </nav>

      <div class="mt-auto w-full flex flex-col items-center">
        <TrialHint v-if="collapsed" look="icon" />
        <UpdateNotice look="icon" />
        <LockedVisibleNotice v-if="collapsed && lockStore.entriesUnlocked" icon-only class="my-1" />
        <RouterLink
          to="/settings"
          class="item"
          :class="{ current: current === 'settings' }"
          :aria-current="current === 'settings' ? 'page' : undefined"
          data-test="nav-settings"
        >
          <Cog8ToothIcon />
          {{ $t('nav.settings') }}
        </RouterLink>
        <button
          type="button"
          class="item"
          :aria-label="$t('common.lockDiary')"
          :title="withKeys($t('common.lockDiary'), SHORTCUT_KEYS.lock)"
          data-test="nav-lock"
          @click="lockDiary"
        >
          <LockClosedIcon />
          {{ $t('common.lock') }}
        </button>
        <TroubleNotice stacked class="w-full my-1" />
        <StatusIcons class="mt-1" />
        <AppVersion />
      </div>
    </div>

    <div v-if="!collapsed" class="panel" data-test="sidebar-panel">
      <div class="flex items-center justify-between h-9 pl-1 pr-4 shrink-0">
        <span class="brand-text brand-name text-2xl leading-none text-gray-900 dark:text-white">
          {{ $t('common.diaryName') }}
        </span>
        <TrialHint />
      </div>
      <EntryCalendar show-controls compact class="shrink-0" />
      <template v-if="activeLocation">
        <div class="flex items-center gap-1.5 px-1 text-sm shrink-0">
          <MapPinIcon class="shrink-0" />
          <span class="truncate" data-test="entry-place">{{
            locationLabel(activeLocation) || $t('common.location')
          }}</span>
        </div>
        <EntryLocationMap
          :location="activeLocation"
          class="flex-1 min-h-0 !h-auto !rounded-xl border border-slate-300 dark:border-slate-700"
        />
      </template>
      <p v-else class="flex-1 flex items-center justify-center text-sm text-gray-600 dark:text-gray-400">
        {{ $t('common.noLocationAvailable') }}
      </p>
      <LockedVisibleNotice v-if="lockStore.entriesUnlocked" class="w-full shrink-0" />
    </div>

    <button
      type="button"
      class="absolute top-4 -right-3 flex items-center justify-center w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-800"
      :aria-label="$t('common.toggleDrawer')"
      :aria-expanded="!collapsed"
      :title="withKeys($t('common.toggleDrawer'), SHORTCUT_KEYS.sidebar)"
      data-test="toggle-panel"
      @click="collapsed = !collapsed"
    >
      <component :is="collapsed ? ChevronRightIcon : ChevronLeftIcon" />
    </button>
  </aside>
</template>

<style scoped>
@reference "../assets/main.css";

/* The widths are also in App.vue, which makes room for them */
.bar {
  @apply w-22 h-full shrink-0 flex flex-col items-center gap-2 px-1.5 pt-2.5 pb-4 overflow-y-auto bg-gray-200 dark:bg-gray-800;
  scrollbar-width: none;
}

.panel {
  @apply w-64 h-full flex flex-col gap-2 px-2.5 py-2.5 bg-gray-100 dark:bg-gray-900;
}

.item {
  @apply flex flex-col items-center justify-center gap-0.5 w-full shrink-0 rounded-lg text-[11px] leading-tight text-center cursor-pointer;
  /* All of them fit into the window of a small laptop */
  height: clamp(2.25rem, 6vh, 3rem);
}
.item:hover {
  @apply bg-white/60 dark:bg-gray-700/60;
}
.item.current {
  @apply bg-white dark:bg-gray-700 font-semibold;
}

.new .item {
  @apply rounded-none;
}
.new .item:hover {
  @apply bg-black dark:bg-white;
}

/* main.css gives icons their size, so no utility class */
.item :deep([data-slot='icon']) {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
