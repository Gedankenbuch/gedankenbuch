<template>
  <BaseModal :title="title ?? $t('tags.editTags')" max-width="max-w-lg" :show-close="true" :overflow-visible="true" @close="closeModal">
      <!-- Content Wrapper to ensure padding matches standard -->
      <div class="p-6 max-sm:p-4">
        <slot name="status" />
        <div class="relative">
        <div
            ref="box"
            class="max-h-[30vh] overflow-y-auto border dark:border-gray-600 rounded-md p-3 flex flex-wrap gap-2 focus-within:ring-2 focus-within:ring-blue-500 bg-gray-50 dark:bg-gray-900 min-h-[3rem]"
            @click="inputEl?.focus()"
        >
          <!-- Selected Tags (Chips) -->
          <span
            v-for="tag in shownTags"
            :key="tag"
            class="flex items-center gap-1 pl-2 pr-1 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 rounded-full text-xs font-medium border border-blue-200 dark:border-blue-800"
            :class="{ '!pr-2': tag === fixedTag }"
          >
            {{ tag }}
            <button
              v-if="tag !== fixedTag"
              @click.stop="removeTag(tag)"
              class="pointer-coarse:p-1.5 hover:text-blue-900 dark:hover:text-blue-50 focus:outline-none p-0.5 rounded-full hover:bg-blue-200 dark:hover:bg-blue-800 transition-colors"
              :title="$t('common.removeTag')"
            >
              <XMarkIcon class="h-3 w-3" />
            </button>
          </span>

          <!-- Input Field -->
          <div class="relative flex-1 min-w-[120px]">
            <input
              v-model="inputValue"
              @keydown.enter.prevent="handleEnter"
              @keydown.backspace="handleBackspace"
              @keydown.down.prevent="navigateSuggestions(1)"
              @keydown.up.prevent="navigateSuggestions(-1)"
              @keydown.esc="handleInputEscape"
              @focus="inputFocused = true"
              @blur="handleBlur"
              ref="inputEl"
              class="w-full bg-transparent outline-none text-gray-700 dark:text-gray-200 placeholder-gray-400 text-sm py-1"
              :placeholder="$t('tags.addTag')"
            />
          </div>

          <!-- Phones have no obvious Enter key in this flow: an explicit Add button -->
          <button
            v-if="inputValue.trim()"
            class="shrink-0 px-3 py-1 min-h-9 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            data-test="tag-add"
            @mousedown.prevent
            @click.stop="addTag(inputValue)"
          >
            {{ $t('tags.add') }}
          </button>
        </div>

          <!-- Suggestions Dropdown -->
          <ul
            v-if="inputFocused && options.length > 0"
            class="absolute z-[900] left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg shadow-xl overflow-y-auto"
            :style="{ maxHeight: `${listHeight}px` }"
          >
            <li
              v-for="(option, index) in options"
              :key="(option.isNew ? '+' : '#') + option.name"
              @mousedown.prevent="addTag(option.name)"
              class="px-4 py-2 cursor-pointer text-sm transition-colors"
              :class="{
                'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-200': index === activeSuggestionIndex,
                'hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200': index !== activeSuggestionIndex
              }"
            >
              {{ option.isNew ? $t('tags.create', { value: option.name }) : option.name }}
              <span v-if="option.called" class="ml-1.5 text-gray-500 dark:text-gray-400">{{ option.called }}</span>
              <span
                v-if="partial?.has(option.name)"
                class="float-right ml-3 text-gray-500 dark:text-gray-400"
                data-test="tag-on-some"
                >{{ $t('selection.onSome', { n: partial.get(option.name), total }) }}</span
              >
            </li>
          </ul>
        </div>
        
        <p v-if="hiddenCount" class="mt-3 text-xs text-gray-500 dark:text-gray-400" data-test="tags-hidden">
          {{ $t('tags.hiddenCount', { n: hiddenCount }, hiddenCount) }}
        </p>
        <!-- Keyboard hints, only where there is a keyboard -->
        <div class="text-xs text-gray-500 dark:text-gray-400 mt-3 flex justify-between pointer-coarse:hidden">
            <span>{{ $t('tags.pressEnterToAdd', { key: 'Enter' }) }}</span>
            <span v-if="!apply">{{ $t('tags.bkspToRemove', { key: 'Bksp' }) }}</span>
        </div>
      </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import { useElementBounding, useWindowSize } from '@vueuse/core'
import { useKeyboardInset } from '@/composables/useKeyboardInset'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { useKnownTags } from '@/composables/useKnownTags'
import { findTag, matchTags, otherName, tagCalled, type KnownTag } from '@/utils/tags'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BaseModal from './BaseModal.vue'

const props = defineProps<{
  /** The entry to change, unless `apply` does it */
  entryId?: string
  tags?: string[]
  title?: string
  /** Changes several entries instead. Resolves false if it failed. */
  apply?: (tag: string, present: boolean) => Promise<boolean>
  /** Of several entries: tags that only some have, with their number, to offer first */
  partial?: Map<string, number>
  /** How many entries there are */
  total?: number
  /** A tag that can't be removed here */
  fixedTag?: string
  /** A change is still being saved */
  busy?: boolean
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

const entriesStore = useEntriesStore()
const pagesStore = usePagesStore()
/** All tags, as they are saved; those of locked collections don't show */
const entryTags = computed(() => props.tags ?? [])
const shownTags = computed(() => entryTags.value.filter((tag) => !pagesStore.isTagHidden(tag)))
const hiddenCount = computed(() => entryTags.value.length - shownTags.value.length)
const { names: allTags, tags: knownTags, load } = useKnownTags('recent')
// A tag that was just added to the entry may not be known yet
const findable = computed<KnownTag[]>(() => [
  ...knownTags.value,
  ...shownTags.value.filter((name) => !allTags.value.includes(name)).map((name) => ({ name })),
])

const inputValue = ref('')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const activeSuggestionIndex = ref(0)
const inputFocused = ref(false)

// Without input the last used tags. With input what fits it best, and last a
// row that creates exactly what was typed, unless there is such a tag already.
const options = computed<{ name: string; called?: string; isNew?: boolean }[]>(() => {
  const typed = inputValue.value.trim()
  const known = new Map(knownTags.value.map((tag) => [tag.name, tag]))
  const first = [...(props.partial?.keys() ?? [])]
    .filter((name) => !pagesStore.isTagHidden(name))
    .map((name) => known.get(name) ?? { name })
  const free = [...first, ...knownTags.value.filter((tag) => !props.partial?.has(tag.name))].filter(
    (tag) => !entryTags.value.includes(tag.name),
  )
  const rows = matchTags(typed, free, typed ? 10 : 20).map((name) => {
    const tag = free.find((tag) => tag.name === name)
    return { name, called: tag && otherName(tag) }
  })
  return typed && tagCalled(typed, findable.value) === undefined ? [...rows, { name: typed, isNew: true }] : rows
})

// The list hangs below the dialog, so it has to end above the on-screen keyboard
const { bottom: boxBottom, update: measureBox } = useElementBounding(
  useTemplateRef<HTMLElement>('box'),
)
const { height: windowHeight } = useWindowSize()
const keyboardInset = useKeyboardInset()
// The keyboard moves the dialog without resizing it, which isn't noticed otherwise
watch(keyboardInset, () => nextTick(measureBox))
const listHeight = computed(() => {
  const room = windowHeight.value - keyboardInset.value - boxBottom.value - 12
  return Math.min(240, Math.max(96, Math.floor(room)))
})

// With many tags the box scrolls: keep the field in view as tags are added
watch(entryTags, () => {
  nextTick(() => inputEl.value?.scrollIntoView({ block: 'nearest' }))
})

watch(inputValue, () => {
  activeSuggestionIndex.value = 0 
})

onMounted(() => {
  load()
  inputEl.value?.focus()
})

// Delay blur to allow click on dropdown items
function handleBlur() {
    setTimeout(() => {
        inputFocused.value = false
    }, 200)
}

/** Resolves false if the tag could not be added. */
async function addTag(tag: string): Promise<boolean> {
  if (props.busy) return false
  const currentTags = new Set(entryTags.value)
  if (!tag) return true
  
  const typed = tag.trim()
  if (!typed) return true
  // "anna" is the existing tag "Anna", and "Dad" the tag of the person called so
  const found = tagCalled(typed, findable.value)
  // Several people are called that: they can be told apart in the list only
  if (found === null) return false
  // The tag of a locked collection isn't offered, but mustn't be made a second time
  const trimmed = found ?? findTag(typed, allTags.value) ?? typed

  if (!currentTags.has(trimmed)) {
    if (props.apply) {
      if (!(await props.apply(trimmed, true))) return false
    } else {
      currentTags.add(trimmed)
      await saveTags(Array.from(currentTags))
    }
  }
  
  inputValue.value = ''
  inputEl.value?.focus()
  // Ensure we revert focus
  return true
}

async function removeTag(tag: string) {
  if (props.busy) return
  const currentTags = new Set(entryTags.value)
  if (props.apply) {
    await props.apply(tag, false)
  } else if (currentTags.has(tag)) {
    currentTags.delete(tag)
    await saveTags(Array.from(currentTags))
  }
  inputEl.value?.focus()
}

async function saveTags(tags: string[]) {
  if (!props.entryId) return
  await entriesStore.updateEntry(props.entryId, { tags })
  const needsRefresh = tags.some(t => !allTags.value.includes(t))
  if (needsRefresh) {
    await entriesStore.loadAllTags()
  }
}

function handleEnter() {
  const option = options.value[activeSuggestionIndex.value]
  if (option) addTag(option.name)
  else if (inputValue.value) addTag(inputValue.value) // e.g. a tag it already has
}

function handleBackspace() {
  // One key press too many shouldn't change a whole journey
  if (props.apply) return
  if (inputValue.value === '' && shownTags.value.length > 0) {
    const lastTag = shownTags.value[shownTags.value.length - 1]
    removeTag(lastTag)
  }
}

function navigateSuggestions(delta: number) {
  if (options.value.length === 0) return
  
  let nextIndex = activeSuggestionIndex.value + delta
  if (nextIndex < 0) nextIndex = options.value.length - 1
  if (nextIndex >= options.value.length) nextIndex = 0
  activeSuggestionIndex.value = nextIndex
}

/** Closing keeps a tag that was typed but not yet added. */
async function closeModal(): Promise<void> {
  if (props.busy) return
  const typed = inputValue.value.trim()
  // A name that several people have can't be added, which is no reason to stay open
  const isClear = typed && tagCalled(typed, findable.value) !== null
  if (isClear && !(await addTag(typed))) return
  emit('close')
}

/**
 * The list is open all the time, so it is no step of its own: Escape closes
 * the dialog, or first takes back what was typed but not added.
 */
function handleInputEscape(e: KeyboardEvent) {
  if (!inputValue.value) return
  inputValue.value = ''
  e.preventDefault()
  e.stopPropagation()
}
</script>

<style scoped>
@reference "../assets/main.css";
</style>
