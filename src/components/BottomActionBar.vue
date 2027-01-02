<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLogo from './AppLogo.vue'
import CalendarOverlay from './CalendarOverlay.vue'
import MobileMenu from './MobileMenu.vue'
import UpdateDot from './UpdateDot.vue'
import {
  PlusIcon,
  CalendarDaysIcon,
  QueueListIcon,
  MagnifyingGlassIcon,
  BookmarkIcon,
  LockClosedIcon,
} from '@heroicons/vue/24/outline'
import { useAddEntry } from '@/composables/useAddEntry'
import { useLockDiary } from '@/composables/useLockDiary'
import { useCurrentPlace } from '@/composables/usePlaces'
import { useSearchPanel } from '@/composables/useSearchPanel'
import { useShowNewest } from '@/composables/useShowNewest'
import { useTrouble } from '@/composables/useTrouble'
import { overlayStack } from '@/utils/overlayStack'

const router = useRouter()
/** What is open above the bar, which itself stays in reach */
const open = ref<'menu' | 'calendar' | null>(null)

const addEntry = useAddEntry()
const showNewest = useShowNewest()
const lockDiary = useLockDiary()
const { toggleSearch, isFiltered } = useSearchPanel()
const trouble = useTrouble()
const place = useCurrentPlace()
const current = computed(() => open.value ?? place.value)

function toggle(sheet: 'menu' | 'calendar') {
  open.value = open.value === sheet ? null : sheet
}

/** Closes menu and calendar first, and lets their entry in the browser's history go */
async function go(action: () => unknown) {
  if (open.value) {
    open.value = null
    await nextTick()
    await overlayStack.historySettled()
  }
  await action()
}

const items = [
  { id: 'timeline', label: 'nav.timeline', icon: QueueListIcon, action: () => go(showNewest) },
  { id: 'calendar', label: 'nav.calendar', icon: CalendarDaysIcon, action: () => toggle('calendar') },
  { id: 'search', label: 'nav.search', icon: MagnifyingGlassIcon, action: () => go(toggleSearch) },
  {
    id: 'collections',
    label: 'nav.collections',
    icon: BookmarkIcon,
    action: () => go(() => router.push({ name: 'collections' })),
  },
  { id: 'lock', label: 'common.lock', icon: LockClosedIcon, action: () => go(lockDiary) },
]
</script>

<template>
  <div>
    <nav class="fixed bottom-0 left-0 right-0 w-screen bg-gray-200 dark:bg-gray-800 z-[110]">
      <ul class="flex justify-around items-center h-12 text-[11px] leading-4">
        <li>
          <button
            :aria-label="trouble ? `${$t('nav.menu')}: ${$t(trouble.label)}` : $t('nav.menu')"
            :aria-expanded="open === 'menu'"
            class="item"
            :class="{ current: current === 'menu' }"
            data-test="toggle-menu"
            @click="toggle('menu')"
          >
            <span class="mark !py-1.5">
              <AppLogo class="size-6" />
              <span
                v-if="trouble"
                class="absolute top-0 right-0.5 w-3 h-3 rounded-full bg-red-600 border-2 border-gray-200 dark:border-gray-800"
                data-test="trouble-dot"
              ></span>
              <UpdateDot v-else class="top-0 right-0.5" />
            </span>
          </button>
        </li>
        <li v-for="item in items" :key="item.id">
          <button
            class="item"
            :class="{ current: current === item.id }"
            :aria-label="$t(item.label)"
            :aria-current="place === item.id ? 'page' : undefined"
            :aria-expanded="item.id === 'calendar' ? open === 'calendar' : undefined"
            :data-test="`${item.id}-button`"
            @click="item.action"
          >
            <span class="mark">
              <component :is="item.icon" />
              <span
                v-if="item.id === 'search' && isFiltered"
                class="absolute top-0 right-1.5 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-gray-200 dark:border-gray-800"
                data-test="search-filtered"
              ></span>
            </span>
            <span>{{ $t(item.label) }}</span>
          </button>
        </li>
        <li>
          <button
            :aria-label="$t('common.addEntry')"
            class="item"
            data-test="new-entry-button"
            @click="go(() => addEntry())"
          >
            <span class="mark"><PlusIcon /></span>
            <span class="font-semibold">{{ $t('common.newEntry') }}</span>
          </button>
        </li>
      </ul>
    </nav>
    <CalendarOverlay v-if="open === 'calendar'" @close="open = null" />
    <MobileMenu v-if="open === 'menu'" @close="open = null" />
  </div>
</template>

<style scoped>
@reference "../assets/main.css";

.item {
  @apply flex flex-col items-center justify-center h-12 min-w-11;
}
.item.current {
  @apply font-semibold;
}
.mark {
  @apply relative flex px-2.5 py-0.5 rounded-full;
}
.current .mark {
  @apply bg-white dark:bg-gray-600;
}
/* main.css gives icons their size, so no utility class */
.item :deep([data-slot='icon']) {
  width: 1.25rem;
  height: 1.25rem;
}
</style>
