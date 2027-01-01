<template>
  <div class="flex flex-col gap-2 text-sm" data-test="search-results">
    <p class="text-xs text-gray-500 dark:text-gray-400" role="status">
      <template v-if="search.failed">{{ $t('search.failed') }}</template>
      <template v-else-if="search.progress">
        {{ $t('search.reading', search.progress) }}
      </template>
      <template v-else-if="!search.ready">{{ $t('common.loading') }}</template>
      <template v-else-if="count === 0">{{ $t('search.noResults') }}</template>
      <template v-else>{{ $t('search.results', { n: count }, count) }}</template>
    </p>

    <template v-if="short">
      <p class="text-xs text-gray-500 dark:text-gray-400">
        {{ $t('search.short.hint', { n: SHORT_MAX_WORDS }) }}
      </p>
    </template>

    <p
      v-if="search.unreadableCount > 0 && !search.progress"
      class="text-xs text-amber-700 dark:text-amber-400"
      data-test="search-unreadable"
    >
      {{ $t('search.unreadable', { n: search.unreadableCount }, search.unreadableCount) }}
    </p>

    <p
      v-if="search.hasHiddenEntries"
      class="text-xs text-gray-500 dark:text-gray-400 flex flex-wrap items-center gap-x-2"
      data-test="search-hidden"
    >
      {{ $t(short ? 'search.short.hidden' : 'search.hiddenTitleOnly') }}
      <button
        type="button"
        class="tap-target text-blue-600 dark:text-blue-400 hover:underline"
        data-test="search-unlock"
        @click="showLocked"
      >
        {{ $t('search.includeHidden') }}
      </button>
    </p>

    <div class="flex flex-wrap items-center gap-2 empty:hidden">
      <button
        v-if="count > 0"
        type="button"
        class="btn-secondary"
        :disabled="!search.ready"
        data-test="search-read"
        @click="emit('read')"
      >
        {{ $t('search.readInTimeline') }}
      </button>
      <button
        v-if="showingKept || (short && search.keptCount > 0)"
        type="button"
        class="btn-secondary"
        data-test="short-switch"
        @click="search.shortFilter = showingKept ? 'open' : 'kept'"
      >
        {{
          showingKept
            ? $t('search.short.back')
            : $t('search.short.showKept', { n: search.keptCount })
        }}
      </button>
    </div>

    <ul
      v-if="count > 0"
      class="max-h-[50vh] overflow-y-auto overscroll-contain rounded-md border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700"
    >
      <li v-for="result in results" :key="result.id">
        <button
          type="button"
          class="w-full text-left px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700 focus-visible:bg-blue-50 dark:focus-visible:bg-gray-700 focus:outline-none"
          data-test="search-result"
          @click="emit('open', result.id)"
        >
          <span class="flex items-baseline justify-between gap-3">
            <span class="font-medium text-gray-900 dark:text-gray-100 truncate">
              <LockedMark
                v-if="result.restricted"
                class="inline-block align-[-2px] mr-1 text-red-600 dark:text-red-400"
              />
              <MatchText v-if="result.title.length" :parts="result.title" />
              <template v-else>{{ $t('common.untitled') }}</template>
            </span>
            <time class="shrink-0 text-xs text-gray-500 dark:text-gray-400">
              {{ formatDate(result.timestamp) }}
            </time>
          </span>
          <span
            v-if="result.snippet.length"
            class="mt-0.5 text-gray-600 dark:text-gray-300 line-clamp-2 break-words"
          >
            <MatchText :parts="result.snippet" />
          </span>
        </button>
        <div v-if="short" class="flex items-center justify-between gap-3 px-3 pb-2.5">
          <span
            class="flex flex-wrap items-center gap-x-3 text-xs text-gray-500 dark:text-gray-400"
            data-test="short-facts"
          >
            <span>{{
              result.words === 0
                ? $t('search.short.noText')
                : $t('search.short.words', { n: result.words }, result.words)
            }}</span>
            <span v-if="result.hasPicture" class="flex items-center gap-1">
              <PhotoIcon />{{ $t('search.short.picture') }}
            </span>
            <span v-if="result.hasAudio" class="flex items-center gap-1">
              <MicrophoneIcon />{{ $t('search.short.audio') }}
            </span>
          </span>
          <button
            type="button"
            class="btn-secondary shrink-0"
            :disabled="changing"
            data-test="short-ok"
            @click="setShortOk(result, !showingKept)"
          >
            {{ $t(showingKept ? 'search.short.listAgain' : 'search.short.ok') }}
          </button>
        </div>
      </li>
      <li v-if="count > limit">
        <button
          type="button"
          class="w-full px-3 py-2.5 text-blue-600 dark:text-blue-400 hover:bg-gray-50 dark:hover:bg-gray-700"
          data-test="search-more"
          @click="limit += PAGE_SIZE"
        >
          {{ $t('search.showMore') }}
        </button>
      </li>
    </ul>

    <!-- Below the list, so that it doesn't move the next button away -->
    <template v-if="short">
      <!-- Always there, so that screen readers announce what appears in it -->
      <div role="status">
        <p
          v-if="lastChanged"
          class="flex items-center justify-between gap-3 rounded-md bg-blue-50 dark:bg-blue-900/30 px-3 py-2 text-gray-800 dark:text-gray-100"
        >
          <span class="min-w-0 truncate">
            {{
              $t(lastChanged.shortOk ? 'search.short.kept' : 'search.short.listedAgain', {
                title: lastChanged.title,
              })
            }}
          </span>
          <button
            type="button"
            class="tap-target shrink-0 text-blue-600 dark:text-blue-400 hover:underline"
            data-test="short-undo"
            @click="undo"
          >
            {{ $t('search.short.undo') }}
          </button>
        </p>
      </div>
      <p v-if="changeFailed" class="text-red-600 dark:text-red-400" role="alert">
        {{ $t('search.short.changeFailed') }}
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MicrophoneIcon, PhotoIcon } from '@heroicons/vue/24/outline'
import { useShowLocked } from '@/composables/useConfirmPin'
import { SHORT_MAX_WORDS, useSearchStore, type SearchMatch } from '@/stores/search'
import LockedMark from './LockedMark.vue'
import MatchText from './MatchText.vue'

const PAGE_SIZE = 50

const emit = defineEmits<{ (e: 'open', id: string): void; (e: 'read'): void }>()

const search = useSearchStore()
const showLocked = useShowLocked()
const { locale } = useI18n()

const limit = ref(PAGE_SIZE)

const short = computed(() => search.shortFilter !== null)
const showingKept = computed(() => search.shortFilter === 'kept')
const lastChanged = ref<{ id: string; title: string; shortOk: boolean } | null>(null)
const changing = ref(false)
const changeFailed = ref(false)

/** Returns whether it was saved. */
async function change(id: string, shortOk: boolean): Promise<boolean> {
  changing.value = true
  changeFailed.value = false
  try {
    await search.setShortOk(id, shortOk)
    return true
  } catch (e) {
    console.error('Failed to mark the entry', e)
    changeFailed.value = true
    return false
  } finally {
    changing.value = false
  }
}

async function setShortOk(result: SearchMatch, shortOk: boolean) {
  const title = result.title.map((part) => part.text).join('') || formatDate(result.timestamp)
  if (await change(result.id, shortOk)) lastChanged.value = { id: result.id, title, shortOk }
}

async function undo() {
  const last = lastChanged.value
  if (last && !changing.value && (await change(last.id, !last.shortOk))) lastChanged.value = null
}

watch(
  () => [search.query, search.shortFilter],
  () => {
    limit.value = PAGE_SIZE
    lastChanged.value = null
    changeFailed.value = false
  },
)

const count = computed(() => search.matches.length)
const results = computed(() => search.getResults(limit.value))

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
</script>
