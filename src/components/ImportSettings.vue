<template>
  <section
    class="space-y-4 pt-6 border-t border-gray-100 dark:border-gray-800"
    data-test="import"
  >
    <div>
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">{{ $t('import.title') }}</h3>
      <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">
        {{ $t('import.description') }}
        <RouterLink :to="docSection('import', locale)" class="underline underline-offset-4">{{
          $t('import.more')
        }}</RouterLink>
      </p>
    </div>

    <p v-if="locked" class="text-xs text-amber-700 dark:text-amber-400">
      {{ $t('backup.unlockFirst') }}
    </p>
    <div v-else class="flex flex-wrap gap-2">
      <button type="button" class="btn-secondary" :disabled="busy" @click="zipInput?.click()">
        {{ $t('import.chooseZip') }}
      </button>
      <input
        ref="zipInput"
        type="file"
        accept=".zip"
        multiple
        class="hidden"
        data-test="import-zip"
        @change="onChange"
      />
      <template v-if="canUseFolder">
        <button type="button" class="btn-secondary" :disabled="busy" @click="folderInput?.click()">
          {{ $t('import.chooseFolder') }}
        </button>
        <input
          ref="folderInput"
          type="file"
          webkitdirectory
          class="hidden"
          data-test="import-folder"
          @change="onChange"
        />
      </template>
    </div>

    <ProgressBar
      v-if="progress"
      :label="$t(plan ? 'import.importing' : 'import.reading')"
      :done="progress.done"
      :total="progress.total"
    />
    <p
      v-if="message"
      class="text-sm"
      :class="
        messageIsError ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'
      "
      role="status"
    >
      {{ message }}
    </p>

    <!-- Out of the way once it is running -->
    <BaseModal
      v-if="plan && !busy"
      :title="$t('import.title')"
      max-width="max-w-md"
      @close="plan = null"
    >
      <div
        class="p-5 space-y-4 text-sm text-gray-700 dark:text-gray-300"
        data-test="import-preview"
      >
        <ul class="space-y-1">
          <li class="text-base font-medium text-gray-900 dark:text-gray-100">
            {{ $t('import.newEntries', { n: chosen.length }, chosen.length) }}
            <template v-if="period">({{ period }})</template>
          </li>
          <li v-if="plan.pages.length">
            {{ $t('import.newPages', { n: plan.pages.length }, plan.pages.length) }}
          </li>
          <li v-if="fileCount">{{ $t('import.files', { n: fileCount }, fileCount) }}</li>
          <li v-if="plan.existing">
            {{ $t('import.existing', { n: plan.existing }, plan.existing) }}
          </li>
        </ul>

        <fieldset v-if="folders.length > 1" class="space-y-1">
          <legend class="mb-1">{{ $t('import.folders') }}</legend>
          <div class="max-h-48 overflow-y-auto space-y-1">
            <label v-for="[name, n] in folders" :key="name" class="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                class="h-5 w-5 shrink-0"
                :checked="!excluded.has(name)"
                @change="toggle(name)"
              />
              <span class="wrap-anywhere">{{ name || $t('import.noFolder') }} ({{ n }})</span>
            </label>
          </div>
        </fieldset>

        <details v-if="plan.undated.length">
          <summary class="cursor-pointer">
            {{ $t('import.undated', { n: plan.undated.length }, plan.undated.length) }}
          </summary>
          <ul class="mt-2 max-h-40 overflow-y-auto text-xs wrap-anywhere">
            <li v-for="name in plan.undated" :key="name">{{ name }}</li>
          </ul>
        </details>
        <details v-if="plan.leftOut.length">
          <summary class="cursor-pointer">
            {{ $t('import.leftOut', { n: plan.leftOut.length }, plan.leftOut.length) }}
          </summary>
          <ul class="mt-2 max-h-40 overflow-y-auto text-xs wrap-anywhere">
            <li v-for="(name, i) in plan.leftOut" :key="i">{{ name }}</li>
          </ul>
        </details>

        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn-secondary" @click="plan = null">
            {{ $t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="!chosen.length && !plan.pages.length"
            data-test="import-start"
            @click="start"
          >
            {{ $t('import.start') }}
          </button>
        </div>
      </div>
    </BaseModal>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { docSection } from '@/data/docs'
import db from '@/services/db'
import type { ImportPlan, VaultFile } from '@/services/markdownImport'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import { entryDate } from '@/utils/entryTime'
import { ZipFormatError, readZip } from '@/utils/unzip'
import BaseModal from './BaseModal.vue'
import ProgressBar from './ProgressBar.vue'

const { t, locale } = useI18n()
const entriesStore = useEntriesStore()
const pagesStore = usePagesStore()
const lock = useLockStore()

const canUseFolder = 'webkitdirectory' in HTMLInputElement.prototype
const zipInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)

const plan = shallowRef<ImportPlan | null>(null)
const excluded = ref(new Set<string>())
const busy = ref(false)
const progress = ref<{ done: number; total: number } | null>(null)
const message = ref('')
const messageIsError = ref(false)

// With encryption on but not unlocked here, entries can't be added.
const locked = computed(() => lock.encryptionEnabled && !lock.keyring)

const chosen = computed(() =>
  (plan.value?.entries ?? []).filter((e) => e.folder === null || !excluded.value.has(e.folder)),
)
const folders = computed(() => {
  const counts = new Map<string, number>()
  for (const { folder } of plan.value?.entries ?? []) {
    if (folder !== null) counts.set(folder, (counts.get(folder) ?? 0) + 1)
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b))
})
const fileCount = computed(() =>
  [...chosen.value, ...(plan.value?.pages ?? [])].reduce((n, item) => n + item.files.length, 0),
)
const period = computed(() => {
  if (!chosen.value.length) return ''
  const years = chosen.value.map(({ entry }) => entryDate(entry).getFullYear())
  // Not spread into Math.min, which fails with very many
  const from = years.reduce((a, b) => Math.min(a, b))
  const to = years.reduce((a, b) => Math.max(a, b))
  return from === to ? `${from}` : `${from}–${to}`
})

function toggle(folder: string) {
  if (!excluded.value.delete(folder)) excluded.value.add(folder)
}

function say(text: string, isError = false) {
  message.value = text
  messageIsError.value = isError
}

const showProgress = (done: number, total: number) => (progress.value = { done, total })

async function onChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  const isFolder = input === folderInput.value
  input.value = '' // so the same file can be chosen again
  if (!files.length || busy.value) return
  busy.value = true
  say('')
  plan.value = null
  excluded.value = new Set()
  try {
    const sources: VaultFile[][] = isFolder
      ? [files.map((f) => ({ path: f.webkitRelativePath, read: () => Promise.resolve(f) }))]
      : await Promise.all(files.map(readZip))
    const [{ planImport }, ids] = await Promise.all([
      // Loaded when needed, to keep the app's own file small
      import('@/services/markdownImport'),
      db.listEntryIds(),
      entriesStore.loadAllTags(),
      pagesStore.load(),
    ])
    const pages = pagesStore.pages
    const found = await planImport(
      sources,
      {
        ids: new Set([...ids, ...pages.map((p) => p._id)]),
        tags: [...new Set([...entriesStore.allTags, ...pagesStore.tags])],
        pages,
      },
      showProgress,
    )
    if (found.entries.length || found.pages.length || found.undated.length) plan.value = found
    else if (found.existing) say(t('import.nothingNew'))
    else say(t('import.noNotes'), true)
  } catch (e) {
    console.error('Reading the import failed', e)
    say(t(e instanceof ZipFormatError ? 'import.notAZip' : 'import.readFailed'), true)
  } finally {
    busy.value = false
    progress.value = null
  }
}

async function start() {
  if (busy.value || !plan.value) return
  busy.value = true
  say('')
  const entries = chosen.value
  try {
    showProgress(0, entries.length)
    const failed = await entriesStore.importEntries(entries, plan.value.pages, showProgress)
    const parts = [t('import.done', { n: entries.length }, entries.length)]
    if (failed) parts.push(t('import.filesFailed', { n: failed }, failed))
    say(parts.join(' '))
  } catch (e) {
    console.error('Import failed', e)
    say(t('import.failed'), true)
  } finally {
    plan.value = null
    busy.value = false
    progress.value = null
  }
}
</script>
