<!-- The list of pages and the chosen one: side by side if there is room, else one after the other -->
<template>
  <div class="@container p-4 pb-24 md:pb-4">
    <div class="@3xl:grid @3xl:grid-cols-[16rem_minmax(0,36rem)] @3xl:gap-x-10">
      <div
        :class="page && 'hidden @3xl:block'"
        class="max-w-xl mx-auto @3xl:mx-0 @3xl:sticky @3xl:top-4 @3xl:self-start @3xl:max-h-[calc(100dvh-2rem)] @3xl:overflow-y-auto"
      >
        <header class="mb-4 pt-2">
          <h1 class="text-3xl font-bold font-serif tracking-tight text-gray-900 dark:text-gray-100">
            {{ $t('settings.title') }}
          </h1>
          <RouterLink
            :to="{ name: 'timeline' }"
            class="inline-flex items-center gap-2 min-h-11 text-sm text-gray-600 dark:text-gray-400"
            data-test="back-to-diary"
          >
            <ArrowLeftIcon />
            {{ $t('settings.backToDiary') }}
          </RouterLink>
        </header>
        <SettingsList :current="page" />
      </div>

      <section
        :class="!page && 'hidden @3xl:block'"
        class="max-w-xl mx-auto @3xl:mx-0 w-full"
        aria-labelledby="settings-page-title"
      >
        <button
          type="button"
          class="@3xl:hidden inline-flex items-center gap-2 min-h-11 text-sm text-gray-600 dark:text-gray-400"
          data-test="back-to-settings"
          @click="backToList"
        >
          <ArrowLeftIcon />
          {{ $t('settings.title') }}
        </button>
        <h2
          id="settings-page-title"
          class="mb-6 @3xl:pt-3 text-2xl font-medium font-serif text-gray-900 dark:text-gray-100"
        >
          {{ $t(shown === 'safety' ? 'safety.title' : `settings.pages.${shown}`) }}
        </h2>
        <component :is="PAGES[shown]" :key="shown" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { onBeforeRouteUpdate, RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeftIcon } from '@heroicons/vue/24/outline'
import BackupSettings from '@/components/BackupSettings.vue'
import BookExportSettings from '@/components/BookExportSettings.vue'
import ImmichSettings from '@/components/ImmichSettings.vue'
import ImportSettings from '@/components/ImportSettings.vue'
import PermissionList from '@/components/PermissionList.vue'
import SafetyCheck from '@/components/SafetyCheck.vue'
import AboutSettings from '@/components/settings/AboutSettings.vue'
import LanguageSettings from '@/components/settings/LanguageSettings.vue'
import LockSettings from '@/components/settings/LockSettings.vue'
import LookSettings from '@/components/settings/LookSettings.vue'
import PlacesSettings from '@/components/settings/PlacesSettings.vue'
import SettingsList from '@/components/settings/SettingsList.vue'
import StorageSettings from '@/components/settings/StorageSettings.vue'
import SyncSettings from '@/components/settings/SyncSettings.vue'
import WritingSettings from '@/components/settings/WritingSettings.vue'
import { isSettingsPage, settingsRedirect, type SettingsPage } from '@/data/settingsPages'

const PAGES: Record<SettingsPage, Component> = {
  safety: SafetyCheck,
  lock: LockSettings,
  sync: SyncSettings,
  backup: BackupSettings,
  look: LookSettings,
  writing: WritingSettings,
  places: PlacesSettings,
  language: LanguageSettings,
  integrations: ImmichSettings,
  // With the charts, which are large
  statistics: defineAsyncComponent(() => import('./StatsView.vue')),
  export: BookExportSettings,
  import: ImportSettings,
  storage: StorageSettings,
  permissions: PermissionList,
  about: AboutSettings,
}

const route = useRoute()
const router = useRouter()

const page = computed(() => (isSettingsPage(route.params.page) ? route.params.page : undefined))
// Beside the list, something is always open
const shown = computed(() => page.value ?? 'safety')

// The route's own guard runs only when coming from elsewhere
onBeforeRouteUpdate((to) => settingsRedirect(to))

/** Back over the list if it was there before, so that the browser's Back doesn't lead here again. */
function backToList() {
  const list = router.resolve({ name: 'settings', params: { page: '' } })
  if (window.history.state?.back === list.fullPath) router.back()
  else router.replace(list)
}
</script>
