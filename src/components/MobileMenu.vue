<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { useDark, useToggle } from '@vueuse/core'
import {
  Cog8ToothIcon,
  ListBulletIcon,
  MoonIcon,
  SunIcon,
  TableCellsIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { productUrl } from '@/data/site'
import AppLogo from './AppLogo.vue'
import AppVersion from './AppVersion.vue'
import ImmichIcon from './ImmichIcon.vue'
import StatusIcons from './StatusIcons.vue'
import TrialHint from './TrialHint.vue'
import TroubleNotice from './TroubleNotice.vue'
import UpdateNotice from './UpdateNotice.vue'
import { useConfigStore } from '@/stores/config'
import { useNewFromImmich } from '@/composables/useNewFromImmich'
import { places } from '@/composables/usePlaces'
import { overlayStack } from '@/utils/overlayStack'

const emit = defineEmits<{ (e: 'close'): void }>()
const { locale } = useI18n()
const router = useRouter()
const isDark = useDark()
const toggleDark = useToggle(isDark)
const configStore = useConfigStore()
const { open: openNewFromImmich } = useNewFromImmich()

// The bar below has the collections already
const menuPlaces = places.filter((place) => place.id !== 'collections')

function close() {
  emit('close')
}

function newFromImmich() {
  close()
  void openNewFromImmich()
}

function toggleView() {
  void configStore.toggleTimelineViewMode()
  // Where the change shows
  router.push({ name: 'timeline' })
  close()
}

let startY = 0

function onTouchStart(e: TouchEvent) {
  startY = e.touches[0].clientY
}

function onTouchEnd(e: TouchEvent) {
  if (e.changedTouches[0].clientY - startY > 50) close()
}

const overlayId = 'mobile-menu'
onMounted(() => overlayStack.register(overlayId, close))
onBeforeUnmount(() => overlayStack.unregister(overlayId))
</script>

<!-- What the bar at the bottom has no room for. The bar stays in reach below it. -->
<template>
  <div class="above-bottom-bar flex items-end" @click.self="close">
    <div
      class="w-full max-h-full overflow-y-auto flex flex-col gap-3 px-4 pt-2 pb-5 rounded-t-2xl shadow-lg bg-gray-100 dark:bg-gray-800"
      role="dialog"
      :aria-label="$t('nav.menu')"
      @touchstart="onTouchStart"
      @touchend="onTouchEnd"
    >
      <div class="flex items-center justify-between">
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
          <span class="brand-name">{{ $t('common.diaryName') }}</span>
        </a>
        <div class="flex items-center">
          <StatusIcons @click="close" />
          <button type="button" class="tap-target -mr-2" :aria-label="$t('common.close')" @click="close">
            <XMarkIcon />
          </button>
        </div>
      </div>

      <TroubleNotice @click="close" />
      <UpdateNotice />
      <TrialHint look="row" @click="close" />

      <button
        v-if="configStore.immichAuth"
        type="button"
        class="large-icon flex items-center justify-center gap-2.5 min-h-12 rounded-xl font-semibold bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900"
        data-test="menu-new-from-immich"
        @click="newFromImmich"
      >
        <ImmichIcon class="no-global-icon-hover" />
        {{ $t('immich.newEntry') }}
      </button>

      <div class="grid grid-cols-4 gap-2">
        <RouterLink
          v-for="place in menuPlaces"
          :key="place.id"
          :to="place.to"
          class="large-icon tile h-19 bg-white dark:bg-gray-700/50 text-sm"
          :data-test="`menu-${place.id}`"
          @click="close"
        >
          <component :is="place.icon" />
          {{ $t(place.label) }}
        </RouterLink>
      </div>

      <div class="grid grid-cols-3 pt-1 border-t border-gray-300 dark:border-gray-700 text-xs">
        <button type="button" class="tile h-14" data-test="menu-theme" @click="toggleDark()">
          <component :is="isDark ? SunIcon : MoonIcon" />
          {{ isDark ? $t('common.light') : $t('common.dark') }}
        </button>
        <button type="button" class="tile h-14" data-test="menu-view" @click="toggleView">
          <component :is="configStore.timelineViewMode === 'list' ? TableCellsIcon : ListBulletIcon" />
          {{ configStore.timelineViewMode === 'list' ? $t('view.grid') : $t('view.list') }}
        </button>
        <RouterLink
          :to="{ name: 'settings' }"
          class="tile h-14"
          data-test="menu-settings"
          @click="close"
        >
          <Cog8ToothIcon />
          {{ $t('nav.settings') }}
        </RouterLink>
      </div>

      <AppVersion class="self-start" />
    </div>
  </div>
</template>

<style scoped>
@reference "../assets/main.css";

.tile {
  @apply flex flex-col items-center justify-center gap-1 rounded-xl;
}
/* main.css gives icons their size, so no utility class */
.tile :deep([data-slot='icon']) {
  width: 1.25rem;
  height: 1.25rem;
}
.large-icon :deep([data-slot='icon']) {
  width: 1.5rem;
  height: 1.5rem;
}
</style>
