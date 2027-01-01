<template>
  <div>
    <div
      class="input-field flex flex-wrap items-center gap-2 !py-1.5 focus-within:ring-2 focus-within:ring-blue-500"
      @click="inputEl?.focus()"
    >
      <span
        v-for="tag in model"
        :key="tag"
        class="flex items-center max-w-full pl-2.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 rounded-full text-sm"
        :title="fullTag(tag)"
        data-test="filter-tag"
      >
        <span class="truncate">#{{ labelOf(tag) }}</span>
        <button
          type="button"
          class="tap-target p-1.5 shrink-0"
          :aria-label="`${$t('common.removeTag')}: ${tag}`"
          :title="$t('common.removeTag')"
          @click.stop="model = model.filter((other) => other !== tag)"
        >
          <XMarkIcon />
        </button>
      </span>
      <input
        ref="input"
        v-model="typed"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        role="combobox"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="open ? `${listId}-${active}` : undefined"
        :aria-label="$t('common.filterByTags')"
        :placeholder="$t('common.filterByTags')"
        class="flex-1 min-w-32 py-0.5 bg-transparent outline-none"
        data-test="filter-tag-input"
        @focus="focused = true"
        @blur="focused = false"
        @keydown.enter.prevent="add(matches[active])"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.backspace="onBackspace"
        @keydown.esc="onEscape"
      />
    </div>
    <!-- In the flow of the page: a dialog would cut off a list that floats -->
    <ul
      v-if="open"
      :id="listId"
      role="listbox"
      :aria-label="$t('tags.suggestions')"
      class="mt-1 max-h-48 overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700"
    >
      <!-- mousedown.prevent keeps the focus in the field -->
      <li
        v-for="(tag, i) in matches"
        :id="`${listId}-${i}`"
        :key="tag"
        role="option"
        :aria-selected="i === active"
        class="px-3 py-2 pointer-coarse:py-3 text-sm cursor-pointer truncate"
        :class="{ 'bg-gray-100 dark:bg-gray-800': i === active }"
        data-test="filter-tag-option"
        @mousedown.prevent
        @mousemove="active = i"
        @click="add(tag)"
      >
        #{{ tag }}
        <span v-if="fullTag(tag)" class="ml-1.5 text-gray-500 dark:text-gray-400">{{
          labelOf(tag)
        }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { useKnownTags } from '@/composables/useKnownTags'
import { useTagLabel } from '@/composables/useTagLabel'
import { matchTags } from '@/utils/tags'

/** Chooses existing tags to filter by. */
const props = defineProps<{
  /** A tag that can't be chosen */
  without?: string
}>()
const model = defineModel<string[]>({ required: true })

const { tags, load } = useKnownTags()
const { labelOf, fullTag } = useTagLabel()
onMounted(load)

const inputEl = useTemplateRef<HTMLInputElement>('input')
const listId = useId()
const typed = ref('')
const focused = ref(false)
const active = ref(0)

const matches = computed(() => {
  const free = tags.value.filter((t) => t.name !== props.without && !model.value.includes(t.name))
  return matchTags(typed.value, free, typed.value.trim() ? 10 : 20)
})
const open = computed(() => focused.value && matches.value.length > 0)
watch(matches, () => (active.value = 0))

async function move(by: number): Promise<void> {
  const count = matches.value.length
  if (!count) return
  active.value = (active.value + by + count) % count
  await nextTick()
  document.getElementById(`${listId}-${active.value}`)?.scrollIntoView?.({ block: 'nearest' })
}

function add(tag: string | undefined): void {
  if (!tag) return
  model.value = [...model.value, tag]
  typed.value = ''
  // The results are what matters now, and a phone's keyboard covers them
  inputEl.value?.blur()
}

function onBackspace(): void {
  if (!typed.value && model.value.length) model.value = model.value.slice(0, -1)
}

/** The first Escape clears what was typed, the next one closes the dialog. */
function onEscape(event: KeyboardEvent): void {
  if (!typed.value) return
  event.stopPropagation()
  typed.value = ''
}
</script>
