<template>
  <section data-test="changelog">
    <h3 v-if="!parts" class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">
      {{ $t('settings.system.whatsNew') }}
    </h3>
    <div class="space-y-6">
      <div v-for="part in shown" :key="part.date" data-test="changelog-date">
        <h4 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {{ dateOf(part) }}
        </h4>
        <ul class="space-y-2">
          <li
            v-for="(change, i) in part.changes"
            :key="i"
            class="flex items-baseline gap-3 text-sm text-gray-600 dark:text-gray-400"
          >
            <span
              class="w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium"
              :class="BADGES[change.type].style"
              >{{ $t(BADGES[change.type].label) }}</span
            >
            <span class="min-w-0">{{ textOf(change) }}</span>
          </li>
        </ul>
      </div>
    </div>
    <button
      v-if="shown.length < all.length"
      class="btn-secondary mt-4"
      data-test="changelog-older"
      @click="showAll = true"
    >
      {{ $t('settings.system.olderChanges') }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { changelog, type Change, type ChangelogPart, type ChangeType } from '@/utils/changelog'
import { formatPartialDate } from '@/utils/partialDate'

const { locale } = useI18n()

const BADGES: Record<ChangeType, { label: string; style: string }> = {
  new: {
    label: 'settings.system.changeNew',
    style: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  },
  improved: {
    label: 'settings.system.changeImproved',
    style: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  },
  fixed: {
    label: 'settings.system.changeFixed',
    style: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  },
}

const dateOf = (part: ChangelogPart) => formatPartialDate(part.date, locale.value)
const textOf = (change: Change) => (locale.value.startsWith('de') ? change.de : change.en)

const props = defineProps<{
  /** Shows these changes, all of them and without a heading, in place of the app's own */
  parts?: ChangelogPart[]
}>()

const all = computed(() => props.parts ?? changelog)
const showAll = ref(false)
const shown = computed(() => (showAll.value || props.parts ? all.value : all.value.slice(0, 1)))
</script>
