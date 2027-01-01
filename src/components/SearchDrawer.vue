<template>
  <div class="bg-gray-100 dark:bg-gray-700 p-3 shadow-md flex flex-col gap-3 sticky top-0 z-50 border-b border-gray-200 dark:border-gray-600">
    <div class="flex justify-between items-center">
      <div class="flex items-center gap-4">
          <h2 class="text-base font-semibold dark:text-gray-100 flex items-center gap-2">
            <MagnifyingGlassIcon class="w-4 h-4" />
            {{ $t('common.searchFilter') }}
          </h2>
          <button 
            v-if="entriesStore.isFiltered || searchStore.shortFilter"
            @click="clearAll"
            class="text-xs text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 font-medium px-2 py-0.5 rounded border border-red-300 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
          >
            {{ $t('common.clearAll') }}
          </button>
      </div>
      <button @click="close" :aria-label="$t('common.close')" class="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <XMarkIcon class="w-5 h-5" />
      </button>
    </div>
    
    <!-- Text search. No autocomplete or spellcheck: the browser must not keep
         or send what is searched for in the diary. -->
    <div class="relative">
      <input
        :id="SEARCH_INPUT_ID"
        ref="queryEl"
        v-model="queryInput"
        type="text"
        enterkeyhint="search"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        class="w-full border dark:border-gray-600 rounded-md pl-3 pr-10 py-2 bg-white dark:bg-gray-800 text-base md:text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        :placeholder="$t('search.placeholder')"
        :aria-label="$t('search.placeholder')"
        data-test="search-input"
        @focus="searchStore.refresh()"
        @keydown.enter.prevent="submitQuery"
      />
      <button
        v-if="queryInput"
        type="button"
        class="tap-target absolute right-0 inset-y-0 px-3 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        :aria-label="$t('search.clear')"
        data-test="search-clear"
        @click="clearQuery"
      >
        <XMarkIcon class="w-4 h-4" />
      </button>
    </div>

    <SearchResults v-if="searchStore.active" @open="emit('open', $event)" @read="emit('read')" />

    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-700 dark:text-gray-200">
      <label class="flex items-center gap-2 cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors">
        <input
          type="checkbox"
          :checked="entriesStore.favoritesOnly"
          @change="entriesStore.toggleFavoritesOnly()"
          class="rounded text-blue-500 focus:ring-blue-500 w-4 h-4"
        />
        <span>{{ $t('common.favorites') }}</span>
      </label>

       <label class="flex items-center gap-2 cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors">
        <input
          type="checkbox"
          :checked="entriesStore.lockedOnly"
          @change="entriesStore.toggleLockedOnly()"
          class="rounded text-blue-500 focus:ring-blue-500 w-4 h-4"
        />
        <span>{{ $t('common.locked') }}</span>
      </label>

      <label class="flex items-center gap-2 cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors">
        <input
          type="checkbox"
          :checked="searchStore.shortFilter !== null"
          @change="toggleShort"
          class="rounded text-blue-500 focus:ring-blue-500 w-4 h-4"
          data-test="short-filter"
        />
        <span>{{ $t('search.short.filter') }}</span>
      </label>
    </div>

    <!-- Tag Input -->
    <div class="relative">
        <div 
            class="border dark:border-gray-600 rounded-md px-2 py-1.5 flex flex-wrap gap-2 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 bg-white dark:bg-gray-800 relative min-h-[38px]"
            @click="inputEl?.focus()"
        >
            <!-- Selected Tags (Chips) -->
            <span
                v-for="tag in currentTags"
                :key="tag"
                class="flex items-center gap-1 pl-2 pr-1 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 rounded-full text-xs font-medium border border-blue-200 dark:border-blue-800"
            >
                {{ tag }}
                <button
                    @click.stop="removeTag(tag)"
                    class="hover:text-blue-900 dark:hover:text-blue-50 focus:outline-none p-0.5 rounded-full hover:bg-blue-200 dark:hover:bg-blue-800 transition-colors"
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
                    @keydown.esc.prevent="close"
                    @focus="handleFocus"
                    @blur="handleBlur"
                    ref="inputEl"
                    class="w-full bg-transparent outline-none text-gray-700 dark:text-gray-200 placeholder-gray-400 text-sm py-0.5 -mt-0.5"
                    :placeholder="$t('common.filterByTags')"
                />
            </div>
        </div>
        
        <!-- Suggestions Dropdown -->
        <ul
            v-if="showSuggestions"
            class="absolute z-[60] left-0 mt-1 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg shadow-xl max-h-60 overflow-y-auto w-full min-w-[200px]"
        >
            <li
            v-for="(tag, index) in filteredTags"
            :key="tag"
            @mousedown.prevent="addTag(tag)" 
            class="px-3 py-2 cursor-pointer text-sm transition-colors"
            :class="{
                'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-200': index === activeSuggestionIndex,
                'hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200': index !== activeSuggestionIndex
            }"
            >
            {{ tag }}
            <span v-if="calledOf(tag)" class="ml-1.5 text-gray-500 dark:text-gray-400">{{ calledOf(tag) }}</span>
            </li>
            <li v-if="filteredTags.length === 0 && inputValue" class="px-3 py-2 text-sm text-gray-500 italic">
                {{ $t('common.pressEnterToAdd', { value: inputValue }) }}
            </li>
        </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { XMarkIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { ref, computed, onMounted, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useSearchStore } from '@/stores/search'
import { useKnownTags } from '@/composables/useKnownTags'
import { matchTags, otherName } from '@/utils/tags'
import SearchResults from './SearchResults.vue'

const emit = defineEmits<{ (e: 'close'): void; (e: 'open', id: string): void; (e: 'read'): void }>()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const searchStore = useSearchStore()

// The query stays in the store, so reopening search shows the last results
const queryInput = ref(searchStore.query)
const queryEl = useTemplateRef<HTMLInputElement>('queryEl')
const applyQuery = useDebounceFn(() => {
  if (lockStore.locked) return
  searchStore.query = queryInput.value
}, 150)
watch(queryInput, applyQuery)

function submitQuery() {
  searchStore.query = queryInput.value
  // Put the on-screen keyboard away so the results are visible
  if (window.matchMedia?.('(pointer: coarse)').matches) queryEl.value?.blur()
}

function clearQuery() {
  queryInput.value = ''
  searchStore.query = ''
  queryEl.value?.focus()
}

function toggleShort() {
  searchStore.shortFilter = searchStore.shortFilter === null ? 'open' : null
}

function clearAll() {
  searchStore.shortFilter = null
  if (entriesStore.isFiltered) entriesStore.clearFilters()
}

// The index is dropped when the keys change, e.g. after the passphrase was
// entered on a new device: build it again with the new ones.
watch(() => lockStore.keyring, () => searchStore.refresh())

const currentTags = ref<string[]>([])
const inputValue = ref('')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const activeSuggestionIndex = ref(0)
const inputFocused = ref(false)

// Sync local tags with store
watch(() => entriesStore.filterTags, (newTags) => {
    currentTags.value = [...newTags]
}, { immediate: true, deep: true })

const { tags: knownTags, load: loadTags } = useKnownTags()
function calledOf(name: string): string | undefined {
  const tag = knownTags.value.find((t) => t.name === name)
  return tag && otherName(tag)
}

const filteredTags = computed(() => {
  const term = inputValue.value.trim()
  const free = knownTags.value.filter((tag) => !currentTags.value.includes(tag.name))
  return matchTags(term, free, term ? 10 : 20)
})

const showSuggestions = computed(() => {
    return inputFocused.value
})

watch(inputValue, () => {
  activeSuggestionIndex.value = 0 
})

onMounted(() => {
    loadTags()
})

function handleFocus() {
    inputFocused.value = true
}

function handleBlur() {
    setTimeout(() => {
        inputFocused.value = false
    }, 200)
}

function addTag(tag: string) {
  const trimmed = tag.trim()
  if (!trimmed) return
  
  if (!currentTags.value.includes(trimmed)) {
      const newTags = [...currentTags.value, trimmed]
      // Update store immediately
      entriesStore.setTagFilter(newTags)
  }
  inputValue.value = ''
}

function removeTag(tag: string) {
    const newTags = currentTags.value.filter(t => t !== tag)
    entriesStore.setTagFilter(newTags)
    // Focus input back to allow easy typing of new tag? 
    // Maybe checking valid use case. User removed tag, probably wants to see results or add another.
}

function handleEnter() {
  if (filteredTags.value.length > 0 && activeSuggestionIndex.value >= 0) {
      addTag(filteredTags.value[activeSuggestionIndex.value])
  } else if (inputValue.value) {
      addTag(inputValue.value)
  }
}

function handleBackspace() {
  if (inputValue.value === '' && currentTags.value.length > 0) {
    const tagToRemove = currentTags.value[currentTags.value.length - 1]
    removeTag(tagToRemove)
  }
}

function navigateSuggestions(delta: number) {
  if (filteredTags.value.length === 0) return
  
  let nextIndex = activeSuggestionIndex.value + delta
  if (nextIndex < 0) nextIndex = filteredTags.value.length - 1
  if (nextIndex >= filteredTags.value.length) nextIndex = 0
  activeSuggestionIndex.value = nextIndex
}

function close() {
  emit('close')
}

import { overlayStack } from '@/utils/overlayStack'
import { SEARCH_INPUT_ID } from '@/composables/useSearchPanel'

// ...

// Register with overlay stack
const overlayId = 'search-drawer'
// Search opened while writing: go back to the text afterwards
const returnFocusTo = document.activeElement as HTMLElement | null

onMounted(() => {
    // A panel above the timeline, not a modal: the results behind it scroll
    overlayStack.register(overlayId, close, { lockScroll: false })
    searchStore.refresh()
    queryEl.value?.focus()
})

onBeforeUnmount(() => {
    overlayStack.unregister(overlayId)
    if (returnFocusTo?.isConnected && returnFocusTo.isContentEditable) {
      returnFocusTo.focus({ preventScroll: true })
    }
})
</script>

<style scoped>
</style>
