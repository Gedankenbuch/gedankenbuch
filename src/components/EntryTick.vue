<template>
  <!-- Covers the entry, so a tap anywhere on it ticks it instead of opening it -->
  <button
    v-if="selection?.active.value"
    type="button"
    role="checkbox"
    class="absolute inset-0 z-1 rounded-xl cursor-pointer transition-colors"
    :class="
      ticked ? 'bg-blue-500/10 ring-2 ring-inset ring-blue-500' : 'hover:bg-gray-500/10'
    "
    :aria-checked="ticked"
    :aria-label="label"
    data-test="entry-tick"
    @click.stop="selection.toggle(entry._id)"
  >
    <span
      class="absolute flex size-6 items-center justify-center rounded-full border-2 shadow-sm"
      :class="[
        inRow ? 'left-3 top-1/2 -translate-y-1/2' : 'right-2 top-2',
        ticked
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-gray-400 bg-white/90 dark:bg-gray-800/90',
      ]"
    >
      <CheckIcon v-if="ticked" />
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckIcon } from '@heroicons/vue/24/solid'
import { useEntrySelection } from '@/composables/useEntrySelection'
import type { Entry } from '@/types'

import { entryLabel } from '@/utils/entryLabel'
/** Ticks an entry while entries are being selected. Its parent has to be positioned. */
const props = defineProps<{
  entry: Entry
  /** At the start of a row, not in the corner */
  inRow?: boolean
}>()

const { locale } = useI18n()
const selection = useEntrySelection()
const ticked = computed(() => !!selection?.ids.value.has(props.entry._id))
const label = computed(() => entryLabel(props.entry, locale.value))
</script>
