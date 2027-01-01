<script setup lang="ts">
import { ref } from 'vue'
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
import { useSearchPanel } from '@/composables/useSearchPanel'
import { useShowNewest } from '@/composables/useShowNewest'

const router = useRouter()
const showCalendar = ref(false)
const showMenu = ref(false)

const addEntry = useAddEntry()
const showNewest = useShowNewest()

function openTimeline() {
  closeCalendar()
  return showNewest()
}

function toggleCalendar() {
  showCalendar.value = !showCalendar.value
}

function closeCalendar() {
  showCalendar.value = false
}

const { toggleSearch, isFiltered } = useSearchPanel()

function openCollections() {
  router.push({ name: 'collections' })
}

const lockDiary = useLockDiary()

function toggleMenu() {
  showMenu.value = !showMenu.value
}

function closeMenu() {
  showMenu.value = false
}
</script>

<template>
  <div>
    <nav class="fixed bottom-0 left-0 right-0 w-screen bg-gray-200 dark:bg-gray-800 z-100">
      <ul class="flex justify-around items-center py-2 text-xs">
        <li>
          <button
            @click="toggleMenu"
            :aria-label="$t('common.toggleDrawer')"
            class="flex flex-col items-center"
            data-test="toggle-menu"
          >
            <span class="relative">
              <AppLogo class="size-6" />
              <UpdateDot class="-top-1 -right-1" />
            </span>
          </button>
        </li>
        <li>
          <button @click="openTimeline" :aria-label="$t('nav.timeline')" class="flex flex-col items-center" data-test="timeline-button">
            <QueueListIcon class="w-6 h-6" />
            <span>{{ $t('nav.timeline') }}</span>
          </button>
        </li>
        <li>
          <button @click="toggleCalendar" :aria-label="$t('nav.calendar')" class="flex flex-col items-center" data-test="calendar-button">
            <CalendarDaysIcon class="w-6 h-6" />
            <span>{{ $t('nav.calendar') }}</span>
          </button>
        </li>
        <li>
          <button @click="toggleSearch" :aria-label="$t('nav.search')" class="flex flex-col items-center" data-test="search-button">
            <span class="relative">
              <MagnifyingGlassIcon class="w-6 h-6" />
              <span
                v-if="isFiltered"
                class="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-gray-200 dark:border-gray-800"
                data-test="search-filtered"
              ></span>
            </span>
            <span>{{ $t('nav.search') }}</span>
          </button>
        </li>
        <li>
          <button @click="openCollections" :aria-label="$t('nav.collections')" class="flex flex-col items-center" data-test="collections-button">
            <BookmarkIcon class="w-6 h-6" />
            <span>{{ $t('nav.collections') }}</span>
          </button>
        </li>
        <li>
          <button
            @click="lockDiary"
            :aria-label="$t('common.lock')"
            class="flex flex-col items-center"
            data-test="lock-button"
          >
            <LockClosedIcon class="w-6 h-6" />
            <span>{{ $t('common.lock') }}</span>
          </button>
        </li>
        <li>
          <button
            @click="addEntry()"
            :aria-label="$t('common.addEntry')"
            class="flex flex-col items-center"
            data-test="new-entry-button"
          >
            <PlusIcon class="w-8 h-8 p-1 scale-250" />
            <span class="font-semibold">{{ $t('common.newEntry') }}</span>
          </button>
        </li>
      </ul>
    </nav>
    <CalendarOverlay v-if="showCalendar" @close="closeCalendar" />
    <Transition name="slide-up">
      <MobileMenu v-if="showMenu" @close="closeMenu" />
    </Transition>
  </div>
</template>
