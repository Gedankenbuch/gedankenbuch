<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { useEventListener, useWindowSize, useDark } from '@vueuse/core'
import LockScreen from './components/LockScreen.vue'
import LeftDrawer from './components/LeftDrawer.vue'
import LockedVisibleNotice from './components/LockedVisibleNotice.vue'
import BottomActionBar from './components/BottomActionBar.vue'
import BackupRunning from './components/BackupRunning.vue'
import NewestButton from './components/NewestButton.vue'
import ViewSwitches from './components/ViewSwitches.vue'
import DebugInfo from './components/DebugInfo.vue'
import AppDialog from './components/AppDialog.vue'
import RewardOverlay from './components/RewardOverlay.vue'
import EncryptionUnlockForm from './components/EncryptionUnlockForm.vue'
import EncryptionInfoMissing from './components/EncryptionInfoMissing.vue'
import HelpLinks from './components/HelpLinks.vue'
import EncryptionOffElsewhere from './components/EncryptionOffElsewhere.vue'
import ImmichPickerModal from './components/ImmichPickerModal.vue'
import PinSetupModal from './components/PinSetupModal.vue'
import WaitingToLock from './components/WaitingToLock.vue'
import ConfirmPinModal from './components/ConfirmPinModal.vue'
import AppSetup from './components/AppSetup.vue'
import FirstUseNotice from './components/FirstUseNotice.vue'
import ReleaseNotes from './components/ReleaseNotes.vue'
import ShortcutsDialog from './components/ShortcutsDialog.vue'
import { shortcutsOpen, useAppShortcuts } from './composables/useAppShortcuts'
import { pinSetupOpen, waitingToLock } from './composables/useLockDiary'
import { pinRequest } from './composables/useConfirmPin'
import { diaryOpen, showSetup } from './composables/useFirstUseNotice'
import { useTrial } from './composables/useTrial'
import { editingBars } from './composables/useEditingBar'
import { focusMode, useFocusModeToggle } from './composables/useFocusMode'
import { useLockStore } from './stores/lock'
import { useEntriesStore } from './stores/entries'
import { useConfigStore } from './stores/config'
import { useDraftsStore } from './stores/drafts'
import { useBackupStore } from './stores/backup'
import { useSafetyStore } from './stores/safety'
import { useDevicesStore } from './stores/devices'
import { newFromImmichDay, newFromImmichOpen, useNewFromImmich } from './composables/useNewFromImmich'
import { useProductLink } from './composables/useProductLink'
import { useSharedContent } from './composables/useSharedContent'
import { useReminders } from './composables/useReminders'
import { releaseNotes } from './release'
import { homeTimeZone } from './utils/entryTime'
import { migration } from '@/utils/migration'
import { activeRecording } from './utils/activeRecording'


const lockStore = useLockStore()
const entriesStore = useEntriesStore()
const backupStore = useBackupStore()
const configStore = useConfigStore()
const route = useRoute()
const openSharedContent = useSharedContent()
const openProductLink = useProductLink()
const { finish: finishNewFromImmich } = useNewFromImmich()
const { width } = useWindowSize()
watch(
  () => lockStore.locked,
  () => {
    newFromImmichOpen.value = false
    releaseNotes.value = null
  },
)
const isMobile = computed(() => width.value < 768)

const isDark = useDark()
// The color of the browser's bars around the app
watch(isDark, (dark) => {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#222222' : '#f8f8f8')
})
useReminders()
const { checkTrial } = useTrial()

const drawerCollapsed = ref(false)
const toggleFocusMode = useFocusModeToggle()

// Below this width, calendar and map would leave the text too little room
const PANEL_FROM = 1100
watch(
  () => width.value < PANEL_FROM,
  (narrow) => (drawerCollapsed.value = narrow),
  { immediate: true },
)

// The documentation and the legal pages: complete pages of their own, without the diary's menus
const isStandalone = computed(() => !!route.meta.standalone)
// Without anything from the diary, so a locked one needn't hide them
const isLocked = computed(() => lockStore.locked && !route.meta.showWhenLocked)

// Before the diary opens for the first time on this device, and during the setup
const showNotice = computed(
  () => !diaryOpen.value && !isStandalone.value && !route.meta.withoutNotice,
)

const showDrawer = computed(
  () => !lockStore.locked && !showNotice.value && !isStandalone.value && !isMobile.value && !focusMode.value,
)
// On a phone they are in the menu, and only the way out of focus mode is needed
const showViewSwitches = computed(
  () =>
    !lockStore.locked &&
    !showNotice.value &&
    !isStandalone.value &&
    (!isMobile.value || focusMode.value),
)
const showBottomBar = computed(
  () => !lockStore.locked && !showNotice.value && !isStandalone.value && isMobile.value && !focusMode.value,
)

// Encryption is on (maybe turned on from another device) but this device
// doesn't have the keys yet: ask for the passphrase or recovery key.
const showEncryptionUnlock = computed(
  () =>
    lockStore.encryptionEnabled &&
    !lockStore.keyring &&
    !lockStore.locked &&
    !isStandalone.value &&
    route.name !== 'settings',
)

// The sidebar has the notice itself. On a phone it floats above the navigation,
// also above the bar for selected entries that takes its place.
const showLockedNotice = computed(
  () =>
    lockStore.entriesUnlocked &&
    !lockStore.locked &&
    !showNotice.value &&
    !isStandalone.value &&
    !showDrawer.value,
)

const isFullWidthPage = computed(
  () => lockStore.locked || showNotice.value || isStandalone.value,
)
// The settings show their list and a page side by side
const isSettings = computed(() => !isFullWidthPage.value && route.name === 'settings')
// The grid view needs more room than a column of text to show several cards
const isWideGrid = computed(
  () => !isFullWidthPage.value && route.name === 'timeline' && configStore.timelineViewMode === 'cards',
)

/** The timeline as a list: as wide as the chosen line length, with white beside it */
const isSheet = computed(
  () => !isFullWidthPage.value && route.name === 'timeline' && !isWideGrid.value,
)

let timer: number | undefined
function resetTimer() {
  if (timer) window.clearTimeout(timer)
  if (!lockStore.hasPin || lockStore.lockTimeout === 0 || lockStore.locked) return
  timer = window.setTimeout(
    () => {
      // Speaking into a recording is using the diary, just without touching it
      // and locking would break off a backup or encrypting the entries
      if (activeRecording.isRunning() || backupStore.running || migration.value) resetTimer()
      else lockStore.lock()
    },
    lockStore.lockTimeout * 60 * 1000,
  )
}

const events = ['mousemove', 'mousedown', 'keydown', 'touchstart']
events.forEach((e) => useEventListener(window, e, resetTimer))

watch([() => lockStore.lockTimeout, () => lockStore.locked, () => lockStore.hasPin], resetTimer, {
  immediate: true,
})

// The browser may close a hidden tab without warning, phones especially
const draftsStore = useDraftsStore()
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'hidden') void draftsStore.autosave()
})
useEventListener(window, 'pagehide', () => void draftsStore.autosave())

watch(() => entriesStore.indexFullyLoaded, (loaded) => {
  if (loaded) {
    lockStore.tryTriggerOnThisDay()
  }
})

watch(homeTimeZone, () => entriesStore.refreshDays())

watch(() => configStore.font, (newFont, oldFont) => {
  if (oldFont) document.documentElement.classList.remove(`font-${oldFont}`)
  document.documentElement.classList.add(`font-${newFont}`)
}, { immediate: true })

watch(
  () => [configStore.textSize, configStore.lineWidth],
  ([size, width]) => {
    document.documentElement.dataset.textSize = size
    document.documentElement.dataset.lineWidth = width
  },
  { immediate: true },
)

onUnmounted(() => {
  if (timer) window.clearTimeout(timer)
})

onMounted(async () => {
  await configStore.load()
  // Before anything of the diary shows
  await checkTrial()
  await lockStore.load()
  resetTimer()
  useSafetyStore().start()
  useDevicesStore().start()
  void backupStore.start()
  void openProductLink()
  void openSharedContent()
})

useAppShortcuts({
  toggleSidebar: () => {
    drawerCollapsed.value = !drawerCollapsed.value
  },
  toggleFocusMode,
})
</script>

<template>
  <RewardOverlay />
  <DebugInfo />
  <div id="modal-container"></div>
  
  <!-- Wait for lock store initialization to prevent race conditions -->
  <div v-if="lockStore.initialized" :class="{ 'w-screen': isMobile }">
    <LeftDrawer
      v-if="showDrawer"
      v-model:collapsed="drawerCollapsed"
    />
    <ViewSwitches v-if="showViewSwitches" @toggle-focus-mode="toggleFocusMode" />
    <NewestButton v-if="showViewSwitches && !isMobile && route.name === 'timeline'" />
    <!-- While writing, the editing bar takes its place -->
    <BottomActionBar v-if="showBottomBar && !editingBars" />
    <BackupRunning />
    <!-- Below the editing bar of an entry (z-40), which needs the room more -->
    <div
      v-if="showLockedNotice"
      class="fixed inset-x-0 z-[38] flex justify-center px-4 pointer-events-none"
      :class="
        showBottomBar
          ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      "
    >
      <LockedVisibleNotice class="pointer-events-auto gap-3 shadow-lg" />
    </div>

    <!-- The sides of the text stay free for the view switches -->
    <div
      class="pl-[var(--sidebar-width)]"
      :style="{ '--sidebar-width': !showDrawer ? '0rem' : drawerCollapsed ? '5.5rem' : '21.5rem' }"
    >
    <main
      :class="{
        'pb-20': showBottomBar,
        'w-screen': isMobile,
        'md:max-w-[min(75ch,100%-6rem)] md:mx-auto':
          !isFullWidthPage && !isWideGrid && !isSettings && !isSheet,
        'md:max-w-[var(--sheet-width)] md:mx-auto': isSheet,
        'md:max-w-[min(64rem,100%-6rem)] md:mx-auto': isWideGrid || isSettings,
        'md:px-4': isWideGrid,
      }"
      :style="showBottomBar ? { paddingBottom: `calc(5rem + env(safe-area-inset-bottom))` } : {}"
    >
      <LockScreen v-if="isLocked" />
      <FirstUseNotice v-else-if="showNotice && !showSetup" @opened="openSharedContent" />
      <template v-else>
        <!-- In front of the diary, so that nothing that is still being saved is lost -->
        <AppSetup v-if="showNotice" @opened="openSharedContent" />
        <EncryptionOffElsewhere v-if="lockStore.encryptionOffElsewhere && !isStandalone" />
        <div
          v-if="showEncryptionUnlock"
          class="m-4 p-4 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/10"
        >
          <EncryptionUnlockForm />
          <HelpLinks class="mt-1 text-gray-600 dark:text-gray-400" />
        </div>
        <EncryptionInfoMissing
          v-else-if="entriesStore.encryptionInfoMissing && !isStandalone && route.name !== 'settings'"
          class="m-4"
        />
        <div class="contents" :inert="showNotice || undefined">
          <RouterView />
        </div>
      </template>
    </main>
    </div>
    <ShortcutsDialog :is-open="shortcutsOpen && !lockStore.locked" @close="shortcutsOpen = false" />
    <ReleaseNotes v-if="releaseNotes && !lockStore.locked" :of="releaseNotes" @close="releaseNotes = null" />
    <ImmichPickerModal
      v-if="newFromImmichOpen && configStore.immichAuth && !lockStore.locked"
      :auth="configStore.immichAuth"
      :start-day="newFromImmichDay"
      @close="(_, entryId) => finishNewFromImmich(entryId)"
    />
    <PinSetupModal v-if="pinSetupOpen && !lockStore.locked" />
    <WaitingToLock v-if="waitingToLock && !lockStore.locked" />
    <ConfirmPinModal v-if="pinRequest && !lockStore.locked" />
    <AppDialog />
  </div>
  
  <!-- Loading State (Optional, but good for UX) -->
  <div v-else class="min-h-screen flex items-center justify-center bg-white dark:bg-gray-900">
     <!-- Simple loading indicator or splash -->
     <div class="animate-pulse">
        <svg class="w-12 h-12 text-gray-300 dark:text-gray-700" fill="none" viewBox="0 0 24 24">
           <path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
        </svg>
     </div>
  </div>
</template>

<style scoped></style>
