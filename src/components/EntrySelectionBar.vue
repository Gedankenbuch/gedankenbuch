<template>
  <!-- On a phone in place of the navigation, elsewhere floating below the entries -->
  <div
    v-if="selection?.active.value"
    class="font-sans fixed inset-x-0 bottom-0 z-[110] pb-[env(safe-area-inset-bottom)] md:sticky md:bottom-4 md:z-40 md:mx-auto md:max-w-xl md:rounded-xl md:pb-0 border-t md:border border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800 shadow-lg"
    role="toolbar"
    :aria-label="$t('selection.start')"
    data-test="selection-bar"
  >
    <div class="flex min-h-15 flex-wrap items-center gap-1 px-2 py-1 text-sm">
      <button
        type="button"
        class="tap-target shrink-0 p-2 text-text-light"
        :title="$t('common.cancel')"
        :aria-label="$t('common.cancel')"
        data-test="selection-cancel"
        @click="selection.stop()"
      >
        <XMarkIcon />
      </button>
      <span class="min-w-0 flex-1 leading-tight" role="status" data-test="selection-count">
        {{ count ? $t('selection.count', { n: count }) : $t('selection.none') }}
      </span>
      <button
        v-if="selection.between.value.length"
        type="button"
        :class="LINK"
        data-test="selection-between"
        @click="selection.selectBetween()"
      >
        {{ $t('selection.between') }}
      </button>
      <button
        v-if="selection.canSelectAll.value"
        type="button"
        :class="LINK"
        data-test="selection-all"
        @click="selection.toggleAll()"
      >
        {{ $t(selection.allSelected.value ? 'selection.clear' : 'selection.all') }}
      </button>
      <!-- On a phone in a row of their own -->
      <div class="flex w-full gap-2 pb-1 md:w-auto md:pb-0">
        <button
          type="button"
          class="btn-secondary flex-1 md:flex-none !px-3 pointer-coarse:min-h-11"
          :disabled="count < 2"
          data-test="selection-merge"
          @click="merging = true"
        >
          <ArrowsPointingInIcon class="mr-1.5" />
          {{ $t('selection.merge') }}
        </button>
        <button
          type="button"
          class="btn-primary flex-1 md:flex-none !px-3 pointer-coarse:min-h-11"
          :disabled="!count"
          data-test="selection-tags"
          @click="tagging = true"
        >
          <TagIcon class="mr-1.5" />
          {{ $t('selection.tags') }}
        </button>
      </div>
    </div>
    <MergeEntriesModal v-if="merging" :ids="[...selection.ids.value]" @close="onMerged" />
    <TagEntriesModal
      v-if="tagging"
      :ids="[...selection.ids.value]"
      :fixed-tag="fixedTag"
      @close="onTagged"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowsPointingInIcon, TagIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { useEntrySelection } from '@/composables/useEntrySelection'
import MergeEntriesModal from './MergeEntriesModal.vue'
import TagEntriesModal from './TagEntriesModal.vue'

/** What to do with the ticked entries. Goes last into the view that lists them. */
defineProps<{
  /** Tag of the collection the entries are in, which must stay on them */
  fixedTag?: string
}>()

const LINK =
  'shrink-0 rounded-md px-2 py-1.5 pointer-coarse:min-h-11 font-medium text-blue-700 dark:text-blue-300 hover:bg-gray-200 dark:hover:bg-gray-700'

const selection = useEntrySelection()
const count = computed(() => selection?.ids.value.size ?? 0)

const tagging = ref(false)
function onTagged(changed: boolean): void {
  tagging.value = false
  if (changed) selection?.stop()
}

const merging = ref(false)
function onMerged(changed: boolean): void {
  merging.value = false
  if (changed) selection?.stop()
}
</script>
