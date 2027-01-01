<template>
  <form class="space-y-4" data-test="book-export" @submit.prevent="handleExport">
    <div>
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">{{ $t('book.title') }}</h3>
      <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">{{ $t('book.description') }}</p>
    </div>

    <p v-if="locked" class="text-xs text-amber-700 dark:text-amber-400">
      {{ $t('backup.unlockFirst') }}
    </p>
    <p v-else-if="heads && !heads.length" class="text-sm text-gray-600 dark:text-gray-400">
      {{ $t('book.empty') }}
    </p>

    <template v-else>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="space-y-1 text-sm text-gray-700 dark:text-gray-300">
          <span>{{ $t('book.period') }}</span>
          <select v-model="year" class="input-field" :disabled="busy" data-test="book-year">
            <option value="">{{ $t('book.allYears', { n: available.length }) }}</option>
            <option v-for="y in years" :key="y.year" :value="y.year">
              {{ $t('book.year', y) }}
            </option>
          </select>
        </label>
        <label class="space-y-1 text-sm text-gray-700 dark:text-gray-300">
          <span>{{ $t('book.format') }}</span>
          <select v-model="format" class="input-field" :disabled="busy" data-test="book-format">
            <option value="epub">{{ $t('book.epub') }}</option>
            <option value="html">{{ $t('book.html') }}</option>
            <option value="markdown">{{ $t('book.markdown') }}</option>
          </select>
        </label>
        <label class="space-y-1 text-sm text-gray-700 dark:text-gray-300 sm:col-span-2">
          <span>{{ $t('book.bookTitle') }}</span>
          <input
            v-model="title"
            type="text"
            maxlength="100"
            class="input-field"
            :placeholder="$t('book.defaultTitle')"
            :disabled="busy"
          />
        </label>
      </div>
      <p class="text-xs text-gray-500 dark:text-gray-400">
        {{ $t(`book.${format}Hint`) }}
      </p>
      <label
        v-if="lockedCount"
        class="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
      >
        <input
          :checked="includeLocked"
          type="checkbox"
          class="h-5 w-5"
          :disabled="busy"
          data-test="book-include-locked"
          @change="toggleLocked"
        />
        {{ $t('book.includeLocked', { n: lockedCount }) }}
      </label>
      <p class="text-sm text-amber-700 dark:text-amber-400">{{ $t('book.warning') }}</p>
      <button type="submit" class="btn-primary" :disabled="busy || !selected.length">
        {{ $t('book.download') }}
      </button>
    </template>

    <div v-if="progress" class="space-y-2">
      <div class="flex justify-between text-xs text-gray-600 dark:text-gray-400">
        <span>{{ $t('book.exporting') }}</span>
        <span>{{ progress.done }} / {{ progress.total }}</span>
      </div>
      <div class="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          class="h-full bg-blue-600 transition-all duration-300"
          :style="{ width: `${(progress.done / progress.total) * 100}%` }"
        ></div>
      </div>
    </div>

    <p
      v-if="message"
      class="text-xs"
      role="status"
      :class="
        messageIsError ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'
      "
    >
      {{ message }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import db from '@/services/db'
import { BOOK_MIME, bookFileName, drawCover, type BookFormat } from '@/services/book'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'
import { useConfirmPin } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import { openSaveTarget, type SaveTarget } from '@/utils/saveFile'
import { ZipTooLargeError } from '@/utils/zip'

const { t, locale } = useI18n()
const config = useConfigStore()
const entriesStore = useEntriesStore()
const lock = useLockStore()

const heads = ref<Awaited<ReturnType<typeof db.listEntryHeads>> | null>(null)
const year = ref<number | ''>('')
const format = ref<BookFormat | 'markdown'>('epub')
const title = ref('')
const includeLocked = ref(false)
const confirmPin = useConfirmPin()
async function toggleLocked(event: Event): Promise<void> {
  const box = event.target as HTMLInputElement
  const include = box.checked
  box.checked = includeLocked.value // until the PIN is entered
  if (!include || (await confirmPin())) includeLocked.value = include
}
const busy = ref(false)
const progress = ref<{ done: number; total: number } | null>(null)
const message = ref('')
const messageIsError = ref(false)

// With encryption on but not unlocked here, entries can't be read.
const locked = computed(() => lock.encryptionEnabled && !lock.keyring)

const yearOf = (timestamp: number) => new Date(timestamp).getFullYear()

const lockedCount = computed(() => {
  const all = heads.value ?? []
  return all.filter((h) => h.restricted && (!year.value || yearOf(h.timestamp) === year.value))
    .length
})
const available = computed(() =>
  (heads.value ?? []).filter((h) => includeLocked.value || !h.restricted),
)
const years = computed(() => {
  // Years with only locked entries stay in the list, so they can be chosen
  const counts = new Map<number, number>()
  for (const h of heads.value ?? []) {
    const y = yearOf(h.timestamp)
    counts.set(y, (counts.get(y) ?? 0) + (includeLocked.value || !h.restricted ? 1 : 0))
  }
  return [...counts].map(([year, n]) => ({ year, n })).reverse()
})
const selected = computed(() =>
  available.value.filter((h) => !year.value || yearOf(h.timestamp) === year.value),
)

async function loadHeads() {
  heads.value = await db.listEntryHeads()
}
onMounted(loadHeads)
// Restoring a backup or syncing can add entries while this page is open
watch(() => entriesStore.entries.length, loadHeads)

async function handleExport() {
  if (busy.value || locked.value || !selected.value.length) return
  busy.value = true
  message.value = ''
  messageIsError.value = false
  const chosen = selected.value
  const from = yearOf(chosen[0].timestamp)
  const to = yearOf(chosen[chosen.length - 1].timestamp)
  const period = from === to ? `${from}` : `${from}–${to}`
  const bookTitle = title.value.trim() || t('book.defaultTitle')
  const kind = format.value
  const packing = kind === 'markdown' ? 'html' : kind
  let target: SaveTarget | null = null
  try {
    target = await openSaveTarget(
      bookFileName(bookTitle, period, packing),
      t(`book.${kind}`),
      BOOK_MIME[packing],
    )
    if (!target) return
    progress.value = { done: 0, total: chosen.length }
    const showProgress = (done: number, total: number) => (progress.value = { done, total })
    const common = { title: bookTitle, period, includeLocked: includeLocked.value }
    let skipped = 0
    if (kind === 'markdown') {
      const labels = {
        entries: t('pages.entries'),
        collections: t('pages.title'),
        files: t('book.files'),
        kinds: {
          journey: t('pages.kindsPlural.journey'),
          person: t('pages.kindsPlural.person'),
          other: t('pages.kindsPlural.other'),
        },
      }
      const allPages = !year.value
      await entriesStore.exportMarkdown(
        chosen,
        target.sink,
        { ...common, labels, allPages },
        showProgress,
      )
    } else {
      const result = await entriesStore.exportBook(
        chosen,
        target.sink,
        {
          ...common,
          format: kind,
          locale: locale.value,
          timeFormat: config.timeFormat,
          cover: kind === 'epub' ? await drawCover(bookTitle, period) : null,
          labels: {
            contents: t('book.contents'),
            cover: t('book.cover'),
            photo: t('book.photo'),
            tags: t('book.tags'),
            previous: t('book.previous'),
            next: t('book.next'),
            audioOmitted: t('book.audioOmitted'),
          },
        },
        showProgress,
      )
      skipped = result.skippedAttachments
    }
    target.done()
    message.value = t('book.exported', { n: chosen.length })
    if (skipped) message.value += ' ' + t('book.skipped', { n: skipped })
  } catch (e) {
    console.error('Export failed', e)
    await target?.discard()
    message.value = e instanceof ZipTooLargeError ? t('book.tooLarge') : t('book.failed')
    messageIsError.value = true
  } finally {
    busy.value = false
    progress.value = null
  }
}
</script>
