<template>
  <Teleport to="body">
    <div
      class="fixed inset-y-0 right-0 w-full z-[500] transform transition-transform duration-300 ease-in-out"
      :class="[
        entry ? 'translate-x-0' : 'translate-x-full',
        focusMode
          ? 'in-focus bg-soft'
          : 'md:w-[600px] bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-700',
        // Out of sight, the shadow would still reach into the window
        entry && !focusMode && 'shadow-2xl',
      ]"
      :style="{ pointerEvents: entry ? 'auto' : 'none' }"
      :inert="entry ? undefined : true"
      :aria-hidden="entry ? undefined : 'true'"
      data-test="side-panel"
    >
      <div class="h-full flex flex-col relative">
        <button
          class="absolute top-4 right-4 z-50 p-2 bg-white/80 dark:bg-gray-800/80 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full shadow-sm backdrop-blur-sm transition-colors"
          :title="$t('common.close')"
          @click="emit('close')"
        >
          <XMarkIcon class="w-6 h-6 text-gray-600 dark:text-gray-300" />
        </button>

        <div ref="content" class="flex-1 overflow-y-auto px-4 pb-4">
          <!-- In focus mode a column in the middle, as wide as the timeline's. Always
               the same element, so that switching keeps text that is being written. -->
          <div :class="{ 'md:max-w-[var(--entry-width)] md:mx-auto': focusMode }" data-test="side-panel-column">
            <EntryItem
              v-if="entry"
              :id="entryDomId(entry._id)"
              :key="entry._id"
              :entry="entry"
              :force-expanded="true"
              :is-drawer="true"
              class="!mb-0"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Backdrop: a tap or click beside the panel closes it -->
    <div
      v-if="entry"
      class="fixed inset-0 bg-black/50 md:bg-black/20 z-[400]"
      data-test="side-panel-backdrop"
      @click="emit('close')"
    ></div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import type { Entry } from '@/types'
import { entryDomId } from '@/utils/entryDomId'
import { overlayStack } from '@/utils/overlayStack'
import { focusMode } from '@/composables/useFocusMode'
import EntryItem from './Entry.vue'

/** Shows one entry in full beside a grid, or alone on the screen in focus mode. Open as long as there is an entry. */
const props = defineProps<{ entry: Entry | null }>()
// The parent asks about unsaved text before it takes the entry away
const emit = defineEmits<{ (e: 'close'): void }>()

// Known to the keyboard shortcuts
const OVERLAY = 'timeline-sidepanel'
watch(
  () => !!props.entry,
  (open) => {
    if (open) overlayStack.register(OVERLAY, () => emit('close'))
    else overlayStack.unregister(OVERLAY)
  },
)

const content = useTemplateRef<HTMLElement>('content')
/** Starts writing in the open entry. */
function edit(): void {
  content.value?.querySelector<HTMLElement>('.entry-content-wrapper')?.click()
}
defineExpose({ edit })

onBeforeUnmount(() => overlayStack.unregister(OVERLAY))
</script>

<style scoped>
/* The row sticks above the text, so it has the background of the whole screen */
.in-focus :deep(.is-drawer .entry-controls) {
  background: var(--color-background-soft);
}

/* The close button is in the corner of the screen, not beside the row */
@media (width >= 64rem) {
  .in-focus :deep(.is-drawer .entry-controls) {
    padding-right: 0;
  }
}
</style>
