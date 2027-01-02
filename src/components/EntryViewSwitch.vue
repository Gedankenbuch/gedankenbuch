<template>
  <!-- On a phone one icon with a menu: a row of them leaves no room for the name beside it -->
  <div ref="menuRef" class="relative flex sm:hidden">
    <button
      type="button"
      class="tap-target text-text-light"
      :title="$t('pages.changeView')"
      :aria-label="`${$t('pages.changeView')}: ${$t(`pages.views.${view}`)}`"
      :aria-expanded="showMenu"
      data-test="page-view-menu"
      @click="showMenu = !showMenu"
    >
      <component :is="VIEW_ICONS[view]" />
      <ChevronDownIcon class="-ml-0.5 scale-75" />
    </button>
    <div
      v-if="showMenu"
      class="absolute right-0 top-full mt-2 min-w-[200px] font-sans rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg z-40 py-1"
      @click="showMenu = false"
    >
      <button
        v-for="option in PAGE_ENTRY_VIEWS"
        :key="option"
        type="button"
        class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
        :class="{ 'text-amber-600 dark:text-amber-400': option === view }"
        :aria-pressed="option === view"
        :data-test="`page-view-menu-${option}`"
        @click="emit('choose', option)"
      >
        <component :is="VIEW_ICONS[option]" />
        {{ $t(`pages.views.${option}`) }}
      </button>
    </div>
  </div>

  <div class="hidden sm:flex items-center gap-x-2 pointer-coarse:gap-x-0">
    <button
      v-for="option in PAGE_ENTRY_VIEWS"
      :key="option"
      type="button"
      class="tap-target"
      :class="option === view ? 'text-amber-600 dark:text-amber-400' : 'text-text-light'"
      :title="$t(`pages.views.${option}`)"
      :aria-label="$t(`pages.views.${option}`)"
      :aria-pressed="option === view"
      :data-test="`page-view-${option}`"
      @click="emit('choose', option)"
    >
      <component :is="VIEW_ICONS[option]" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import {
  BookOpenIcon,
  ChevronDownIcon,
  ListBulletIcon,
  PhotoIcon,
  TableCellsIcon,
} from '@heroicons/vue/24/outline'
import { overlayStack } from '@/utils/overlayStack'
import { PAGE_ENTRY_VIEWS, type PageEntryView } from '@/utils/pageEntryView'

/** Icons to choose how PageEntryViews shows the entries. */
defineProps<{ view: PageEntryView }>()
const emit = defineEmits<{ (e: 'choose', view: PageEntryView): void }>()

const VIEW_ICONS = {
  list: ListBulletIcon,
  full: BookOpenIcon,
  grid: TableCellsIcon,
  gallery: PhotoIcon,
}

// Closes like the "..." menu of the page
const showMenu = ref(false)
const OVERLAY = 'entry-view-menu'
onClickOutside(useTemplateRef<HTMLElement>('menuRef'), () => (showMenu.value = false))
watch(showMenu, (open) => {
  if (open) {
    overlayStack.register(OVERLAY, () => (showMenu.value = false), {
      lockScroll: false,
      closeOnBack: false,
    })
  } else {
    overlayStack.unregister(OVERLAY)
  }
})
onBeforeUnmount(() => overlayStack.unregister(OVERLAY))
</script>
